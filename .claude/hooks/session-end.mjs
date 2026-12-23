// @module 책임: SessionEnd 훅: 끝나는 세션이 띄운 개발 서버·시험 브라우저·일회용 컨테이너를 끄는 일을 분리된 작업자에게 맡긴다(규칙은 tools/dev/leftovers.mjs).
// 이 훅은 세션이 끝나기 직전에 돌고 1.5초 안에 끝나야 한다. 앱이 세션을 강제로 닫아 돌지 못하면 다음 SessionStart가 치운다(#1283).
import { startSweepWorker } from '../../tools/dev/leftovers.mjs';

const owner = Number(process.env.CLAUDE_PID);
if (!process.env.CI && Number.isInteger(owner) && owner > 0) startSweepWorker({ afterExit: owner });
