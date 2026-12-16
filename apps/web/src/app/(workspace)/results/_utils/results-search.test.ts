import { describe, expect, test } from 'bun:test';

import { ledgerConditionsOf, monthHref } from './results-search';

describe('결과 주소 조건', () => {
  test('틀린 달·사업장 번호는 그 축을 버린다', () => {
    expect(ledgerConditionsOf({ m: '2026-13', biz: '0x1', result: null })).toEqual({ month: null, businessIds: [], result: null });
    expect(ledgerConditionsOf({ m: '2026-11', biz: '22', result: 'won' })).toEqual({ month: '2026-11', businessIds: ['22'], result: 'won' });
  });

  test('이번 달 탭은 달을 싣지 않고 고른 사업장은 이어 간다', () => {
    expect(monthHref('2026-12', '2026-12', [])).toBe('/results');
    expect(monthHref('2026-11', '2026-12', ['22'])).toBe('/results?m=2026-11&biz=22');
  });
});
