// @module 책임: PreToolUse 훅: 잠금 없이 부른 무거운 명령(전체·브라우저·컨테이너 시험, 빌드)을 되돌리고 대신 쓸 명령을 알려 준다(판정은 tools/agent-hooks/heavy-command.mjs).
// 병렬 세션이 이런 명령을 함께 돌리면 컴퓨터 전체가 느려진다(#1283). 판정이나 저장소 확인이 실패하면 막지 않는다. 이 저장소 밖의
// 폴더에서 부른 명령도 막지 않는다 — 잠금은 저장소마다 하나라 권할 명령이 없다.
// 입력은 stdin의 훅 JSON이다. 막을 때는 까닭을 stderr로 내고 2로 끝난다.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { heavyCommandReason } from '../../tools/agent-hooks/heavy-command.mjs';
import { locateRepository } from '../../tools/agent-workflow/runtime.mjs';

if (process.env.CI) process.exit(0);
let input;
try {
  input = JSON.parse(readFileSync(0, 'utf8'));
} catch {
  process.exit(0);
}

const cwd = input?.cwd ?? process.cwd();
const { worktreeRoot: root, commonDirectory } = locateRepository(cwd);
const own = locateRepository(fileURLToPath(new URL('.', import.meta.url))).commonDirectory;
if (!commonDirectory || !own || path.relative(own, commonDirectory) !== '') process.exit(0);
// 앱은 이 hook을 메인 checkout에서 읽는다. 옛 가지의 worktree에는 감싸개가 없을 수 있어, 그때는 hook과 같은 checkout의 것을 쓴다.
const local = path.join(root, 'tools/dev/heavy.mjs');
const script = existsSync(local) ? local : fileURLToPath(new URL('../../tools/dev/heavy.mjs', import.meta.url));
const atRoot = script === local && path.relative(root, path.resolve(cwd)) === '';
const wrapper = atRoot ? 'pnpm heavy --' : `node "${script.replaceAll('\\', '/')}" --`;

const reason = heavyCommandReason(input?.tool_input?.command ?? '', { cwd, wrapper });
if (reason) {
  process.stderr.write(
    [
      `되돌렸어요: ${reason.kind}은(는) 이 컴퓨터에서 한 번에 하나만 돌려요.`,
      reason.suggestion ? `이렇게 부르세요: ${reason.suggestion}` : `그 명령 앞에 \`${wrapper}\`를 붙이세요.`,
      '앞선 명령이 있으면 끝날 때까지 기다려요(기본 30분). 2분 넘게 걸릴 일은 run_in_background로 부르세요.',
      '고친 부분만 볼 때는 시험 파일이나 기능 폴더를 지정하면 그대로 돌아요. 전체는 PR의 CI가 돌려요.'
    ].join('\n') + '\n'
  );
  process.exit(2);
}
