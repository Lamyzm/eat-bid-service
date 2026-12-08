// @module 책임: PreToolUse 훅: `cd 경로 && ...` 같은 복합 명령을 앱 승인 창이 뜨기 전에 되돌린다(판정은 tools/agent-hooks/cd-compound.mjs).
// 앱 승인 장치를 끄지 않고, 세션이 사람을 기다리는 대신 곧바로 cd 없는 꼴로 고쳐 쓰게 한다(#351·#361).
// 입력은 stdin의 훅 JSON이다. 막을 때는 까닭을 stderr로 내고 2로 끝난다.
import { readFileSync } from 'node:fs';
import { cdCompoundReason } from '../../tools/agent-hooks/cd-compound.mjs';

let input;
try {
  input = JSON.parse(readFileSync(0, 'utf8'));
} catch {
  process.exit(0);
}
const reason = cdCompoundReason(input?.tool_input?.command ?? '');
if (reason) {
  process.stderr.write(
    [
      `되돌렸어요: ${reason}. 앱이 이 꼴에 승인 창을 띄워 세션이 멈춰요.`,
      '세션은 이미 자기 폴더에서 시작해요 — cd를 빼고 명령만 다시 쓰세요.',
      '다른 폴더는 `git -C 경로`, `pnpm --dir 경로`, `uv run --project 경로`, 절대 경로 인자로 가리키세요.'
    ].join('\n') + '\n'
  );
  process.exit(2);
}
