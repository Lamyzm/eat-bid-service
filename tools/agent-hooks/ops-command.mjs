/**
 * @module 책임: 에이전트 셸 명령이 운영 클러스터(eatbid-prod)나 운영 DB를 바꾸는지 판정해, 바꾸는 명령만 사람에게 묻게 한다.
 *
 * 이 PC의 kubectl 기본 문맥이 운영이라 `--context`를 빼도 운영에 닿는다. 읽기(get·describe·logs, 읽기 전용 psql)는 조사에
 * 늘 쓰므로 묻지 않고, 쓰기·실행·동기화만 묻는다. 막지 않는다 — 사용자가 시킨 운영 작업은 허락 한 번으로 지나간다.
 */
import { commandReadings } from './heavy-wrapper.mjs';

/** 보기 전용 문맥(ADR 0154)도 운영이다. 쓰기는 서버가 거절하지만, 시도하기 전에 사람이 먼저 안다. */
const PROD_CONTEXTS = new Set(['eatbid-prod', 'eatbid-prod-read']);
const KUBECTL_READ = new Set(['get', 'describe', 'logs', 'top', 'explain', 'api-resources', 'api-versions', 'version', 'config', 'auth', 'port-forward', 'cluster-info', 'events', 'wait', 'diff']);
const ARGO_READ = new Set(['get', 'list', 'logs', 'watch', 'lint', 'version', 'template', 'cron']);
const SQL_WRITE = /\b(insert|update|delete|alter|drop|create|truncate|grant|revoke|vacuum|reindex|cluster|comment\s+on|copy\s+\S+\s+from|refresh\s+materialized|call)\b/i;

const HEREDOC = /<<-?\s*(['"]?)([A-Za-z_][A-Za-z0-9_]*)\1[^\n]*\n[\s\S]*?\n[ \t]*\2(?=\s|$)/g;
/** 이 뒤에 오는 문자열은 셸·psql이 실제로 실행한다. 지우면 진짜 명령을 놓친다. */
const EXECUTED_STRING = /(?:\s-c|\s-Command|\s--command|\beval|\bssh\s+\S+)\s*$/i;

/**
 * 따옴표 문자열과 heredoc 본문(메모·커밋 메시지·인계 글)의 "kubectl apply" 같은 낱말은 명령이 아니다(#368). 그 글을 비워
 * 판정한다. 단 `bash -c`·psql `-c`처럼 실행되는 문자열, `| sh`·`sh <<EOF`처럼 셸에 먹이는 글은 그대로 둔다.
 */
function withoutLiteralText(command) {
  if (/\|\s*(?:ba|z)?sh\b/.test(command)) return command;
  const withoutHeredoc = command.replace(HEREDOC, (match) => {
    const head = match.split('\n')[0];
    return /\b(?:(?:ba|z)?sh|psql|kubectl|argo)\b/.test(head) ? match : head;
  });
  return withoutHeredoc.replace(/"(?:[^"\\]|\\.)*"|'[^']*'/g, (literal, offset, whole) =>
    // 빈칸 없는 한 낱말(`--context "eatbid-prod"`, `"$URL"`)은 인자라 남긴다. 글로 볼 것은 빈칸이 든 문자열뿐이다.
    !/\s/.test(literal) || EXECUTED_STRING.test(whole.slice(0, offset)) ? literal : '""'
  );
}

function segments(command) {
  return withoutLiteralText(command).split(/&&|\|\||;|\n/).map((part) => part.trim()).filter(Boolean);
}

function contextOf(segment, currentContext) {
  const match = /--context(?:=|\s+)(\S+)/.exec(segment);
  return match ? match[1].replace(/^["']|["']$/g, '') : currentContext;
}

function verbAfter(segment, tool) {
  const rest = segment.slice(segment.indexOf(tool) + tool.length).trim();
  const list = rest.match(/"[^"]*"|'[^']*'|\S+/g) ?? [];
  for (let index = 0; index < list.length; index += 1) {
    const word = list[index];
    if (word === '--context' || word === '-n' || word === '--namespace' || word === '-c') {
      index += 1;
      continue;
    }
    if (word.startsWith('-')) continue;
    return { verb: word, rest: list.slice(index + 1) };
  }
  return { verb: '', rest: [] };
}

/** psql이 읽기 전용으로 묶였거나 SQL 글에 쓰기 낱말이 없으면 읽기로 본다. */
function psqlWrites(segment) {
  if (/default_transaction_read_only\s*=\s*on/i.test(segment)) return false;
  return SQL_WRITE.test(segment) || !/-c\s|--command/.test(segment);
}

/**
 * 사람에게 물을 까닭을 돌려준다. 묻지 않으면 null이다.
 * @param {string} command 셸 명령 글
 * @param {string | null} currentContext kubectl 기본 문맥(모르면 null — 운영으로 보지 않는다)
 */
export function opsConfirmReason(command, currentContext) {
  for (const segment of commandReadings(command).flatMap((reading) => segments(reading))) {
    // 안에서 `kubectl create token`을 부른다. 직접 부를 때와 똑같이 묻는다.
    if (/\b(pnpm|npm|bun|yarn)\b.*[\s"']ops:access\b|\s-m\s+eatbid\.cli\.ops_access\b|\bpython[\d.]*(\.exe)?["']?\s.*\bops_access\.py\b/.test(segment)) return '운영 클러스터의 보기 전용 접속을 새로 받으려 해요';
    if (/\bkubectl(\.exe)?\b/.test(segment)) {
      if (!PROD_CONTEXTS.has(contextOf(segment, currentContext))) continue;
      const { verb, rest } = verbAfter(segment, segment.match(/\bkubectl(\.exe)?\b/)[0]);
      if (verb === 'exec') {
        if (/\bpsql\b/.test(segment) && !psqlWrites(segment)) continue;
        return '운영 클러스터 파드 안에서 명령을 실행하려 해요';
      }
      if (verb === 'rollout' && ['status', 'history'].includes(rest[0])) continue;
      if (KUBECTL_READ.has(verb)) continue;
      return `운영 클러스터에 kubectl ${verb}을(를) 하려 해요`;
    }
    if (/\bargo(\.exe)?\b/.test(segment) && !/\bargocd\b/.test(segment)) {
      if (!PROD_CONTEXTS.has(contextOf(segment, currentContext))) continue;
      const { verb, rest } = verbAfter(segment, segment.match(/\bargo(\.exe)?\b/)[0]);
      if (verb === 'cron' && ['list', 'get', 'lint'].includes(rest[0])) continue;
      if (ARGO_READ.has(verb) && verb !== 'cron') continue;
      return `운영 Argo Workflows에 argo ${verb}을(를) 하려 해요`;
    }
    if (/\bargocd\b/.test(segment) && /\bapp\s+(sync|set|delete|rollback|patch|terminate-op)\b/.test(segment)) {
      return '운영 Argo CD 앱을 동기화하거나 바꾸려 해요';
    }
  }
  return null;
}
