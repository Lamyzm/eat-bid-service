import { describe, expect, test } from 'bun:test';

import type { BusinessAuctionLedgerRead, MyBusinessesRead } from '@/api/account/server';
import { loadResultPage } from '@/app/(workspace)/today/load-result-page';
import {
  ledgerResponse,
  ledgerRow,
  ledgerValue
} from '@/entities/auction-ledger/__fixtures__/ledger';

import { loadReviewPage, type ReviewView } from './load-review-page';

function business(businessId: string, linked: boolean, supplierLabel: string | null) {
  return {
    businessId,
    supplierLabel,
    supplier: linked ? { kind: 'linked' } : { kind: 'unlinked' }
  };
}

function listed(...businesses: ReturnType<typeof business>[]): MyBusinessesRead {
  return { kind: 'businesses', response: { businesses } } as unknown as MyBusinessesRead;
}

function ready(view: ReviewView) {
  if (view.kind !== 'ready') throw new Error(`성적 화면이어야 하는데 ${view.kind}이다.`);
  return view;
}

const at = (month: string, day = '10') => ({
  openedMonth: month,
  openedAt: `${month}-${day}T02:00:00Z`
});

/** 사업장 둘의 2026-01~12 장부다. 둘째는 넣지 않은 공고와 하한미달이 섞인다. */
function rowsOf(businessId: string): ReturnType<typeof ledgerRow>[] {
  const second = businessId === '4';
  return [
    ...['01', '02', '03', '04', '05', '06', '07', '08'].map((month, index) =>
      ledgerRow({ businessId, auctionId: `h${index}`, ...at(`2026-${month}`) })
    ),
    ledgerRow({ businessId, auctionId: 'a', ...at('2026-09') }),
    ledgerRow({
      businessId,
      auctionId: 'b',
      ...at('2026-10'),
      own: second
        ? { value: ledgerValue('88.0000'), belowFloor: true, won: false }
        : { value: ledgerValue('89.3500'), belowFloor: false, won: true }
    }),
    ledgerRow({ businessId, auctionId: 'c', ...at('2026-11'), outcome: { state: 'failed' } }),
    ledgerRow({
      businessId,
      auctionId: 'd',
      ...at('2026-11', '12'),
      own: second ? null : undefined
    }),
    ledgerRow({ businessId, auctionId: 'e', ...at('2026-12', '03') })
  ];
}

/** 요청한 창 안의 줄만 돌려주는 가짜 장부 조회다. 두 화면이 서로 다른 창을 읽어도 같은 줄에서 세게 한다. */
async function readLedger(input: {
  readonly businessId: string;
  readonly fromMonth: string;
  readonly throughMonth: string;
}): Promise<BusinessAuctionLedgerRead> {
  const rows = rowsOf(input.businessId).filter(
    (row) => row.openedMonth >= input.fromMonth && row.openedMonth <= input.throughMonth
  );
  return { kind: 'ledger', response: ledgerResponse(rows, input.businessId) };
}

const readBusinesses = async () =>
  listed(business('3', true, '(주)오뚜기축산'), business('4', true, '신성유통'));

describe('성적 화면 조립', () => {
  test('같은 장부·같은 석 달이면 결과 화면 띠와 성적 화면의 사업장별 낙찰 수와 결론 표지가 같다', async () => {
    const result = await loadResultPage({
      search: { unit: null, month: null, day: null, firm: null, state: null },
      today: '2026-12-07',
      readBusinesses,
      readLedger
    });
    const review = ready(
      await loadReviewPage({
        search: { months: null },
        today: '2026-12-07',
        readBusinesses,
        readLedger
      })
    );
    if (result.kind !== 'ready') throw new Error('결과 화면이 서야 한다.');
    const fromResult = result.score.businesses.map((score) => ({
      businessId: score.businessId,
      compared: score.compared,
      mine: score.mine,
      ours: score.ours,
      verdict: score.verdict
    }));
    const fromReview = review.businesses.map(({ report }) => ({
      businessId: report.businessId,
      compared: report.compared,
      mine: report.mine.count,
      ours: report.ours.count,
      verdict: report.verdict
    }));
    expect(fromReview).toEqual(fromResult);
    // 같은 집 사업장을 합치지 않는다.
    expect(fromReview.map((line) => line.businessId)).toEqual(['3', '4']);
    expect(fromReview[0]?.mine).toBe(1);
    expect(fromReview[1]?.mine).toBe(0);
  });

  test('장부는 진행 중인 달을 뺀 앞 12달을 읽고, 기간을 고르지 않으면 달별 낙찰은 6달이다', async () => {
    const asked: unknown[] = [];
    const view = ready(
      await loadReviewPage({
        search: { months: null },
        today: '2026-12-07',
        readBusinesses,
        readLedger: async (input) => {
          asked.push(input);
          return readLedger(input);
        }
      })
    );
    expect(asked[0]).toEqual({ businessId: '3', fromMonth: '2025-12', throughMonth: '2026-11' });
    expect(view.rangeText).toBe('9월부터 11월');
    expect(view.businesses[0]?.trend.cells.length).toBe(6);
    expect(view.trendOptions).toEqual([
      { months: 3, href: '/review?months=3', selected: false },
      { months: 6, href: '/review', selected: true },
      { months: 12, href: '/review?months=12', selected: false }
    ]);
  });

  test('사업장이 없으면 사업장 없음, 이어진 사업장이 없으면 연결 없음, 조회가 던지면 실패다', async () => {
    const base = { search: { months: null }, today: '2026-12-07', readLedger };
    expect(await loadReviewPage({ ...base, readBusinesses: async () => listed() })).toEqual({
      kind: 'no-business'
    });
    expect(
      await loadReviewPage({
        ...base,
        readBusinesses: async () => listed(business('3', false, null))
      })
    ).toEqual({ kind: 'unlinked' });
    expect(
      await loadReviewPage({
        ...base,
        readBusinesses: async () => {
          throw new Error('끊김');
        }
      })
    ).toEqual({ kind: 'failed' });
  });
});
