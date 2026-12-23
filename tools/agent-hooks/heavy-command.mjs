/**
 * @module 책임: 에이전트 셸 명령이 전체 시험·브라우저 시험·컨테이너 시험·빌드처럼 이 컴퓨터를 오래 채우는 일인지 판정한다(#1283).
 *
 * 여러 세션이 이런 명령을 함께 돌리면 CPU가 100%에 붙어 모두가 느려진다. 잠금을 잡는 `pnpm heavy`로 감싸지 않은 것만
 * 되돌린다. 파일이나 기능 폴더를 지정한 작은 시험, 목록·도움말, 타입 검사, 개발 서버는 지나간다. 모르는 꼴도 지나간다 —
 * 놓치면 잠시 느려지지만 잘못 막으면 세션이 일을 못 한다.
 */
import { shellCommands } from './shell-words.mjs';

const FULL_TEST = '전체 시험';
const BROWSER_TEST = '브라우저 시험';
const CONTAINER_TEST = '컨테이너를 띄우는 시험';
const BUILD = '빌드';

/** 루트 package.json의 script 가운데 무거운 것이다. */
const ROOT_SCRIPTS = {
  test: FULL_TEST, 'test:fast': FULL_TEST, 'test:quality': FULL_TEST, 'dataplane:test': FULL_TEST,
  build: BUILD, 'workflow:load-test': CONTAINER_TEST, 'workflow:argo-smoke': CONTAINER_TEST
};
/** 시험과 빌드가 몇 초에 끝나는 패키지다. 통째로 돌려도 막지 않는다. */
const LIGHT_WORKSPACES = new Set(['contracts', 'domain', 'state-words']);
/** 빌드가 번들러나 서버 전체 컴파일인 앱이다. db 빌드는 다른 시험의 준비 단계라 뺀다. */
const BUILD_WORKSPACES = new Set(['web', 'server', 'extension']);

/** 뒤에 값을 하나 받는 옵션이다. 값을 시험 파일로 잘못 읽지 않게 도구마다 적는다. */
const VALUE_OPTIONS = {
  pnpm: ['--filter', '-F', '--dir', '-C', '--prefix', '--workspace-concurrency', '--reporter', '--loglevel'],
  npx: ['-p', '--package', '-c', '--call'],
  uv: ['--project', '--directory', '--with', '--python', '-p', '--extra', '--group', '--env-file', '--with-requirements', '--index'],
  bun: ['--cwd', '--filter', '-F', '--timeout', '-t', '--test-name-pattern', '--preload', '-r', '--reporter', '--reporter-outfile', '--rerun-each', '--env-file', '--config', '-c', '--max-concurrency', '--seed', '--conditions'],
  node: ['--import', '--require', '-r', '--loader', '--experimental-loader', '--test-name-pattern', '--test-skip-pattern', '--test-reporter', '--test-reporter-destination', '--env-file', '--conditions', '-C'],
  pytest: ['-k', '-m', '-c', '-p', '-n', '-o', '-W', '--rootdir', '--maxfail', '--tb', '--durations', '--ignore', '--deselect', '--basetemp', '--confcutdir'],
  turbo: ['--filter', '-F', '--concurrency'],
  docker: ['--context', '-H', '--host', '-c', '--config', '-l', '--log-level', '-f', '--file', '-p', '--project-name']
};

/** 패키지 이름이 실행 파일 이름과 다른 도구다(`npx @playwright/test test`). */
const PACKAGE_TOOLS = { '@playwright/test': 'playwright' };
const toolName = (word) => PACKAGE_TOOLS[word] ?? word.replaceAll('\\', '/').split('/').at(-1).toLowerCase().replace(/\.(exe|cmd|ps1)$/, '');
const hasFlag = (args, ...flags) => args.some((arg) => flags.includes(arg.split('=')[0]));

/** 옵션과 그 값을 걷고 남은 인자다. `stopAtFirst`면 첫 인자 뒤는 그대로 둔다(뒤는 안쪽 명령의 것). */
function positionals(tool, args, { stopAtFirst = false } = {}) {
  const rest = [];
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--') return stopAtFirst ? args.slice(index + 1) : [...rest, ...args.slice(index + 1)];
    if (arg.startsWith('-')) {
      if (VALUE_OPTIONS[tool].includes(arg)) index += 1;
      continue;
    }
    if (stopAtFirst) return args.slice(index);
    rest.push(arg);
  }
  return rest;
}

