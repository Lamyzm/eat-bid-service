import { describe, expect, test } from 'bun:test';

import { ledgerRow, ledgerValue } from '@/entities/auction-ledger/__fixtures__/ledger';
import { verdictOf } from '@/entities/auction-ledger/utils/ledger-score';
import { presentScore } from './present-score';

const value = (rate: string) => ({
  state: 'value' as const,
  value: ledgerValue(rate),
  modelVersion: 'm'
});

/** 2026-04~11 여덟 달에 한 줄씩 값이 있던 공고를 깔아 계산된 달을 6달 넘게 만든다. */
function history() {
  return ['04', '05', '06', '07', '08'].map((month, index) =>
    ledgerRow({
      auctionId: `h${index}`,
      openedMonth: `2026-${month}`,
      openedAt: `2026-${month}-10T02:00:00Z`
    })
  );
}

describe('최근 3개월 성적 띠', () => {
  test('결론 표지는 화면에 보이는 두 낙찰 수에서만 나온다', () => {
    for (let mine = 0; mine <= 3; mine += 1) {
      for (let ours = 0; ours <= 3; ours += 1) {
        const verdict = verdictOf({ computedMonths: 6, compared: 10, mine, ours });
        if (ours > mine) expect(verdict.kind).toBe('eatbid-better');
        if (mine > ours) expect(verdict.kind).toBe('mine-better');
        if (mine === ours) expect(verdict.kind).toBe('same');
      }
    }
    expect(verdictOf({ computedMonths: 5, compared: 7, mine: 0, ours: 4 })).toEqual({
      kind: 'not-yet',
      notices: 7
    });
  });

  test('분모는 eatbid 값이 있고 낙찰로 끝난 공고이고 유찰·결과 모름은 뺀 수로 따로 센다', () => {
    const rows = [
      ...history(),
      // 9~11월: eatbid 값이 딸 자리 둘, 내 낙찰 하나, 유찰 하나, 결과 모름 하나, 값 없음 하나
      ledgerRow({ auctionId: 'a', openedMonth: '2026-09', openedAt: '2026-09-02T02:00:00Z' }),
      ledgerRow({ auctionId: 'b', openedMonth: '2026-10', openedAt: '2026-10-02T02:00:00Z' }),
      ledgerRow({
        auctionId: 'c',
        openedMonth: '2026-10',
        openedAt: '2026-10-03T02:00:00Z',
        own: { value: ledgerValue('89.4000'), belowFloor: false, won: true },
        eatbid: value('89.5000')
      }),
      ledgerRow({
        auctionId: 'd',
        openedMonth: '2026-11',
        openedAt: '2026-11-02T02:00:00Z',
        outcome: { state: 'failed' }
      }),
      ledgerRow({
        auctionId: 'e',
        openedMonth: '2026-11',
        openedAt: '2026-11-03T02:00:00Z',
        outcome: { state: 'undetermined' }
      }),
      ledgerRow({
        auctionId: 'f',
        openedMonth: '2026-11',
        openedAt: '2026-11-04T02:00:00Z',
        eatbid: { state: 'none', reason: 'outside-pass' }
      }),
      // 12월은 진행 중이라 세지 않는다.
      ledgerRow({ auctionId: 'g' })
    ];
    const view = presentScore([{ businessId: '3', name: '(주)오뚜기축산', rows }], '2026-12-07');
    expect(view.rangeText).toBe('9~11월');
    expect(view.currentText).toBe('12월');
    expect(view.businesses[0]).toEqual({
      businessId: '3',
      name: '(주)오뚜기축산',
      compared: 3,
      mine: 1,
      ours: 2,
      failedExcluded: 1,
      unknownExcluded: 1,
      noValue: null,
      verdict: { kind: 'eatbid-better' }
    });
  });

  test('값이 있던 달이 6달보다 적으면 아직 모름이고 괄호 안 수는 견준 공고 수다', () => {
    const rows = [
      ledgerRow({ auctionId: 'a', openedMonth: '2026-11', openedAt: '2026-11-02T02:00:00Z' })
    ];
    const [score] = presentScore(
      [{ businessId: '3', name: '신성유통', rows }],
      '2026-12-07'
    ).businesses;
    expect(score?.verdict).toEqual({ kind: 'not-yet', notices: 1 });
  });

  test('석 달 모두 이용권 전이면 내 값은 낙찰로 끝난 공고 전체로 세고 eatbid 값은 이용권 없음이다', () => {
    const outsidePass = { state: 'none' as const, reason: 'outside-pass' as const };
    const rows = [
      ...history(),
      ledgerRow({
        auctionId: 'a',
        openedMonth: '2026-09',
        openedAt: '2026-09-02T02:00:00Z',
        eatbid: outsidePass,
        own: { value: ledgerValue('89.4000'), belowFloor: false, won: true }
      }),
      ledgerRow({
        auctionId: 'b',
        openedMonth: '2026-10',
        openedAt: '2026-10-02T02:00:00Z',
        eatbid: outsidePass
      }),
      ledgerRow({
        auctionId: 'c',
        openedMonth: '2026-11',
        openedAt: '2026-11-02T02:00:00Z',
        eatbid: outsidePass,
        outcome: { state: 'failed' }
      })
    ];
    const [score] = presentScore(
      [{ businessId: '3', name: '(주)오뚜기축산', rows }],
      '2026-12-07'
    ).businesses;
    expect(score).toMatchObject({
      compared: 2,
      mine: 1,
      ours: 0,
      failedExcluded: 1,
      noValue: 'outside-pass'
    });
    // 값이 없던 석 달은 두 낙찰 수를 견줄 수 없어 계산된 달이 6달을 넘어도 아직 모름이다.
    expect(score?.verdict).toEqual({ kind: 'not-yet', notices: 2 });
  });
});
