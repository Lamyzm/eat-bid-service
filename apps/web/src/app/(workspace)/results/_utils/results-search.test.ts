import { describe, expect, test } from 'bun:test';

import { ledgerConditionsOf, monthHref } from './results-search';

describe('결과 주소 조건', () => {
  test('틀린 달·사업장 번호는 그 축을 버린다', () => {
    expect(ledgerConditionsOf({ m: '2026-13', biz: '0x1', result: null })).toEqual({ month: null, businessIds: [], result: null });
    expect(ledgerConditionsOf({ m: '2026-11', biz: '22', result: 'won' })).toEqual({ month: '2026-11', businessIds: ['22'], result: 'won' });
  });

  test('이번 달 탭도 달을 실어 눌렀을 때 이번 달에 머물고, 고른 사업장은 이어 간다(#1157)', () => {
    // 달 없는 `/results`는 첫 화면이라 이번 달이 비면 지난달로 옮겨 간다. 탭은 달을 실어야 그 달이 열린다.
    expect(monthHref('2026-12', [])).toBe('/results?m=2026-12');
    expect(monthHref('2026-11', ['22'])).toBe('/results?m=2026-11&biz=22');
  });
});