/** `--filter web`·`--dir=apps/web`처럼 준 값을 모두 모은다. */
function optionValues(args, ...names) {
  return args.flatMap((arg, index) => {
    if (names.includes(arg)) return args[index + 1] === undefined ? [] : [args[index + 1]];
    const [name, ...value] = arg.split('=');
    return names.includes(name) && value.length > 0 ? [value.join('=')] : [];
  });
}

/** `-r`이나 `@eatbid/*`처럼 여러 패키지를 한꺼번에 가리키는 자리다. */
const EVERY = '*';

/** 필터·폴더·절대 경로에서 workspace 이름을 읽는다. 모르면 null이다. */
function workspaceOf(text) {
  const unified = String(text ?? '').replaceAll('\\', '/');
  return /(?:^|\/)(?:apps|packages)\/([\w-]+)/.exec(unified)?.[1] ?? /^(?:@eatbid\/)?(web|server|db|extension|dataplane|contracts|domain|state-words)(?:\.\.\.)?$/.exec(unified)?.[1] ?? null;
}

/** 시험 대상 하나가 무거운지 본다. 기능 폴더까지 좁힌 것은 가볍고, 소스 뿌리나 층 하나 전체는 무겁다. */
function testTargetReason(target, workspace) {
  const unified = target.replaceAll('\\', '/').split('::')[0];
  if (/\.integration\.test\.|(?:^|\/)integration(?:\/|$)|(?:^|\/)src\/testing\/?$/.test(unified)) return CONTAINER_TEST;
  const owner = workspaceOf(unified) ?? workspace;
  if (LIGHT_WORKSPACES.has(owner)) return null;
  const relative = unified.replace(/^.*?(?:^|\/)(?:apps|packages)\/[\w-]+(?:\/|$)/, '').replace(/^\.\//, '').replace(/\/+$/, '');
  if (relative.includes('**')) return FULL_TEST;
  return /^(?:\.?|(?:src|tests|tools)(?:\/(?:app|modules|unit)(?:\/\(workspace\))?)?)$/.test(relative) ? FULL_TEST : null;
}

/** 파일 없이 부른 시험은 전부 돈다. 여러 대상을 주면 하나라도 무거우면 무겁다. */
function testRunReason(targets, workspace) {
  if (targets.length === 0) return LIGHT_WORKSPACES.has(workspace) ? null : FULL_TEST;
  return targets.map((target) => testTargetReason(target, workspace)).find(Boolean) ?? null;
}

/** script는 뒤에 파일을 붙여도 원래 적힌 대상을 함께 돌린다. 그래서 인자를 보지 않고 이름으로만 정한다. */
function scriptReason(script, workspaces, args) {
  if (workspaces.length === 0) return ROOT_SCRIPTS[script] ?? null;
  const heavyOf = (workspace) => {
    if (/^test:e2e(?::|$)/.test(script)) return workspace === 'server' ? CONTAINER_TEST : hasFlag(args, '--list') ? null : BROWSER_TEST;
    if (script === 'test:integration') return CONTAINER_TEST;
    if (script === 'build:store') return BUILD;
    return taskReason(script, workspace);
  };
  return workspaces.map(heavyOf).find(Boolean) ?? null;
}

/** 패키지 하나의 `test`·`build`다. `--filter $p`처럼 이름을 모르면(null) 지나간다. */
function taskReason(task, workspace) {
  if (workspace === null) return null;
  if (task === 'test') return LIGHT_WORKSPACES.has(workspace) ? null : FULL_TEST;
  return task === 'build' && (workspace === EVERY || BUILD_WORKSPACES.has(workspace)) ? BUILD : null;
}

const filterTarget = (filter) => (filter.includes('*') ? EVERY : workspaceOf(filter));

function packageManagerReason(args, context) {
  const rest = positionals('pnpm', args, { stopAtFirst: true });
  const options = args.slice(0, args.length - rest.length);
  const filters = optionValues(options, '--filter', '-F').filter((value) => !value.startsWith('!'));
  const folders = optionValues(options, '--dir', '-C', '--prefix');
  const recursive = hasFlag(options, '-r', '--recursive') || rest[0] === 'recursive';
  // 폴더가 패키지 안이 아니면(다른 worktree의 뿌리) 루트 script를 부른 것이다.
  const named = [...filters.map(filterTarget), ...folders.map(workspaceOf).filter(Boolean)];
  const atRoot = folders.length > 0 || hasFlag(options, '-w', '--workspace-root') || context.workspace === null;
  const workspaces = named.length > 0 ? named : recursive ? [EVERY] : atRoot ? [] : [context.workspace];
  let [first, ...tail] = rest[0] === 'recursive' ? rest.slice(1) : rest;
  if (first === undefined) return null;
  if (first === 'run' || first === 'run-script') [first, ...tail] = positionals('pnpm', tail, { stopAtFirst: true });
  else if (first === 'exec' || first === 'dlx') return commandReason(positionals('pnpm', tail, { stopAtFirst: true }), { ...context, workspace: workspaces[0] ?? null });
  if (first === 't' || first === 'tst') first = 'test';
  if (first === undefined || first === 'heavy') return null;
  // pnpm은 같은 이름의 script가 없으면 bin을 실행한다(`pnpm playwright test`).
  return scriptReason(first, workspaces, tail) ?? (TOOLS[first] ? commandReason([first, ...tail], { ...context, workspace: workspaces[0] ?? null }) : null);
}

function bunReason(args, context) {
  const [first, ...tail] = positionals('bun', args, { stopAtFirst: true });
  const workspace = workspaceOf(optionValues(args, '--cwd', '--filter', '-F')[0]) ?? context.workspace;
  if (first === 'test') return testRunReason(positionals('bun', tail), workspace);
  if (first === 'x') return commandReason(positionals('npx', tail, { stopAtFirst: true }), { ...context, workspace });
  const [target, ...rest] = first === 'run' ? positionals('bun', tail, { stopAtFirst: true }) : [first];
  if (/-e2e\.ts$/.test(target ?? '')) return BROWSER_TEST;
  return first === 'run' && target ? scriptReason(target, workspace === null ? [] : [workspace], rest) : null;
}

function nodeReason(args, context) {
  const targets = positionals('node', args);
  if (hasFlag(args, '--test')) return testRunReason(targets, context.workspace);
  const entry = (targets[0] ?? '').replaceAll('\\', '/');
  if (/(?:^|\/)playwright(?:-core)?\/cli\.js$/.test(entry)) return TOOLS.playwright(args.slice(args.indexOf(targets[0]) + 1));
  return /(?:^|\/)tools\/agent-workflow\/cli\.mjs$/.test(entry) ? (ROOT_SCRIPTS[`workflow:${targets[1]}`] ?? null) : null;
}

/** 도구 이름 → 판정이다. 여기 없는 명령은 무겁다고 보지 않는다. */
const TOOLS = {
  pnpm: packageManagerReason,
  npm: packageManagerReason,
  npx: (args, context) => commandReason(positionals('npx', args, { stopAtFirst: true }), context),
  bunx: (args, context) => commandReason(positionals('npx', args, { stopAtFirst: true }), context),
  bun: bunReason,
  node: nodeReason,
  uv: (args, context) => {
    const [first, ...tail] = positionals('uv', args, { stopAtFirst: true });
    return first === 'run' ? commandReason(positionals('uv', tail, { stopAtFirst: true }), { ...context, workspace: 'dataplane' }) : null;
  },
  uvx: (args, context) => commandReason(positionals('uv', args, { stopAtFirst: true }), context),
  python: (args, context) => {
    const [first, second, ...tail] = args.slice(args.findIndex((arg, index) => arg === '-m' || (!arg.startsWith('-') && !['-X', '-W'].includes(args[index - 1]))));
    return first === '-m' && second === 'pytest' ? TOOLS.pytest(tail, context) : null;
  },
  pytest: (args) => (hasFlag(args, '--collect-only', '--co', '--fixtures', '--markers') ? null : testRunReason(positionals('pytest', args), 'dataplane')),
  playwright: (args) => (args[0] === 'test' && !hasFlag(args, '--list') ? BROWSER_TEST : null),
  next: (args) => (args[0] === 'build' ? BUILD : null),
  wxt: (args) => (['build', 'zip'].includes(args[0]) ? BUILD : null),
  turbo: (args) => {
    if (hasFlag(args, '--dry', '--dry-run', '--graph')) return null;
    const filters = optionValues(args, '--filter', '-F').map(filterTarget);
    const tasks = positionals('turbo', args);
    return (filters.length > 0 ? filters : [EVERY]).flatMap((name) => tasks.map((task) => taskReason(task, name))).find(Boolean) ?? null;
  },
  docker: (args) => {
    const [first, second] = positionals('docker', args);
    if (first === 'build' || (['buildx', 'compose', 'image'].includes(first) && ['build', 'bake'].includes(second))) return BUILD;
    return first === 'compose' && second === 'up' && hasFlag(args, '--build') ? BUILD : null;
  }
};
TOOLS.python3 = TOOLS.python;
TOOLS.py = TOOLS.python;
TOOLS['docker-compose'] = (args) => TOOLS.docker(['compose', ...args]);

const ASSIGNMENT = /^(?:[A-Za-z_]\w*=|\$env:\w+=)/;
const SYNTAX = new Set(['if', 'then', 'elif', 'else', 'while', 'until', 'do', '!']);
const KEYWORDS = new Set([...SYNTAX, 'time', 'nohup', 'exec', 'command', 'builtin', 'winpty', 'start']);
const SHELLS = { bash: /^-\w*c$/, sh: /^-\w*c$/, zsh: /^-\w*c$/, cmd: /^\/{1,2}c$/i, powershell: /^-c(?:ommand)?$/i, pwsh: /^-c(?:ommand)?$/i };

/** 환경 변수 대입과 `env`·`timeout 300`·`nice` 같은 덧씌운 명령을 건너뛰고 실제 도구가 있는 자리를 찾는다. */
function toolIndex(words) {
  let index = 0;
  while (index < words.length) {
    const word = words[index];
    if (ASSIGNMENT.test(word) || KEYWORDS.has(word)) index += 1;
    else if (['env', 'timeout', 'nice', 'stdbuf'].includes(toolName(word))) {
      for (index += 1; index < words.length; index += 1) {
        if (['-u', '-n', '-s', '-k', '--signal', '--kill-after', '--unset'].includes(words[index])) index += 1;
        else if (!words[index].startsWith('-') && !ASSIGNMENT.test(words[index]) && !/^\d+(?:\.\d+)?[smhd]?$/.test(words[index])) break;
      }
    } else return index;
  }
  return index;
}

function commandReason(words, context) {
  const index = toolIndex(words);
  if (index >= words.length) return null;
  const name = toolName(words[index]);
  const args = words.slice(index + 1);
  if (hasFlag(args, '--help', '--version')) return null;
  if (name === 'eval') return heavyCommandReason(args.join(' '), context)?.kind ?? null;
  if (Object.hasOwn(SHELLS, name)) {
    const at = args.findIndex((arg) => SHELLS[name].test(arg));
    return at < 0 ? null : (heavyCommandReason(args.slice(at + 1).join(' '), context)?.kind ?? null);
  }
  return Object.hasOwn(TOOLS, name) ? TOOLS[name](args, context) : null;
}

/**
 * 되돌릴 까닭을 돌려준다. 지나가면 null이다. `suggestion`은 감싸개를 끼운 그 명령이고, 명령 치환 안에 있어 고쳐 쓸 글을
 * 만들 수 없으면 null이다.
 * @param {string} command 셸 명령 글
 * @param {{ cwd?: string, workspace?: string | null, wrapper?: string }} [context] 셸의 지금 폴더와 감싸는 명령
 * @returns {{ kind: string, suggestion: string | null } | null}
 */
export function heavyCommandReason(command, context = {}) {
  const wrapper = context.wrapper ?? 'pnpm heavy --';
  const { source, commands } = shellCommands(command);
  for (const { words, starts, end } of commands) {
    const kind = commandReason(words, { ...context, workspace: context.workspace ?? workspaceOf(context.cwd) });
    if (!kind) continue;
    // 시간 제한 안에 넣으면 앞선 명령을 기다린 시간까지 제한에 들어간다. `timeout`이 있으면 그 앞에 끼운다.
    const limit = words.findIndex((word, index) => index < toolIndex(words) && toolName(word) === 'timeout');
    const at = limit < 0 ? toolIndex(words) : limit;
    const from = words.findIndex((word) => !SYNTAX.has(word));
    const suggestion = end < 0 ? null : `${source.slice(starts[from], starts[at])}${wrapper} ${source.slice(starts[at], end).trim()}`;
    return { kind, suggestion };
  }
  return null;
}
