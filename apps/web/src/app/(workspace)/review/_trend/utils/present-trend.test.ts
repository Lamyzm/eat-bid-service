import { describe, expect, test } from 'bun:test';

import { Temporal } from '@eatbid/domain';

import { ledgerRow, ledgerValue } from '@/entities/auction-ledger/__fixtures__/ledger';

import { presentReport, reportPeriod } from '@/app/(workspace)/review/_report/utils/present-report';
import { presentTrend } from './present-trend';

const at = (month: string, day = '10') => ({
  openedMonth: month,
  openedAt: `${month}-${day}T02:00:00Z`
});

const current = Temporal.PlainYearMonth.from('2026-12');

const rows = [
  ledgerRow({ auctionId: 'a', ...at('2026-06') }),
  ledgerRow({
    auctionId: 'b',
    ...at('2026-08'),
    eatbid: { state: 'none', reason: 'not-computed' }
  }),
  ledgerRow({ auctionId: 'c', ...at('2026-09') }),
  ledgerRow({ auctionId: 'd', ...at('2026-10'), outcome: { state: 'failed' } }),
  ledgerRow({
    auctionId: 'e',
    ...at('2026-11'),
    own: { value: null, belowFloor: false, won: true },
    eatbid: {
      state: 'value',
      value: {
        rate: { value: '89.5000', unit: 'percentage-points' },
        amount: { amount: '1000000.00', currency: 'KRW' }
      },
      modelVersion: 'm'
    }
  }),
  // 진행 중인 달은 그리지 않는다.
  ledgerRow({ auctionId: 'f', ...at('2026-12') })
];

/** 입금 확인 전 줄에 미리 계산해 둔 값이다. 2026-09까지 학습한 모형의 값이다. */
const before = (rate: string) => ({
  value: ledgerValue(rate, '893000.00'),
  modelVersion: '207040fa1412',
  trainingFromMonth: '2023-08',
  trainingThroughMonth: '2026-09'
});

describe('성적 화면 달별 낙찰', () => {
  test('고른 달 수만큼 끝난 달을 그리고 넣은 공고가 없거나 값이 없는 달은 끊는다', () => {
    const trend = presentTrend(rows, current, 6);
    expect(trend.rangeText).toBe('2026년 6월부터 11월');
    expect(trend.cells.map((cell) => [cell.monthText, cell.gap?.kind ?? null])).toEqual([
      ['6월', null],
      ['7월', 'no-notice'],
      ['8월', 'no-value'],
      ['9월', null],
      ['10월', 'no-result'],
      ['11월', null]
    ]);
    expect(trend.placed).toBe(5);
    expect(trend.ours).toBe(2);
    expect(trend.mine).toBe(1);
    // 낙찰했지만 금액을 모르는 줄이 있으면 금액은 모름이다.
    expect(trend.cells[5]?.mine).toEqual({ count: 1, amountText: null });
  });

  test('석 달 보기의 달 합은 위 석 달 칸의 두 낙찰 수와 같다', () => {
    const trend = presentTrend(rows, current, 3);
    const report = presentReport(
      { businessId: '3', name: '신성유통', rows },
      reportPeriod(current),
      current
    );
    expect(trend.mine).toBe(report.mine.count);
    expect(trend.ours).toBe(report.ours.count);
    expect(trend.placed).toBe(report.placed);
  });

  test('12달 보기에서 해가 바뀌면 첫 달과 1월에 해를 붙인다', () => {
    const trend = presentTrend(rows, current, 12);
    expect(trend.cells.length).toBe(12);
    expect(trend.rangeText).toBe('2025년 12월부터 2026년 11월');
    expect(trend.cells.filter((cell) => cell.yearText !== null).map((cell) => cell.month)).toEqual([
      '2025-12',
      '2026-01'
    ]);
  });

  test('입금 확인 전 달에 미리 계산해 둔 값이 있으면 그 값으로 따로 견주고 기간 합계에는 넣지 않는다', () => {
    const outside = { state: 'none', reason: 'outside-pass' } as const;
    const trend = presentTrend(
      [
        // 미리 계산해 둔 값(89.300)이 낙찰(89.400)보다 낮아 딴다.
        {
          ...ledgerRow({ auctionId: 'p', ...at('2026-10'), eatbid: outside }),
          beforePass: before('89.3000')
        },
        // 미리 계산해 둔 값이 없는 줄은 셈에 들지 않는다.
        { ...ledgerRow({ auctionId: 'q', ...at('2026-10'), eatbid: outside }), beforePass: null },
        // 미리 계산해 둔 값도 없는 입금 확인 전 달은 그대로 끊긴다.
        { ...ledgerRow({ auctionId: 'r', ...at('2026-11'), eatbid: outside }), beforePass: null }
      ],
      current,
      3
    );
    expect(trend.cells.map((cell) => [cell.monthText, cell.gap?.kind ?? null])).toEqual([
      ['9월', 'no-notice'],
      ['10월', 'no-value'],
      ['11월', 'no-value']
    ]);
    expect(trend.cells[1]?.beforePass).toEqual({
      mine: { count: 0, amountText: '0원' },
      ours: { count: 1, amountText: '89만 원' }
    });
    expect(trend.cells[2]?.beforePass).toBeNull();
    expect(trend.ours).toBe(0);
  });
});
