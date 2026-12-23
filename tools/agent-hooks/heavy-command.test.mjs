import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { heavyCommandReason } from './heavy-command.mjs';
import { shellCommands } from './shell-words.mjs';

const words = (command) => shellCommands(command).commands.map((item) => item.words);
const kind = (command, context) => heavyCommandReason(command, context)?.kind ?? null;

function assertHeavy(commands, expected, context) {
  for (const command of commands) assert.match(kind(command, context) ?? '지나감', expected, command);
}
function assertPasses(commands, context) {
  for (const command of commands) assert.equal(kind(command, context), null, command);
}

describe('셸 명령을 낱말로 나누기', () => {
  test('따옴표·리다이렉션·주석을 걷고 실행되는 명령만 남긴다', () => {
    assert.deepEqual(words('A=1 pnpm test 2>&1 | tail -3 # pnpm build'), [['A=1', 'pnpm', 'test'], ['tail', '-3']]);
    assert.deepEqual(words('git commit -m "pnpm test; pnpm build" && ls > out.txt'), [['git', 'commit', '-m', 'pnpm test; pnpm build'], ['ls']]);
    assert.deepEqual(words('bun test "src/app/(workspace)/today" src/{a,b} &> log'), [['bun', 'test', 'src/app/(workspace)/today', 'src/{a,b}']]);
  });

  test('명령 치환 안의 명령과 줄을 이은 명령을 읽는다', () => {
    assert.deepEqual(words('echo "$(pnpm test)"'), [['echo', '$(pnpm test)'], ['pnpm', 'test']]);
    assert.deepEqual(words('bun test \\\n  src/a.test.ts'), [['bun', 'test', 'src/a.test.ts']]);
    assert.deepEqual(words('C:\\nvm\\node.exe --test tools\\a.test.mjs'), [['C:\\nvm\\node.exe', '--test', 'tools\\a.test.mjs']]);
  });
});

describe('무거운 명령 되돌리기', () => {
  test('전체 시험은 부르는 꼴이 달라도 되돌린다', () => {
    assertHeavy([
      'pnpm test', 'pnpm run test:fast', 'pnpm test:quality 2>&1 | tail -20', 'pnpm dataplane:test', 'pnpm -r test', 'pnpm turbo test',
      'pnpm --filter @eatbid/web test', 'pnpm --filter=web run test -- src/a.test.ts', 'pnpm --dir apps/server test', 'pnpm -C F:/repo/packages/db test',
      'pnpm --filter @eatbid/web exec bun test', 'pnpm --dir apps/web exec bun test src --timeout 30000', 'bun test --cwd apps/web "src/app/(workspace)"',
      'uv run --project apps/dataplane pytest apps/dataplane/tests -q', 'uv run --project apps/dataplane python -m pytest -k floor', 'node --test', 'node --test "tools/**/*.test.mjs"',
      'cd apps/web && bun test src', 'timeout 300 bun test', 'nohup env -u CLAUDECODE A=1 pnpm test &', 'if true; then pnpm test; fi', 'bash -lc "pnpm test"', 'cmd //c "pnpm test"', 'echo "$(pnpm test)"',
      'bun run --filter @eatbid/web test', 'npm --prefix apps/web run test', 'python -X utf8 -m pytest'
    ], /전체 시험/u);
  });

  test('Playwright는 파일을 지정해도 되돌린다', () => {
    assertHeavy([
      'pnpm test:e2e:today', 'EATBID_FIXTURE_PORT=5211 pnpm --filter @eatbid/web test:e2e:today', 'npx playwright test analysis.spec.ts --reporter=line',
      'pnpm --dir apps/web exec playwright test', 'pnpm playwright test', 'npx @playwright/test test', 'node node_modules/@playwright/test/node_modules/playwright/cli.js test', 'bun apps/web/scripts/auth-e2e.ts'
    ], /브라우저 시험/u, { cwd: 'F:/repo/apps/web' });
  });

  test('컨테이너를 띄우는 시험은 파일 하나라도 되돌린다', () => {
    assertHeavy([
      'pnpm --filter @eatbid/server exec bun test src/testing/account.integration.test.ts --timeout 300000', 'bun test --cwd apps/server src/testing',
      'uv run --project apps/dataplane pytest apps/dataplane/tests/integration/test_a.py::test_b', 'pnpm --filter @eatbid/server test:integration', 'pnpm workflow:argo-smoke', 'node tools/agent-workflow/cli.mjs load-test'
    ], /컨테이너/u);
  });

  test('앱 빌드와 이미지 빌드를 되돌린다', () => {
    assertHeavy([
      'pnpm build', 'pnpm --filter @eatbid/web build', 'pnpm --filter @eatbid/server run build', 'pnpm -r build', 'pnpm --filter "@eatbid/*" build', 'npx turbo run build', 'npx next build', 'npx turbo build --filter=@eatbid/web...',
      'bun run --cwd apps/web build', 'npm --prefix apps/web run build', 'pnpm --filter @eatbid/extension build:store',
      'docker build -t x .', 'docker buildx build .', 'docker compose -f a.yml up --build'
    ], /빌드/u);
  });

  test('셸이 이미 앱 폴더에 있으면 그 앱의 명령으로 읽는다', () => {
    assertHeavy(['bun test', 'pnpm test', 'pnpm exec bun test src'], /전체 시험/u, { cwd: 'F:\\repo\\apps\\web' });
    assertPasses(['bun test', 'pnpm test', 'pnpm build'], { cwd: 'F:\\repo\\packages\\contracts' });
  });
});

