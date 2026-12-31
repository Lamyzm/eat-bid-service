// @module 책임: SessionStart 훅: 이 세션의 우선순위를 낮추고(#1297), 저장소 현황을 세션 문맥에 짧게 넣고, 닫힌 일의 보드 카드를 `끝`으로 옮기고, 끝난 세션이 남긴 프로세스·컨테이너 정리를 분리된 작업자에게 맡긴다(#1283).
// 읽을 것을 함께 부르고 마감이 지난 것은 뺀다. gh가 없거나 네트워크가 끊겨도 세션 시작을 막지 않고, 카드를 옮기지 못했다는 한 줄만 남긴다.
// 글은 tools/agent-hooks/session-brief.mjs가, 정리 규칙은 tools/dev/leftovers.mjs가 소유한다.
import { readFileSync } from 'node:fs';
import { inTime, readBoard, readDisks, readPullRequests, sessionBrief } from '../../tools/agent-hooks/session-brief.mjs';
import { syncClosedCards } from '../../tools/agent-workflow/board.mjs';
import { locateRepository, repositoryContext } from '../../tools/agent-workflow/runtime.mjs';
import { createOwnerProbe, describeOwner, heavyLockPath, readHeavyLock } from '../../tools/dev/heavy-lock.mjs';
import { startSweepWorker, surveyProcesses } from '../../tools/dev/leftovers.mjs';
import { lowerSessionPriority } from '../../tools/dev/session-priority.mjs';

const DEADLINE_MS = 6_000;
if (process.env.CI) process.exit(0);

let input = {};
try {
  input = JSON.parse(readFileSync(0, 'utf8'));
} catch {
  // 손으로 불렀거나 입력이 비었다. 지금 폴더로 본다.
}
// 현황 조회가 마감에 걸려도 우선순위는 낮아져 있게 맨 먼저 한다.
const priorityLowered = lowerSessionPriority();
const cwd = input.cwd ?? process.cwd();
const { commonDirectory } = locateRepository(cwd);
if (!commonDirectory) process.exit(0);

const [board, closedCards, pullRequests, survey] = await Promise.all([
  inTime(readBoard({ cwd, timeout: DEADLINE_MS }), DEADLINE_MS),
  inTime(syncClosedCards({ cwd, timeout: DEADLINE_MS }), DEADLINE_MS),
  inTime(readPullRequests({ cwd, timeout: DEADLINE_MS }), DEADLINE_MS),
  inTime(surveyProcesses({ timeout: DEADLINE_MS }), DEADLINE_MS)
]);

const lock = readHeavyLock(heavyLockPath(commonDirectory));
const startedAt = new Map((survey?.rows ?? []).map((row) => [row.pid, row.startedAt]));
const probe = createOwnerProbe({ startedAt: (pid) => startedAt.get(pid) ?? null, readTable: async () => survey?.rows ?? [] });
const lockPids = lock.state === 'held' ? await probe(lock.owner) : [];
// 저장소가 있는 드라이브와 시험 컨테이너·임시 파일이 쌓이는 시스템 드라이브다.
const disks = readDisks([commonDirectory, process.platform === 'win32' ? `${process.env.SystemDrive ?? 'C:'}\\` : '/']);
const brief = sessionBrief({
  disks, branch: repositoryContext(cwd).branch, board, closedCards: closedCards ?? null, pullRequests, processes: survey?.verdicts, priorityLowered,
  lock: lockPids.length > 0 ? describeOwner({ ...lock.owner, pids: lockPids }) : undefined
});
try {
  startSweepWorker();
} catch {
  // 정리를 못 띄워도 현황은 보여 준다. 다음 세션이 다시 시도한다.
}
// 마감에 걸린 조회가 남아 있어도 기다리지 않는다. 쓴 글이 나간 뒤에 끝낸다.
process.stdout.write(brief ? `${brief}\n` : '', () => process.exit(0));
