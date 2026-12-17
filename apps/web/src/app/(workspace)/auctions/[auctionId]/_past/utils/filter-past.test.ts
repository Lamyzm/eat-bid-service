import { describe, expect, test } from 'bun:test';

import { conditionsText, countIfToggled, filterPast, medianGap } from './filter-past';
import type { PastAwardsView, PastRow } from './past-view';

function row(
  input: Partial<PastRow> & { readonly auctionId: string; readonly gapPp: string }
): PastRow {
  return {
    at: 0,
    dateText: '11월 1일',
    baseText: '1,000원',
    floorText: '90.000%',
    winningText: '90.100%',
    gapText: '+0.100%p',
    bidderText: '10곳',
    winnerName: null,
    winnerMine: null,
    sameFloorRate: true,
    nearBase: true,
    recent: true,
    marks: {},
    isThis: false,
    ...input
  };
}

function view(rows: readonly PastRow[]): PastAwardsView {
  return {
    schoolName: '동면유치원',
    rows,
    axis: { from: 0, to: 1, ticks: [] },
    floorRateText: '90%',
    floorRate: '90.000',
    baseAmount: '1000.00',
    area: null,
    organizationId: '1'
  };
}

describe('지난 낙찰 조건 거름', () => {
  const rows = [
    row({ auctionId: '1', gapPp: '0.0100' }),
    row({ auctionId: '2', gapPp: '0.0300', sameFloorRate: false }),
    row({ auctionId: '3', gapPp: '0.0500', recent: false }),
    row({ auctionId: '4', gapPp: '0.0700', nearBase: false })
  ];

  test('조건이 모두 켜지면 하한율·기초금액이 맞는 줄만 남는다', () => {
    const shown = filterPast(view(rows), { period: '12m', off: [] });
    expect(shown.map((item) => item.auctionId)).toEqual(['1', '3']);
    expect(medianGap(shown)).toBe('0.03000');
  });

  test('6달이면 오래된 줄이 빠진다', () => {
    expect(filterPast(view(rows), { period: '6m', off: [] }).map((item) => item.auctionId)).toEqual(
      ['1']
    );
  });

  test('칸 옆 숫자는 그 조건 하나만 뒤집은 건수다', () => {
    expect(countIfToggled(view(rows), { period: '12m', off: [] }, 'floor-rate')).toBe(3);
    expect(countIfToggled(view(rows), { period: '12m', off: ['floor-rate'] }, 'floor-rate')).toBe(
      2
    );
  });

  test('조건 글은 끈 조건을 뺀다', () => {
    expect(conditionsText(view(rows), { period: '12m', off: [] })).toBe(
      '1년 · 하한율 90% · 기초금액 비슷한 공고'
    );
    expect(conditionsText(view(rows), { period: '6m', off: ['base-amount'] })).toBe(
      '6달 · 하한율 90%'
    );
  });

  test('이 공고 줄은 가운데값에 넣지 않는다', () => {
    expect(medianGap([row({ auctionId: '9', gapPp: '0.9000', isThis: true })])).toBeNull();
  });
});