describe('무거운 명령으로 잘못 막지 않기', () => {
  test('파일이나 기능 폴더를 지정한 작은 시험은 지나간다', () => {
    assertPasses([
      'node --test tools/dev/heavy.test.mjs', 'node --test tools/agent-hooks/*.test.mjs', 'pnpm workflow:test', 'pnpm --filter @eatbid/web exec bun test "src/app/(workspace)/today" 2>&1',
      'bun test --cwd apps/web src/shared/header.test.ts --timeout 30000', 'npx bun test "src/app/(workspace)/auctions/[auctionId]/analysis" -t "막대"',
      'timeout 300 bun test src/components/stat-cards.test.tsx', 'pnpm --dir apps/server exec bun test src/modules/procurement/home/get-my-home.test.ts',
      'uv run --project apps/dataplane pytest apps/dataplane/tests/unit/test_floor.py -q', 'git diff --name-only | xargs bun test'
    ]);
  });

  test('금방 끝나는 패키지의 시험과 빌드는 지나간다', () => {
    assertPasses(['pnpm --filter @eatbid/contracts test', 'pnpm --filter @eatbid/domain build', 'pnpm --filter @eatbid/db build', 'pnpm --dir packages/state-words exec bun test src', 'npx turbo build --filter=@eatbid/contracts', 'pnpm -w turbo run build --filter=@eatbid/db --filter=@eatbid/domain']);
  });

  test('이름을 모르는 필터와 컨테이너 없이 도는 e2e 시험 파일은 지나간다', () => {
    assertPasses(['for p in domain contracts; do pnpm --filter @eatbid/$p build >/dev/null; done', 'pnpm --filter "$NAME" test', 'bun run --cwd packages/domain test', 'python -X utf8 tools/a.py -m pytest', 'pnpm --dir apps/server exec bun test src/testing/openapi-shape.e2e.test.ts']);
  });

  test('목록·도움말·설치·검사·개발 서버는 지나간다', () => {
    assertPasses([
      'npx playwright test --list', 'pnpm --filter @eatbid/web test:e2e:today --list', 'npx playwright install chromium', 'npx playwright --version', 'pnpm test --help',
      'uv run pytest --collect-only', 'npx turbo build --dry-run', 'pnpm architecture:check', 'pnpm --filter @eatbid/web typecheck', 'pnpm exec tsc -p tsconfig.build.json --noEmit',
      'pnpm dev:local', 'pnpm dev:db up', 'pnpm --dir apps/web exec next dev -p 3101', 'pnpm --dir apps/web exec bun e2e/support/auction-contract-fixture-server.ts', 'docker ps', 'docker compose up -d'
    ]);
  });

  test('이미 감싼 명령은 지나가고, 뒤에 이어 붙인 것만 되돌린다', () => {
    assertPasses(['pnpm heavy -- pnpm test', 'pnpm run heavy --wait 10 -- pnpm build', 'node "F:/repo/tools/dev/heavy.mjs" -- npx playwright test', 'pnpm heavy --status']);
    assert.equal(kind('pnpm heavy -- pnpm test && pnpm build'), '빌드');
  });

  test('글 속의 명령 이름은 실행이 아니다', () => {
    assertPasses([
      'git commit -m "pnpm test 통과, playwright test 실패"', 'grep -rn "bun test" docs', 'echo pnpm test', "git commit -F - <<'EOF'\n전체 시험\npnpm test\nEOF",
      'gh pr create --title x --body "$(cat <<\'EOF\'\npnpm build\nEOF\n)"', "git commit -F - <<\\EOF\n제목\npnpm test\nEOF", "git commit -F - <<'EOF-1'\n제목\npnpm test\nEOF-1",
      "git commit -m @'\n제목이 'pnpm test'다\npnpm test\n'@", 'cat package.json # pnpm test', 'rg "next build" .', ''
    ]);
  });
});

