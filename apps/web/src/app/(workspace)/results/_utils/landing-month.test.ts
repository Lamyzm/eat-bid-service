import { describe, expect, test } from 'bun:test';

import { landingMonthOf } from './landing-month';

const open = { month: null, businessIds: [], result: null } as const;
const ledger = (total: number, months: readonly [string, number][], before = 0) => ({
  month: '2026-12',
  months: months.map(([month, count]) => ({ month, count })),
  summary: { total, won: 0, aboveFloor: 0, belowFloor: 0, failed: 0, unknown: 0, rosterPending: 0 },
  ...(before === 0 ? {} : { beforeOpening: { total: before, rows: [] } })
});

describe('결과 첫 화면이 빈 이번 달이면 지난달을 연다(#1157)', () => {
  test('이번 달에 넣은 공고가 없으면 넣은 공고가 있는 가장 최근 지난달이다', () => {
    expect(
      landingMonthOf(
        open,
        ledger(0, [
          ['2026-10', 7],
          ['2026-11', 17],
          ['2026-12', 0]
        ])
      )
    ).toBe('2026-11');
  });

  test('이번 달에 결과 줄이나 개찰 전 줄이 있으면 이번 달 그대로다', () => {
    expect(
      landingMonthOf(
        open,
        ledger(3, [
          ['2026-11', 17],
          ['2026-12', 3]
        ])
      )
    ).toBeNull();
    expect(
      landingMonthOf(
        open,
        ledger(
          0,
          [
            ['2026-11', 17],
            ['2026-12', 0]
          ],
          2
        )
      )
    ).toBeNull();
  });

  test('사용자가 달·사업장·결과를 고른 주소는 건드리지 않고, 지난달도 비었으면 그대로다', () => {
    const months: [string, number][] = [
      ['2026-11', 17],
      ['2026-12', 0]
    ];
    expect(landingMonthOf({ ...open, month: '2026-12' }, ledger(0, months))).toBeNull();
    expect(landingMonthOf({ ...open, businessIds: ['3'] }, ledger(0, months))).toBeNull();
    expect(
      landingMonthOf(
        open,
        ledger(0, [
          ['2026-11', 0],
          ['2026-12', 0]
        ])
      )
    ).toBeNull();
  });
});
