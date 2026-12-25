import { describe, expect, test } from 'bun:test';

import { bubbleNow, opensBubbleOnly, type Bubble } from './bubble';

const install: Bubble = { kind: 'install', open: true, copied: false, quiet: false };

describe('eaT에서 열기 말풍선의 판정(#1438)', () => {
  test('확장을 더하라는 말풍선이 열린 채로 확장이 생기면 더했다는 말로 바뀐다', () => {
    expect(bubbleNow(install, 'notice')).toEqual({ ...install, kind: 'added' });
  });

  test('확장이 아닌 까닭으로 할 일이 바뀌면 더하라는 말풍선을 닫는다', () => {
    expect(bubbleNow(install, 'front').open).toBe(false);
    expect(bubbleNow(install, 'number').open).toBe(false);
  });

  test('할 일이 그대로이거나 다른 말풍선이면 건드리지 않는다', () => {
    expect(bubbleNow(install, 'install')).toBe(install);
    const failed: Bubble = { ...install, kind: 'failed' };
    expect(bubbleNow(failed, 'front')).toBe(failed);
  });

  test('eaT를 여는 단추는 말풍선이 떠 있어도 다시 누르면 연다', () => {
    expect((['notice', 'front', 'install', 'number'] as const).filter(opensBubbleOnly)).toEqual([
      'install',
      'number'
    ]);
  });
});