describe('대신 쓸 명령 알려 주기', () => {
  test('환경 변수 뒤, 실제 도구 앞에 끼우고, 기다린 시간이 제한에 들지 않게 시간 제한은 감싸개 안에 둔다', () => {
    const suggest = (command) => heavyCommandReason(command)?.suggestion;
    assert.equal(suggest('pnpm test 2>&1 | tail -5'), 'pnpm heavy -- pnpm test 2>&1');
    assert.equal(suggest('A=1 timeout 300 bun test src'), 'A=1 pnpm heavy -- timeout 300 bun test src');
    assert.equal(heavyCommandReason(suggest('A=1 timeout 300 bun test src')), null);
    assert.equal(suggest('for i in 1 2; do B=2 pnpm test; done'), 'B=2 pnpm heavy -- pnpm test');
    assert.equal(suggest('x=$(pnpm test)'), null);
  });
});

describe('무거운 명령 훅', () => {
  // 앱처럼 메인 checkout의 hook을 worktree의 세션이 부르는 배치를 흉내 낸다. 메인 checkout에는 hook이 쓰는 파일만 옮긴다.
  const source = fileURLToPath(new URL('../../', import.meta.url));
  const scratch = realpathSync.native(mkdtempSync(path.join(os.tmpdir(), 'eatbid-heavy-hook-')));
  const main = path.join(scratch, '메인');
  mkdirSync(path.join(main, '.git'), { recursive: true });
  for (const file of ['.claude/hooks/block-heavy-command.mjs', 'tools/agent-hooks/heavy-command.mjs', 'tools/agent-hooks/shell-words.mjs', 'tools/agent-hooks/cd-compound.mjs', 'tools/agent-workflow/runtime.mjs', 'tools/dev/heavy.mjs']) {
    cpSync(path.join(source, file), path.join(main, file));
  }
  after(() => rmSync(scratch, { recursive: true, force: true }));
  const run = (input, env = {}) => spawnSync(process.execPath, [path.join(main, '.claude/hooks/block-heavy-command.mjs')], {
    input: typeof input === 'string' ? input : JSON.stringify(input), encoding: 'utf8', env: { ...process.env, CI: '', ...env }
  });
  const repository = (name, withHeavy) => {
    const root = path.join(scratch, name);
    const gitDirectory = path.join(main, '.git/worktrees', name);
    mkdirSync(gitDirectory, { recursive: true });
    mkdirSync(path.join(root, 'apps/web'), { recursive: true });
    writeFileSync(path.join(gitDirectory, 'commondir'), '../..\n');
    writeFileSync(path.join(root, '.git'), `gitdir: ${gitDirectory}\n`);
    if (withHeavy) {
      mkdirSync(path.join(root, 'tools/dev'), { recursive: true });
      writeFileSync(path.join(root, 'tools/dev/heavy.mjs'), '');
    }
    return root;
  };

  test('무거운 명령은 2로 막고 저장소 뿌리에서 바로 쓸 명령을 알려 준다', () => {
    const result = run({ cwd: repository('새 가지', true), tool_input: { command: 'pnpm test' } });
    assert.equal(result.status, 2);
    assert.match(result.stderr, /이렇게 부르세요: pnpm heavy -- pnpm test/u);
  });

  test('앱 폴더에 있거나 감싸개가 없는 옛 가지면 절대 경로로 알려 준다', () => {
    const inside = run({ cwd: path.join(repository('앱 폴더', true), 'apps/web'), tool_input: { command: 'bun test' } });
    assert.match(inside.stderr, /node ".*앱 폴더\/tools\/dev\/heavy\.mjs" -- bun test/u);
    const old = run({ cwd: repository('옛 가지', false), tool_input: { command: 'pnpm test' } });
    assert.equal(old.status, 2);
    assert.match(old.stderr, /node ".*메인\/tools\/dev\/heavy\.mjs" -- pnpm test/u);
  });

  test('저장소 밖의 폴더와 다른 저장소에서는 막지 않는다', () => {
    const other = path.join(scratch, '다른 저장소');
    mkdirSync(path.join(other, '.git'), { recursive: true });
    for (const cwd of [scratch, other]) assert.equal(run({ cwd, tool_input: { command: 'pnpm test' } }).status, 0, cwd);
  });

  test('작은 시험·CI·읽을 수 없는 입력은 지나간다', () => {
    const cwd = repository('통과', true);
    assert.equal(run({ cwd, tool_input: { command: 'node --test a.test.mjs' } }).status, 0);
    assert.equal(run({ cwd, tool_input: { command: 'pnpm test' } }, { CI: 'true' }).status, 0);
    assert.equal(run('깨진 입력').status, 0);
    assert.equal(run({}).status, 0);
  });
});
