import { describe, expect, test } from 'bun:test';

import { Temporal } from '@eatbid/domain';

import { presentScore } from '@/app/(workspace)/today/_score/utils/present-score';
import { ledgerRow, ledgerValue } from '@/entities/auction-ledger/__fixtures__/ledger';

import { presentReport, reportPeriod } from './present-report';

const value = (rate: string, amount = '1000000.00') => ({
  state: 'value' as const,
  value: ledgerValue(rate, amount),
  modelVersion: 'm'
});

const at = (month: string, day = '10') => ({
  openedMonth: month,
  openedAt: `${month}-${day}T02:00:00Z`
});

/** 2026-03~08 여섯 달에 한 줄씩 값이 있던 공고다. 계산된 달을 6달 넘게 만든다. */
function history() {
  return ['03', '04', '05', '06', '07', '08'].map((month, index) =>
    ledgerRow({ auctionId: `h${index}`, ...at(`2026-${month}`) })
  );
}

/** 9~11월 넣은 공고 일곱: eatbid 낙찰 자리 셋, 내 낙찰 하나, 하한미달 하나, 유찰 하나, 결과 모름 하나, 값 없음 하나. */
function recent() {
  return [
    ledgerRow({ auctionId: 'a', ...at('2026-09'), eatbid: value('89.3000', '12840000.00') }),
    ledgerRow({ auctionId: 'b', ...at('2026-10'), eatbid: value('89.2000', '7000000.00') }),
    ledgerRow({
      auctionId: 'c',
      ...at('2026-10', '20'),
      own: { value: ledgerValue('89.4000', '5000000.00'), belowFloor: false, won: true },
      eatbid: value('89.5000')
    }),
    ledgerRow({
      auctionId: 'd',
      ...at('2026-11'),
      own: { value: ledgerValue('88.0000'), belowFloor: true, won: false }
    }),
    ledgerRow({ auctionId: 'e', ...at('2026-11', '11'), outcome: { state: 'failed' } }),
    ledgerRow({ auctionId: 'f', ...at('2026-11', '12'), outcome: { state: 'undetermined' } }),
    ledgerRow({
      auctionId: 'g',
      ...at('2026-11', '13'),
      eatbid: { state: 'none', reason: 'outside-pass' }
    }),
    // 넣지 않은 공고는 어디에도 세지 않는다.
    ledgerRow({ auctionId: 'h', ...at('2026-11', '14'), own: null })
  ];
}

const current = Temporal.PlainYearMonth.from('2026-12');

describe('성적 화면 사업장 판 위쪽', () => {
  test('같은 공고·같은 석 달이면 결과 화면 띠와 성적 화면의 낙찰 수·분모·결론 표지가 같다', () => {
    const rows = [...history(), ...recent()];
    const business = { businessId: '3', name: '(주)오뚜기축산', rows };
    const [band] = presentScore([business], '2026-12-07').businesses;
    const report = presentReport(business, reportPeriod(current), current);
    expect(band).toBeDefined();
    expect({
      compared: report.compared,
      mine: report.mine.count,
      ours: report.ours.count,
      failedExcluded: report.failedExcluded,
      unknownExcluded: report.unknownExcluded,
      verdict: report.verdict
    }).toEqual({
      compared: band?.compared,
      mine: band?.mine,
      ours: band?.ours,
      failedExcluded: band?.failedExcluded,
      unknownExcluded: band?.unknownExcluded,
      verdict: band?.verdict
    });
  });

  test('두 줄의 낙찰 수와 만 원 단위 금액, 낙찰 없는 달, 하한 위 비율과 낙찰 비율을 사업장 하나로 센다', () => {
    const rows = [...history(), ...recent()];
    const report = presentReport(
      { businessId: '3', name: '(주)오뚜기축산', rows },
      reportPeriod(current),
      current
    );
    expect(report.placed).toBe(7);
    expect(report.compared).toBe(4);
    // a·b와 내가 하한미달이던 d에서 eatbid 값이 낙찰 값보다 낮다.
    expect(report.ours).toEqual({ count: 3, amountText: '2,084만 원', emptyMonths: 0 });
    expect(report.mine).toEqual({ count: 1, amountText: '500만 원', emptyMonths: 2 });
    expect(report.countedMonths).toBe(3);
    expect(report.verdict).toEqual({ kind: 'eatbid-better' });
    expect(report.noValue).toBeNull();
    // 하한 위: a·b·c·g(c는 낙찰) 넷, 하한미달 d 하나. 유찰 e·결과 모름 f는 뺀다.
    expect(report.floor).toEqual({
      above: { total: 5, part: 4, percentText: '80.0%' },
      below: 1,
      won: { total: 4, part: 1, percentText: '25.0%' },
      failedExcluded: 1,
      unknownExcluded: 1
    });
  });

  test('넣은 공고가 모두 이용권 전이면 eatbid 값 줄은 까닭을 말하고 내 값 줄은 낙찰로 끝난 공고 전체로 센다', () => {
    const outsidePass = { state: 'none' as const, reason: 'outside-pass' as const };
    const rows = [
      ...history(),
      ledgerRow({
        auctionId: 'a',
        ...at('2026-10'),
        eatbid: outsidePass,
        own: { value: ledgerValue('89.4000', '5000000.00'), belowFloor: false, won: true }
      }),
      ledgerRow({ auctionId: 'b', ...at('2026-11'), eatbid: outsidePass })
    ];
    const business = { businessId: '9', name: '외부 업체', rows };
    const report = presentReport(business, reportPeriod(current), current);
    expect(report.noValue).toBe('outside-pass');
    expect(report.compared).toBe(2);
    expect(report.mine).toEqual({ count: 1, amountText: '500만 원', emptyMonths: 1 });
    expect(report.ours.count).toBe(0);
    expect(report.countedMonths).toBe(2);
    expect(report.verdict).toEqual({ kind: 'not-yet', notices: 2 });
    // 결과 화면 띠와 같은 수를 낸다.
    const [band] = presentScore([business], '2026-12-07').businesses;
    expect(band).toMatchObject({ compared: 2, mine: 1, ours: 0, noValue: 'outside-pass' });
  });

  test('기간 말은 해가 같으면 달만, 해가 걸치면 해를 붙인다', () => {
    expect(reportPeriod(current).rangeText).toBe('9월부터 11월');
    expect(reportPeriod(Temporal.PlainYearMonth.from('2027-02')).rangeText).toBe(
      '2026년 11월부터 2027년 1월'
    );
  });
});
