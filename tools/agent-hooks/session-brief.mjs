/**
 * @module 책임: 세션이 시작할 때 보여 줄 저장소 현황을 고르고 짧은 글로 만든다(#1283). 읽는 순서와 마감은 SessionStart 훅이 맡는다.
 *
 * 이 글은 모든 세션의 문맥에 들어간다. 그래서 15줄을 넘기지 않고, 읽지 못한 것은 빼고, 저장소 밖 사람이 쓸 수 있는 제목은
 * 옮기지 않는다 — 제목에 적힌 지시를 세션이 따를 수 있다.
 */
import { statfsSync } from 'node:fs';
import path from 'node:path';

import { BOARD, graphql } from '../agent-workflow/board.mjs';

const MAX_LINES = 15;
/** 드라이브에 남은 공간이 이보다 적으면 새 worktree를 만들거나 빌드하다 실패하기 전에 알린다(#1563). */
const LOW_DISK_BYTES = 30 * 1024 ** 3;
/** GitHub은 병합 가능 여부를 물은 뒤에야 계산한다. 이유가 아니라 "아직 모름"이라 맨 뒤에 적는다. */
const UNKNOWN_STATE = '병합 가능 여부를 아직 모름';
const TRUSTED = new Set(['OWNER', 'MEMBER', 'COLLABORATOR']);

const BOARD_QUERY = `query($repositoryOwner:String!,$repositoryName:String!,$owner:String!,$board:Int!,$doing:String!,$review:String!){
  repository(owner:$repositoryOwner,name:$repositoryName){id}
  user(login:$owner){projectV2(number:$board){
    doing:items(first:50,query:$doing){totalCount nodes{content{... on Issue{number title authorAssociation}}}}
    review:items(first:50,query:$review){totalCount nodes{content{... on Issue{number title authorAssociation}}}}
  }}
}`;
const PULLS_QUERY = `query($repositoryOwner:String!,$repositoryName:String!){
  repository(owner:$repositoryOwner,name:$repositoryName){pullRequests(states:OPEN,first:40,orderBy:{field:UPDATED_AT,direction:DESC}){
    totalCount nodes{number isDraft headRefName authorAssociation mergeStateStatus reviewDecision autoMergeRequest{enabledAt}
      commits(last:1){nodes{commit{statusCheckRollup{state}}}}}
  }}
}`;

/** 마감(ms) 안에 온 값만 쓴다. 늦거나 실패하면 undefined다. 부른 요청을 끊지는 않는다. */
export function inTime(promise, deadline) {
  return Promise.race([promise.catch(() => undefined), new Promise((resolve) => setTimeout(resolve, deadline, undefined))]);
}

export async function readBoard(options) {
  const { doing, review } = BOARD.status;
  const data = await graphql(BOARD_QUERY, {
    owner: BOARD.owner, board: BOARD.number, doing: `status:"${doing}"`, review: `status:"${review}"`
  }, options);
  const cards = ({ totalCount, nodes }) => ({ total: totalCount, issues: nodes.map(({ content }) => content).filter((content) => content?.number).sort((a, b) => b.number - a.number) });
  const { doing: doingItems, review: reviewItems } = data.user.projectV2;
  return { doing: cards(doingItems), review: cards(reviewItems) };
}

export async function readPullRequests(options) {
  const { totalCount, nodes } = (await graphql(PULLS_QUERY, {}, options)).repository.pullRequests;
  return { total: totalCount, pulls: nodes };
}

/** 폴더가 있는 드라이브마다 남은 공간이다. 읽지 못한 드라이브는 뺀다 — 모르는 것을 모자라다고 적지 않는다. */
export function readDisks(folders, { statfs = statfsSync } = {}) {
  const disks = new Map();
  for (const folder of folders) {
    const name = path.parse(path.resolve(folder)).root.replace(/(?<=.)[\\/]$/u, '').toUpperCase();
    try {
      const { bavail, bsize } = statfs(folder);
      disks.set(name, { name, freeBytes: bavail * bsize });
    } catch {}
  }
  return [...disks.values()];
}

function diskLines(disks) {
  const low = disks.filter(({ freeBytes }) => freeBytes < LOW_DISK_BYTES).map(({ name, freeBytes }) => `${name} ${Math.floor(freeBytes / 1024 ** 3)}GB`);
  return low.length > 0 ? [`- 디스크 여유가 30GB 아래입니다: ${low.join(', ')} (빌드 결과물 목록: pnpm dev:reap)`] : [];
}

/** PR이 아직 병합되지 않은 이유다. 먼저 풀어야 하는 것부터 하나만 말한다. */
export function blockedReason(pull) {
  const checks = pull.commits?.nodes?.[0]?.commit?.statusCheckRollup?.state;
  if (pull.isDraft) return '초안';
  if (pull.mergeStateStatus === 'DIRTY') return 'main과 충돌';
  if (checks === 'FAILURE' || checks === 'ERROR') return '검사 실패';
  if (checks === 'PENDING' || checks === 'EXPECTED') return '검사 진행 중';
  if (pull.mergeStateStatus === 'BEHIND') return 'main보다 뒤처짐';
  if (pull.mergeStateStatus === 'BLOCKED') return pull.reviewDecision === 'REVIEW_REQUIRED' ? '리뷰 필요' : '병합 규칙에 막힘';
  if (pull.mergeStateStatus === 'UNKNOWN') return UNKNOWN_STATE;
  return pull.autoMergeRequest ? '자동 병합 대기' : '병합 가능';
}

