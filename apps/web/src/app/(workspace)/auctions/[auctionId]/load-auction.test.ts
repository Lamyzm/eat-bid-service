import { describe, expect, test } from 'bun:test';

import type { MyAuctionOutcomeV1Response } from '@eatbid/contracts/api/v1/me';

import { detailAuction, detailRoster } from './__fixtures__/detail';
import { loadAuction, type AuctionDependencies } from './load-auction';

const NOW = '2026-12-04T03:00:00Z';
const BUSINESS = {
  businessId: '20',
  businessNumber: '9000000108',
  registeredAt: '2026-09-01T00:00:00Z',
  supplier: { kind: 'linked', supplierPartyId: '4200' },
  location: null,
  supplierLabel: '오뚜기축산'
} as const;

const value = (rate: string) =>
  ({
    rate: { value: rate, unit: 'percentage-points' },
    amount: { amount: '900000.00', currency: 'KRW' }
  }) as const;

function opened(state: 'awarded' | 'failed'): MyAuctionOutcomeV1Response {
  return {
    state: 'opened',
    asOf: NOW,
    openedAt: '2026-12-04T02:00:00Z',
    outcome: state === 'awarded' ? { state, winning: value('89.350') } : { state },
    floor: value('89.100'),
    bidderCount: 2,
    rows: [
      {
        businessId: '20',
        result: state === 'awarded' ? 'won' : 'failed',
        bid: value('89.350'),
        rank: { rank: 1, of: 2 },
        gapPp: null,
        shownValue: { state: 'none', reason: 'not-computed' },
        sameAsShown: null
      }
    ],
    meta: { calculationVersion: 'ledger-v1', roundSummaryBuildId: '7', learnedValueBuild: null }
  };
}

function dependencies(
  outcome: MyAuctionOutcomeV1Response,
  overrides: Partial<AuctionDependencies> = {}
): AuctionDependencies {
  return {
    auctionId: '1',
    now: NOW,
    parseId: (auctionId) => {
      if (!/^[1-9]\d*$/.test(auctionId)) throw new Error('잘못된 id');
      return auctionId;
    },
    readAuction: async () => ({ kind: 'auction', response: detailAuction() }),
    readBusinesses: async () => ({
      kind: 'businesses',
      // 시험 표본이라 계약 parse를 거치지 않는다.
      response: { businesses: [BUSINESS] } as never
    }),
    readOutcome: async () => ({ kind: 'outcome', response: outcome }),
    readBidValues: async () => ({
      state: 'open',
      computedAt: null,
      asOf: NOW,
      cells: [
        {
          registeredBusinessId: '20',
          cell: {
            state: 'value',
            method: 'learned',
            position: {
              amount: { amount: '892170.00', currency: 'KRW' },
              baseRelativeRate: { value: '89.2170', unit: 'percentage-points' }
            },
            nationalReason: null
          }
        }
      ]
    }),
    readLedger: async () => {
      throw new Error('장부 실패');
    },
    readRoster: async () => ({
      kind: 'roster',
      response: detailRoster(
        [
          { rate: '89.350', supplierPartyId: '4200', name: '오뚜기축산' },
          { rate: '89.600', supplierPartyId: '9101', name: '청솔식품' }
        ],
        { award: 0 }
      )
    }),
    readOpenAuctions: async () => {
      throw new Error('목록 실패');
    },
    ...overrides
  };
}

describe('공고 상세 로더', () => {
  test('숫자가 아닌 id와 없는 공고는 찾을 수 없음이다', async () => {
    expect((await loadAuction({ ...dependencies(opened('awarded')), auctionId: '01' })).kind).toBe(
      'not-found'
    );
    const missing = dependencies(opened('awarded'), {
      readAuction: async () => ({ kind: 'not-found' })
    });
    expect((await loadAuction(missing)).kind).toBe('not-found');
  });

  test('개찰 전이면 값 칸에 사업장 값을 싣고, 장부·목록을 못 읽어도 화면은 선다', async () => {
    const view = await loadAuction(dependencies({ state: 'not-opened', asOf: NOW }));
    expect(view.kind).toBe('before-open');
    if (view.kind !== 'before-open') return;
    expect(view.rail.kind).toBe('values');
    expect(view.past.rows).toEqual([]);
    expect(view.sameDay).toEqual([]);
  });

  test('명단 대기면 명단을 읽지 않고 예상 시각 한 줄과 사업장 칸을 낸다', async () => {
    let rosterReads = 0;
    const view = await loadAuction(
      dependencies(
        {
          state: 'roster-pending',
          asOf: NOW,
          openedAt: '2026-12-04T02:00:00Z',
          rosterExpectedAt: '2026-12-04T02:20:00Z',
          businessIds: ['20']
        },
        {
          readRoster: async () => {
            rosterReads += 1;
            throw new Error('읽으면 안 된다');
          }
        }
      )
    );
    expect(rosterReads).toBe(0);
    expect(view.kind).toBe('roster-waiting');
    if (view.kind !== 'roster-waiting' || view.body.kind !== 'roster-waiting') return;
    expect(view.body.expectedText).toBe('11:20쯤 명단이 나와요');
  });

  test('낙찰이면 명단 판과 내 사업장 줄을 낸다', async () => {
    const view = await loadAuction(dependencies(opened('awarded')));
    expect(view.kind).toBe('roster');
    if (view.kind !== 'roster' || view.body.kind !== 'roster') return;
    expect(view.body.roster?.above[0]?.mine).toBe(true);
    expect(view.body.place?.winningText).toBe('89.350%');
  });

  test('유찰이면 유찰 한 덩이와 명단을 낸다', async () => {
    const view = await loadAuction(dependencies(opened('failed')));
    expect(view.kind).toBe('failed');
    if (view.kind !== 'failed' || view.body.kind !== 'failed') return;
    expect(view.body.title).toBe('유찰이에요');
    expect(view.body.detail).toMatch(/^\d+월 \d+일 \d{2}:\d{2} 개찰 · 참여 2곳$/u);
  });
});
