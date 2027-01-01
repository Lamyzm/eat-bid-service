import { describe, expect, test } from 'bun:test';

import type { MyBusinessesRead, BusinessAuctionLedgerRead } from '@/api/account/server';
import type { OpenAuctionListRead } from '@/api/auctions/server';
import type { OrganizationBiddersRead, OrganizationProfileRead } from '@/api/organizations/server';
import {
  ledgerResponse,
  ledgerRow,
  ledgerValue
} from '@/entities/auction-ledger/__fixtures__/ledger';

import { awardedRows, filterPast, medianGap } from './_past/utils/filter-past';
import { headingFacts } from './_past/utils/heading-facts';
import { presentRecord } from './_record/utils/present-record';
import { loadOrganization, type Dependencies, type SchoolView } from './load-organization';

function business(businessId: string, supplierPartyId: string | null, supplierLabel: string) {
  return {
    businessId,
    supplierLabel,
    supplier:
      supplierPartyId === null ? { kind: 'unobserved' } : { kind: 'linked', supplierPartyId }
  };
}

function listed(...businesses: ReturnType<typeof business>[]): MyBusinessesRead {
  return { kind: 'businesses', response: { businesses } } as unknown as MyBusinessesRead;
}

function ledger(
  rows: ReturnType<typeof ledgerRow>[],
  linked: readonly string[] = ['3', '4']
): BusinessAuctionLedgerRead {
  return {
    kind: 'ledger',
    response: {
      ...ledgerResponse(rows),
      businesses: linked.map((businessId) => ({ businessId, linked: true }))
    }
  };
}

const PROFILE: OrganizationProfileRead = {
  kind: 'profile',
  response: {
    organization: { organizationId: '41', name: '칠산초등학교', type: 'school' },
    eligibilityAreas: [
      {
        area: { codeValueId: '15653', code: '15653', scheme: 'eat:eligibility-area', label: null },
        auctionCount: 3
      }
    ],
    summary: {
      auctionCount: 3,
      participants: { median: 41, sampleCount: 3 },
      baseAmount: { median: { amount: '7262100.00', currency: 'KRW' }, sampleCount: 3 }
    },
    meta: {
      asOf: '2026-12-07T03:00:00Z',
      window: { fromMonth: '2026-01', throughMonth: '2026-12' },
      roundSummaryBuild: null,
      eligibilityRoundBuild: null
    }
  } as unknown as Extract<OrganizationProfileRead, { kind: 'profile' }>['response']
};

const BIDDERS: OrganizationBiddersRead = {
  kind: 'bidders',
  response: {
    bidders: [
      { supplierPartyId: '900', name: '가야축산', bidCount: 3, wonCount: 1 },
      { supplierPartyId: '4200', name: '원천 라벨', bidCount: 2, wonCount: 0 }
    ],
    meta: {
      asOf: '2026-12-07T03:00:00Z',
      window: { fromMonth: '2026-01', throughMonth: '2026-12' },
      lineage: null,
      auctionCount: 3,
      bidderCount: 2
    }
  } as unknown as Extract<OrganizationBiddersRead, { kind: 'bidders' }>['response']
};

const NO_OPEN = {
  kind: 'page',
  response: { auctions: [], nextCursor: null, meta: {} }
} as unknown as OpenAuctionListRead;

const row = (auctionId: string, businessId: string, input: Parameters<typeof ledgerRow>[0]) =>
  ledgerRow({ auctionId, businessId, ...input });

/** 공고 셋: 90% 둘(첫 사업장은 하나를 땀·하나는 하한미달), 88% 하나(둘째 사업장만 넣음). */
function rows() {
  return [
    row('1', '3', {
      openedAt: '2026-11-04T02:00:00Z',
      own: { value: ledgerValue('89.4000'), belowFloor: false, won: true }
    }),
    row('1', '4', { openedAt: '2026-11-04T02:00:00Z', own: null }),
    row('2', '3', {
      openedAt: '2026-10-04T02:00:00Z',
      own: { value: ledgerValue('89.0000'), belowFloor: true, won: false }
    }),
    row('2', '4', { openedAt: '2026-10-04T02:00:00Z', own: null }),
    {
      ...row('3', '3', { openedAt: '2026-03-04T02:00:00Z', own: null }),
      floorRate: { value: '88.000', unit: 'percentage-points' as const }
    },
    {
      ...row('3', '4', { openedAt: '2026-03-04T02:00:00Z' }),
      floorRate: { value: '88.000', unit: 'percentage-points' as const }
    }
  ];
}

