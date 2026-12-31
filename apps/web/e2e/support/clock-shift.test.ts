import { describe, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const MODULE = fileURLToPath(new URL('./clock-shift.mjs', import.meta.url));
/** 제품의 지금(`systemClock`)이 읽는 Temporal이다. */
const TEMPORAL = createRequire(import.meta.resolve('@eatbid/domain')).resolve('temporal-polyfill');
const DAY = 86_400_000;
const SHIFT = -40 * DAY;

/** 시계를 옮긴 프로세스 안에서 여러 길로 읽은 지금과, 옮기지 않은 것들이다. */
const PROBE = `
const { Temporal } = await import(${JSON.stringify(pathToFileURL(TEMPORAL).href)});
const start = Date.now();
await new Promise((resolve) => setTimeout(resolve, 60));
const now = new Date();
console.log(JSON.stringify({
  now: [
    Date.now(),
    now.getTime(),
    Date.parse(Date()),
    performance.timeOrigin + performance.now(),
    Temporal.Now.instant().epochMilliseconds,
    Temporal.Now.zonedDateTimeISO('Asia/Seoul').epochMilliseconds
  ],
  elapsed: Date.now() - start,
  given: new Date(2026, 11, 30, 15).getMonth(),
  temporal: typeof globalThis.Temporal,
  isDate: [now instanceof Date, now.constructor === Date]
}));
`;

/** 시험이 띄우는 프로세스의 런타임과, 시계를 옮기는 모듈을 먼저 읽히는 인자다. */
const BUN = [process.execPath, '--preload', MODULE, '--eval', PROBE];
const NODE = [
  'node',
  `--import=${pathToFileURL(MODULE).href}`,
  '--input-type=module',
  '--eval',
  PROBE
];

function probe([command, ...args]: readonly string[], shift: number | null) {
  const { EATBID_E2E_CLOCK_SHIFT_MS: _, ...inherited } = process.env;
  const { stdout, stderr } = spawnSync(command!, args, {
    encoding: 'utf8',
    env: shift === null ? inherited : { ...inherited, EATBID_E2E_CLOCK_SHIFT_MS: String(shift) }
  });
  return { stderr, read: () => JSON.parse(stdout) };
}

/** 프로세스를 띄우고 답을 읽는 사이만큼은 어긋난다. */
function expectNow(seen: readonly number[], shift: number) {
  for (const now of seen) expect(Math.abs(now - Date.now() - shift)).toBeLessThan(20_000);
}

function expectShifted(command: readonly string[], temporal: 'object' | 'undefined') {
  const seen = probe(command, SHIFT).read();
  expect(seen.temporal).toBe(temporal);
  expectNow(seen.now, SHIFT);
  expect(seen.elapsed).toBeGreaterThanOrEqual(50);
  expect(seen.elapsed).toBeLessThan(20_000);
  expect(seen.given).toBe(11);
  expect(seen.isDate).toEqual([true, true]);
}

describe('시험의 시계 옮기기', () => {
  test('fixture 서버의 bun에서 지금을 읽는 모든 길이 같은 만큼 옮겨지고 시간은 그대로 흐른다', () => {
    expectShifted(BUN, 'undefined');
  });

  test('web 서버의 Node에서 지금을 읽는 모든 길이 같은 만큼 옮겨지고 시간은 그대로 흐른다', () => {
    expectShifted(NODE, 'undefined');
  });

  // Temporal을 갖춘 런타임은 폴리필이 아니라 제 시계를 읽으므로 따로 옮겨야 한다.
  test('Temporal을 갖춘 Node에서도 지금을 읽는 모든 길이 같은 만큼 옮겨지고 시간은 그대로 흐른다', () => {
    const [node, ...args] = NODE;
    expectShifted([node!, '--harmony-temporal', ...args], 'object');
  });

  test('옮길 양을 받지 않은 프로세스의 시각은 그대로다', () => {
    expectNow(probe(BUN, null).read().now, 0);
  });

  test('옮길 양이 숫자가 아니면 실제 시각으로 조용히 돌지 않고 멈춘다', () => {
    expect(probe(BUN, Number.NaN).stderr).toContain('밀리초 정수여야 한다');
  });
});
