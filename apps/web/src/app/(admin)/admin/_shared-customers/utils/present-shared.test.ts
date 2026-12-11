import { describe, expect, test } from 'bun:test';

import type { OperatorSharedCounterpart } from '@/api/operator';
import { counterpartLine, percentText, sharedSummaryText, windowText } from './present-shared';

const counterpart: OperatorSharedCounterpart = {
  customer: { workspaceId: '5', name: { kind: 'unnamed' }, standing: 'active' },
  registeredBusinessId: '51',
  businessNumber: '1248100998',
  label: '오뚜기축산',
  sharedCount: 41,
  ownAttemptCount: 212,
  counterpartAttemptCount: 60,
  byArea: false,
  lastSharedOn: '2026-12-08'
};

describe('함께 넣은 고객의 말', () => {
  test('새 고객 줄은 가장 많이 겹친 상대와 상대 쪽 비율, 나머지 수를 쓴다', () => {
    expect(
      sharedSummaryText({ state: 'counted', top: counterpart, otherCount: 1, uncountableCount: 0 })
    ).toBe('오뚜기축산 41건 · 오뚜기축산 투찰의 68% 외 1곳');
  });

  test('대상이 셀 수 없으면 0건이 아니라 지역을 정하라는 말이고, 상대만 셀 수 없으면 그 수를 덧붙인다', () => {
    expect(sharedSummaryText({ state: 'uncountable' })).toBe('지역 정해야 셀 수 있음');
    expect(
      sharedSummaryText({ state: 'counted', top: null, otherCount: 0, uncountableCount: 2 })
    ).toBe('셀 수 없음 2곳');
    expect(
      sharedSummaryText({ state: 'counted', top: null, otherCount: 0, uncountableCount: 0 })
    ).toBeNull();
  });

  test('넣을 지역으로 셌으면 투찰 대신 공고라 쓰고 기준을 붙이며, 상호가 없으면 고객 이름이다', () => {
    const byArea = { ...counterpart, label: null, byArea: true };
    expect(
      sharedSummaryText({ state: 'counted', top: byArea, otherCount: 0, uncountableCount: 1 })
    ).toBe('고객 5 41건 · 고객 5 공고의 68% · 넣을 지역 기준 · 셀 수 없음 1곳');
  });

  test('고객 화면 한 줄은 상대 쪽 비율을 대상 쪽보다 먼저 쓰고 마지막 날을 붙인다', () => {
    expect(counterpartLine(counterpart, 2026)).toEqual({
      name: '오뚜기축산',
      standing: '이용 중',
      shared: '함께 41건',
      detail: '오뚜기축산 투찰 60건의 68% · 이 업체 212건의 19% · 마지막 12-08'
    });
    expect(counterpartLine({ ...counterpart, lastSharedOn: '2025-12-30' }, 2026).detail).toEndWith(
      '마지막 2025-12-30'
    );
  });

  test('반올림이 0이어도 겹침이 있으면 1% 미만이고, 기간은 달 둘을 잇는다', () => {
    expect(percentText(1, 300)).toBe('1% 미만');
    expect(percentText(0, 300)).toBe('0%');
    expect(windowText({ fromMonth: '2026-01', throughMonth: '2026-12' })).toBe('2026-01~2026-12');
  });
});
