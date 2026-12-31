import { describe, expect, test } from 'bun:test';

import { isNoBusinessConnected } from './extension-connected';

const connected = { firstEatObservedAt: '2026-12-15T00:00:00Z' };
const notYet = { firstEatObservedAt: null };

describe('확장을 한 번도 연결하지 않았는지', () => {
  test('사업장이 없거나 모두 연결 전이면 참이다', () => {
    expect(isNoBusinessConnected([])).toBe(true);
    expect(isNoBusinessConnected([notYet, notYet])).toBe(true);
  });

  test('한 곳이라도 연결했으면 거짓이다', () => {
    expect(isNoBusinessConnected([notYet, connected])).toBe(false);
  });
});