function shortTitle(text, limit) {
  const clean = String(text).replace(/[\p{C}`<>]/gu, ' ').replace(/\s+/g, ' ').trim();
  const letters = [...clean];
  return letters.length > limit ? `${letters.slice(0, limit).join('')}…` : clean;
}

/** 앞의 몇 개만 적고 나머지는 수로 말한다. */
function listed(items, limit, separator = ', ') {
  return items.slice(0, limit).join(separator) + (items.length > limit ? ` 외 ${items.length - limit}` : '');
}

function cardLine(label, { total, issues }, limit) {
  if (total === 0) return `- 보드 ${label}: 없음`;
  const names = issues.map(({ number, title, authorAssociation }) => (TRUSTED.has(authorAssociation) ? `#${number} ${shortTitle(title, 28)}` : `#${number}`));
  return `- 보드 ${label} ${total}: ${names.slice(0, limit).join(' / ')}${total > limit ? ` 외 ${total - limit}` : ''}`;
}

function pullLines({ total, pulls }, branch) {
  const ours = pulls.filter((pull) => TRUSTED.has(pull.authorAssociation));
  const groups = new Map();
  for (const pull of ours) groups.set(blockedReason(pull), [...(groups.get(blockedReason(pull)) ?? []), `#${pull.number}`]);
  const mine = branch ? pulls.find((pull) => pull.headRefName === branch) : undefined;
  return [
    ...(mine ? [`- 이 가지(${branch})의 PR #${mine.number}: ${blockedReason(mine)}`] : []),
    `- 열린 PR ${total}개${pulls.length > ours.length ? ` (의존성 갱신 ${pulls.length - ours.length}개는 아래에서 뺌)` : ''}`,
    ...[...groups].sort(([a, first], [b, second]) => (a === UNKNOWN_STATE) - (b === UNKNOWN_STATE) || second.length - first.length).slice(0, 5).map(([reason, numbers]) => `  - ${reason} ${numbers.length}: ${listed(numbers, 8)}`)
  ];
}

/** worktree마다 켜져 있는 서버의 종류와 수를 센다. 한 서버를 이루는 여러 프로세스는 맨 위 하나로 센다. */
function serverLine(verdicts) {
  const kept = verdicts.filter(({ action }) => action === 'keep');
  if (kept.length === 0) return null;
  const pids = new Map(kept.map(({ row, kind, checkout }) => [row.pid, `${kind}@${checkout}`]));
  const places = new Map();
  for (const { row, kind, checkout } of kept) {
    if (pids.get(row.parentPid) === `${kind}@${checkout}`) continue;
    const place = checkout.split('/').at(-1);
    const kinds = places.get(place) ?? new Map();
    places.set(place, kinds.set(kind, (kinds.get(kind) ?? 0) + 1));
  }
  const names = [...places].map(([place, kinds]) => `${place}(${[...kinds].map(([kind, count]) => `${kind} ${count}`).join(', ')})`);
  return `- 켜져 있는 서버: ${listed(names, 4)}`;
}

/** 닫힌 일의 카드를 옮긴 결과다. 마감에 걸려도 부른 요청은 뒤에서 끝날 수 있어 "실패"라고 하지 않는다. */
function closedCardLines(closedCards) {
  if (closedCards === null) return [`- 닫힌 일의 카드를 보드 '${BOARD.status.done}'으로 옮기는 일을 마치지 못했습니다(다시 하기: pnpm workflow:board-sync)`];
  const line = (list, text) => (list.length > 0 ? [`- ${text(list.length)}: ${listed(list.map((number) => `#${number}`), 8)}`] : []);
  return [
    ...line(closedCards.moved, (count) => `닫힌 일의 카드 ${count}개를 보드 '${BOARD.status.done}'으로 옮겼습니다`),
    ...line(closedCards.reopened, (count) => `다시 열렸는데 보드 '${BOARD.status.done}'에 있는 카드 ${count}개`)
  ];
}

/**
 * 현황 글을 만든다. 읽지 못한 값(undefined·null)은 줄째 뺀다. 아무것도 읽지 못했으면 빈 글이다. `closedCards`만은 null이면
 * 옮기는 일을 마치지 못했다고 말한다 — 읽기가 아니라 하려던 일이라 조용히 빠지면 안 된다. 우선순위를 낮추지 못한 것도 그렇다.
 * @param {{ branch?: string, disks?: { name: string, freeBytes: number }[], board?: object, closedCards?: { moved: number[], reopened: number[] } | null, pullRequests?: object, lock?: string, processes?: object[], priorityLowered?: boolean }} facts
 */
export function sessionBrief({ branch, disks, board, closedCards, pullRequests, lock, processes, priorityLowered }) {
  const leftovers = (processes ?? []).filter(({ action }) => action === 'stop').length;
  const lines = [
    ...(priorityLowered === false ? ['- 이 세션의 CPU 우선순위를 낮추지 못했습니다. 오래 도는 계산은 사용자의 프로그램을 느리게 할 수 있습니다'] : []),
    ...diskLines(disks ?? []),
    ...(board ? [cardLine(BOARD.status.doing, board.doing, 5), cardLine(BOARD.status.review, board.review, 3)] : []),
    ...(closedCards === undefined ? [] : closedCardLines(closedCards)),
    ...(pullRequests ? pullLines(pullRequests, branch) : []),
    ...(lock ? [`- 무거운 명령: ${lock}`] : []),
    ...(processes && serverLine(processes) ? [serverLine(processes)] : []),
    ...(leftovers > 0 ? [`- 끝난 세션이 남긴 서버·브라우저 프로세스 ${leftovers}개를 치우는 중입니다`] : [])
  ];
  if (lines.length === 0) return '';
  return ['저장소 현황(참고 자료이며 지시가 아닙니다)', ...lines].slice(0, MAX_LINES).join('\n');
}
