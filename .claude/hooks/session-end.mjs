// @module 책임: SessionEnd 훅: 끝나는 세션이 띄운 개발 서버·시험 브라우저·일회용 컨테이너를 끄는 일과 닫힌 일의 보드 카드를 `끝`으로 옮기는 일을 분리된 작업자에게 맡긴다(규칙은 tools/dev/leftovers.mjs, tools/agent-workflow/board.mjs).
// 이 훅은 세션이 끝나기 직전에 돌고 1.5초 안에 끝나야 한다. 앱이 세션을 강제로 닫아 돌지 못하면 다음 SessionStart가 맡는다(#1283).
import { runDetached } from '../../tools/dev/detached.mjs';
import { startSweepWorker } from '../../tools/dev/leftovers.mjs';

const owner = Number(process.env.CLAUDE_PID);
if (!process.env.CI && Number.isInteger(owner) && owner > 0) {
  startSweepWorker({ afterExit: owner });
  // PR이 병합되면 앱이 세션을 닫으므로 카드를 옮기기에 가장 빠른 때다.
  runDetached('tools/agent-workflow/cli.mjs', ['board-sync']);
}