function dependencies(overrides: Partial<Dependencies> = {}): Dependencies {
  return {
    organizationId: '41',
    now: '2026-12-07T03:00:00Z',
    readBusinesses: async () =>
      listed(business('3', '4200', '여우비축산'), business('4', '4201', '솔향유통')),
    readLedger: async () => ledger(rows()),
    readProfile: async () => PROFILE,
    readBidders: async () => BIDDERS,
    readOpenAuctions: async () => NO_OPEN,
    readBidValues: async () => ({ state: 'not-open' }),
    ...overrides
  };
}

function ready(view: SchoolView) {
  if (view.kind !== 'ready') throw new Error(`학교 판이어야 하는데 ${view.kind}이다.`);
  return view;
}

describe('학교 상세 조립', () => {
  test('숫자 기관 ID가 아니면 조회 없이 없는 학교이고, 머리나 장부가 없다고 하면 없는 학교다', async () => {
    let asked = 0;
    const counted = dependencies({
      readLedger: async () => {
        asked += 1;
        return ledger(rows());
      }
    });
    expect(await loadOrganization({ ...counted, organizationId: '진영대창초' })).toEqual({
      kind: 'not-found'
    });
    expect(await loadOrganization({ ...counted, organizationId: '041' })).toEqual({
      kind: 'not-found'
    });
    expect(asked).toBe(0);
    expect(
      await loadOrganization(dependencies({ readProfile: async () => ({ kind: 'not-found' }) }))
    ).toEqual({ kind: 'not-found' });
  });

  test('사업장이 없으면 사업장 없음, 장부가 이어졌다고 본 사업장이 없으면 연결 없음, 장부를 못 읽으면 실패다', async () => {
    expect(await loadOrganization(dependencies({ readBusinesses: async () => listed() }))).toEqual({
      kind: 'no-business'
    });
    expect(
      await loadOrganization(dependencies({ readLedger: async () => ledger(rows(), []) }))
    ).toEqual({ kind: 'unlinked' });
    expect(
      await loadOrganization(
        dependencies({
          readLedger: async () => {
            throw new Error('끊김');
          }
        })
      )
    ).toEqual({ kind: 'failed' });
  });

  test('머리는 학교 이름과 대표 참가제한지역, 학교 이름으로 찾는 지도 주소를 두고 지역 라벨이 없으면 원천 코드를 보인다', async () => {
    const view = ready(await loadOrganization(dependencies()));
    expect(view.heading).toEqual({
      name: '칠산초등학교',
      areaText: '지역 코드 15653',
      mapHref: `https://map.naver.com/p/search/${encodeURIComponent('칠산초등학교')}`
    });
  });

  test('머리 사실 넷은 지난 공고 조건으로 거른 공고에서 하한율·공고·보통 참여·기초금액 가운데를 센다', async () => {
    const view = ready(await loadOrganization(dependencies()));
    const conditions = { period: '12m', rate: '90.000' } as const;
    const pairs = headingFacts(view.past, conditions, filterPast(view.past, conditions));
    expect(pairs.flat().map((fact) => fact.term)).toEqual([
      '하한율',
      '공고',
      '보통 참여',
      '기초금액 가운데'
    ]);
    expect(pairs[0]?.[0].detail).toBe('90%');
    expect(pairs[0]?.[1].detail).toBe('2건');
  });

  test('칸 하나를 못 읽으면 그 칸만 실패이고 학교 판은 선다', async () => {
    const view = ready(
      await loadOrganization(
        dependencies({
          readProfile: async () => {
            throw new Error('끊김');
          },
          readBidders: async () => {
            throw new Error('끊김');
          },
          readOpenAuctions: async () => {
            throw new Error('끊김');
          }
        })
      )
    );
    expect(view.heading.name).toBe('칠산초등학교');
    expect(view.bidders).toEqual({ kind: 'failed' });
    expect(view.open).toEqual({ kind: 'failed' });
    expect(view.areas).toEqual({ kind: 'failed' });
  });

  test('자주 넣는 업체는 내 사업장 줄을 빼지 않고 계정이 부르는 사업장 이름과 표지를 단다', async () => {
    const view = ready(await loadOrganization(dependencies()));
    expect(view.bidders).toEqual({
      kind: 'bidders',
      auctionCount: 3,
      lines: [
        { key: '900', name: '가야축산', mine: false, bidCount: 3, wonCount: 1 },
        { key: '4200', name: '여우비축산', mine: true, bidCount: 2, wonCount: 0 }
      ]
    });
  });

  test('하한율은 공고가 많은 순이고, 조건을 걸면 그림·표·내 성적이 같은 공고를 센다', () => {
    return loadOrganization(dependencies()).then((loaded) => {
      const view = ready(loaded);
      expect(view.past.rates.map((rate) => rate.text)).toEqual(['90%', '88%']);
      const ninety = filterPast(view.past, { period: '12m', rate: '90.000' });
      expect(ninety.map((row) => row.auctionId)).toEqual(['1', '2']);
      expect(awardedRows(ninety)).toHaveLength(2);
      // 두 공고 모두 하한 89.1·낙찰 89.4라 가운데는 +0.3%p다.
      expect(medianGap(ninety)).toBe('0.30000');
      expect(presentRecord(ninety, '3')).toEqual({
        entered: 2,
        won: 1,
        above: 0,
        valued: 2,
        eatbidWon: 2
      });
      expect(filterPast(view.past, { period: '6m', rate: '88.000' })).toEqual([]);
    });
  });

  test('장부를 include=winner-party로 읽어 낙찰 업체 id를 지난 공고 줄의 묶는 열쇠로 옮긴다', async () => {
    const asked: string[] = [];
    const winnerRows = rows().map((line) =>
      line.auctionId === '2'
        ? { ...line, winner: { name: '가야축산', supplierPartyId: '900' } }
        : line
    );
    const view = ready(
      await loadOrganization(
        dependencies({
          readLedger: async (input) => {
            asked.push(input.include);
            return ledger(winnerRows);
          }
        })
      )
    );
    expect(asked).toEqual(['winner-party']);
    expect(view.past.rows.find((line) => line.auctionId === '2')).toMatchObject({
      winnerName: '가야축산',
      winnerKey: '900'
    });
    expect(view.past.rows.find((line) => line.auctionId === '3')?.winnerKey).toBeNull();
  });

  test('내 사업장이 딴 공고는 낙찰 업체 칸에 사업장 이름과 내 사업장 표지를 둔다', async () => {
    const view = ready(await loadOrganization(dependencies()));
    expect(view.past.rows[0]).toMatchObject({ winnerName: '여우비축산', winnerMine: true });
    expect(view.past.rows[1]?.own['3']).toEqual({
      valueText: '89.000%',
      gapPp: '-0.1000',
      shownGapPp: '-0.100',
      mark: 'under-floor',
      below: true
    });
  });

  test('유찰 공고는 표 줄에 남고 그림 줄(낙찰)에서는 빠지며, 지난 1년 공고가 없으면 줄이 비어 화면이 빈 덩이 하나를 그린다', async () => {
    const failed = rows().map((line) =>
      line.auctionId === '2' ? { ...line, outcome: { state: 'failed' as const } } : line
    );
    const view = ready(
      await loadOrganization(dependencies({ readLedger: async () => ledger(failed) }))
    );
    const ninety = filterPast(view.past, { period: '12m', rate: '90.000' });
    expect(ninety.map((row) => row.outcome)).toEqual(['awarded', 'failed']);
    expect(awardedRows(ninety).map((row) => row.auctionId)).toEqual(['1']);
    const none = ready(
      await loadOrganization(dependencies({ readLedger: async () => ledger([]) }))
    );
    expect(none.past.rows).toEqual([]);
    expect(none.past.rates).toEqual([]);
    expect(none.heading.name).toBe('칠산초등학교');
  });
});
