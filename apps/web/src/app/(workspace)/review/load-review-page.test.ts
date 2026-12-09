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

function summary(view: ReviewView) {
  const board = ready(view);
  if (board.focus.kind !== 'all') throw new Error(`전체 표여야 하는데 ${board.focus.kind}이다.`);
  return board.focus.rows;
}

function single(view: ReviewView) {
  const board = ready(view);
  if (board.focus.kind !== 'business')
    throw new Error(`사업장 판이어야 하는데 ${board.focus.kind}이다.`);
  return board.focus.board;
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
    const review = summary(
      await loadReviewPage({
        search: { months: null, business: null },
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
    const fromReview = review.map(({ report }) => ({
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

  test('사업장을 고르면 그 사업장 장부만 진행 중인 달을 뺀 앞 12달로 읽고, 기간을 고르지 않으면 달별 낙찰은 6달이다', async () => {
    const asked: unknown[] = [];
    const view = await loadReviewPage({
      search: { months: null, business: '4' },
      today: '2026-12-07',
      readBusinesses,
      readLedger: async (input) => {
        asked.push(input);
        return readLedger(input);
      }
    });
    expect(asked).toEqual([{ businessId: '4', fromMonth: '2025-12', throughMonth: '2026-11' }]);
    const board = single(view);
    expect(board.report.name).toBe('신성유통');
    expect(board.trend.cells.length).toBe(6);
    // 값 종류(학습 값·계산식 값)는 운영자 업체 판에만 선다(ADR 0089 결정 7).
    expect(board.valueKinds).toBeUndefined();
    expect(ready(view).rangeText).toBe('9월부터 11월');
    // 기간을 바꿔도 고른 사업장이 주소에 남는다.
    expect(ready(view).trendOptions).toEqual([
      { months: 3, href: '/review?business=4&months=3', selected: false },
      { months: 6, href: '/review?business=4', selected: true },
      { months: 12, href: '/review?business=4&months=12', selected: false }
    ]);
  });

  test('사업장이 여럿이면 기본은 전체이고, 고르개는 전체 다음에 사업장을 등록 순서로 두며 고른 기간을 싣는다', async () => {
    const view = await loadReviewPage({
      search: { months: 12, business: null },
      today: '2026-12-07',
      readBusinesses,
      readLedger
    });
    expect(ready(view).choices).toEqual([
      { businessId: null, label: '전체', href: '/review?months=12', selected: true },
      {
        businessId: '3',
        label: '(주)오뚜기축산',
        href: '/review?business=3&months=12',
        selected: false
      },
      { businessId: '4', label: '신성유통', href: '/review?business=4&months=12', selected: false }
    ]);
    expect(summary(view).map((row) => row.href)).toEqual([
      '/review?business=3&months=12',
      '/review?business=4&months=12'
    ]);
  });

  test('사업장이 하나뿐이면 고르개 없이 바로 그 사업장 판이다', async () => {
    const view = await loadReviewPage({
      search: { months: null, business: null },
      today: '2026-12-07',
      readBusinesses: async () => listed(business('3', true, '(주)오뚜기축산')),
      readLedger
    });
    expect(ready(view).choices).toEqual([]);
    expect(single(view).report.businessId).toBe('3');
    expect(ready(view).trendOptions[0]?.href).toBe('/review?months=3');
  });

  test('주소의 사업장이 내 목록에 없으면 장부를 읽지 않고 찾지 못함과 전체로 가는 주소를 낸다', async () => {
    const asked: unknown[] = [];
    const view = await loadReviewPage({
      search: { months: null, business: '99' },
      today: '2026-12-07',
      readBusinesses,
      readLedger: async (input) => {
        asked.push(input);
        return readLedger(input);
      }
    });
    expect(asked).toEqual([]);
    expect(ready(view).focus).toEqual({ kind: 'missing', allHref: '/review' });
    expect(ready(view).choices.every((choice) => !choice.selected)).toBe(true);
  });

  test('사업장이 없으면 사업장 없음, 이어진 사업장이 없으면 연결 없음, 조회가 던지면 실패다', async () => {
    const base = { search: { months: null, business: null }, today: '2026-12-07', readLedger };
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

  test('사업장 목록이나 장부가 403이면 다시 시도가 아니라 권한 없음이다', async () => {
    const search = { months: null, business: null };
    expect(
      await loadReviewPage({
        search,
        today: '2026-12-07',
        readLedger,
        readBusinesses: async () => ({ kind: 'forbidden' })
      })
    ).toEqual({ kind: 'forbidden' });
    expect(
      await loadReviewPage({
        search,
        today: '2026-12-07',
        readBusinesses: async () => listed(business('3', true, '오뚜기축산')),
        readLedger: async () => ({ kind: 'forbidden' })
      })
    ).toEqual({ kind: 'forbidden' });
  });
});
