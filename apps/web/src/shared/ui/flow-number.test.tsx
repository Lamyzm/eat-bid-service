import { describe, expect, test } from 'bun:test';
import path from 'node:path';

// 서버가 그린 첫 그림은 DOM이 없는 따로 띄운 bun 프로세스에서 본다. 같은 시험 프로세스에서는 앞서 돈 다른 시험(숫자 카드 등)이 happy-dom 위에서
// `@number-flow/react`를 먼저 불러 두면 그 모듈의 브라우저 판정(`esm-env`)이 굳어, 뒤에서 판정을 바꿔도 서버 그림이 빈 채로 나온다 — 시험 차례에
// 따라 붙었다 떨어지는 시험이 된다(PR #1228 CI). 따로 띄운 프로세스는 Next 서버처럼 window가 없어 판정을 흉내 낼 필요도 없다.
const WEB_ROOT = path.resolve(import.meta.dir, '../../..');
const SCRIPT = path.join(import.meta.dir, '__fixtures__', 'flow-number-ssr.tsx');

function serverHtml(): Readonly<Record<'percent' | 'bid' | 'count', string>> {
  const result = Bun.spawnSync([process.execPath, SCRIPT], { cwd: WEB_ROOT });
  if (result.exitCode !== 0) throw new Error(result.stderr.toString());
  return JSON.parse(result.stdout.toString().trim().split('\n').at(-1) ?? '{}');
}

describe('굴러가는 숫자(flow-number)', () => {
  const html = serverHtml();

  test('서버가 그린 첫 그림에 다 된 숫자 글자가 그대로 있다', () => {
    expect(html.percent).toContain('88.642%');
    expect(html.percent).toContain('tabular-nums');
    expect(html.percent).toContain('tracking-number');
  });

  test('eatbid 값은 소수 셋에서 버리고 건수는 쉼표와 단위를 붙인다', () => {
    expect(html.bid).toContain('88.585%');
    expect(html.count).toContain('1,234건');
  });
});
