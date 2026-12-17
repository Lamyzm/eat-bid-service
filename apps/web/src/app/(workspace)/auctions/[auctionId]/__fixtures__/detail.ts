// 공고 상세 시험이 함께 쓰는 공고·명단·개찰 전 값 표본이다. 숫자와 업체 이름은 합성 값이며 실측이 아니다.
import {
  auctionItemCellsV1ResponseSchema,
  auctionRosterV1ResponseSchema,
  auctionV1ResponseSchema,
  type AuctionItemCellsV1Response,
  type AuctionRosterV1Response,
  type AuctionV1Response
} from '@eatbid/contracts/api/v1/auctions';

import type { BusinessBidValueRead } from '@/api/account/server';

/**
 * 기초금액 1,000,000원·예정가격 1,000,000원(투찰률과 기초금액 대비 %가 같아지는 공고)·하한율 89.1·12월 4일 11시 개찰이다. 장부
 * 표본(`ledgerRow`)과 기관·공고 id가 같아 두 표본을 함께 쓰면 같은 공고다.
 */
export function detailAuction(
  input: {
    readonly auctionId?: string;
    readonly openedAt?: string | null;
    readonly plannedAmount?: string | null;
    readonly awardLabel?: string | null;
    readonly floorRate?: string | null;
  } = {}
): AuctionV1Response {
  const openedAt = input.openedAt === undefined ? '2026-12-04T02:00:00Z' : input.openedAt;
  return auctionV1ResponseSchema.parse({
    identity: {
      auctionId: input.auctionId ?? '1',
      revisionId: '11',
      externalBidId: 'fixture-opaque-id',
      displayBidNumber: 'E261204-000001-0',
      title: '12월 축산물 구매',
      status: '진행중'
    },
    organization: { organizationId: '41', name: '칠산초등학교', type: 'school' },
    schedule: {
      announcedAt: '2026-11-28T00:00:00Z',
      deadlineAt: openedAt === null ? null : '2026-12-04T01:00:00Z',
      openedAt
    },
    pricing: {
      baseAmount: { amount: '1000000.00', currency: 'KRW' },
      plannedAmount:
        input.plannedAmount === null
          ? null
          : { amount: input.plannedAmount ?? '1000000.00', currency: 'KRW' }
    },
    provenance: {
      sourceSystem: 'eat',
      observationId: '12',
      normalizedRecordId: '13',
      contentSha256: 'a'.repeat(64)
    },
    terms: {
      floorRate:
        input.floorRate === null
          ? null
          : { value: input.floorRate ?? '89.100', unit: 'percentage-points' },
      awardMethod:
        input.awardLabel === null
          ? null
          : {
              codeValueId: '31',
              code: '003',
              scheme: 'eat:award-method',
              label: input.awardLabel ?? '예정가격의 []%이상 최저가'
            }
    },
    location: null,
    classification: { itemLabel: '축산' },
    participation: null,
    latestObservation: { state: 'reflected' }
  });
}

// 원천 BID_CALC_AMT 자리표시자다. 화면은 이 값을 읽지 않는다.
const PLACEHOLDER = { amount: '10000000043768.00', currency: 'KRW' } as const;

export interface RosterInput {
  readonly rate: string;
  readonly supplierPartyId?: string;
  readonly name?: string | null;
  readonly rank?: number | null;
}

/** 명단 줄을 받은 순서대로 개찰 순위 1위부터 매긴다. `award`는 낙찰 줄의 순번(0부터)이다. */
export function detailRoster(
  rows: readonly RosterInput[],
  input: { readonly award?: number | null; readonly auctionId?: string } = {}
): AuctionRosterV1Response {
  const parsed = rows.map((row, index) => ({
    submissionId: `${500 + index}`,
    rosterOrdinal: index,
    supplier: {
      supplierPartyId: row.supplierPartyId ?? `${9000 + index}`,
      sourceSupplierAccountId: `${8000 + index}`,
      name: row.name === undefined ? `합성 업체 ${index + 1}` : row.name
    },
    sourceCalculatedAmount: PLACEHOLDER,
    submittedAmount: null,
    bidRate: { value: row.rate, unit: 'percentage-points' },
    rank: row.rank === undefined ? index + 1 : row.rank,
    submittedAt: null,
    sourceStatus: { codeValueId: '3', code: '005', scheme: 'eat:bid-status', label: '낙찰실패' },
    withdrawal: null
  }));
  const award = input.award === undefined ? null : input.award;
  return auctionRosterV1ResponseSchema.parse({
    auctionId: input.auctionId ?? '1',
    revisionId: '11',
    state: 'observed',
    rows: parsed,
    award:
      award === null
        ? null
        : {
            rosterOrdinal: award,
            sourceCalculatedAmount: PLACEHOLDER,
            bidRate: parsed[award]!.bidRate,
            secondRate: null
          },
    meta: {
      rowCount: parsed.length,
      sourceRosterSize: parsed.length,
      observedAt: '2026-12-04T02:30:00Z',
      provenance: {
        sourceSystem: 'eat',
        observationId: '4',
        normalizedRecordId: '5',
        contentSha256: 'b'.repeat(64)
      }
    }
  });
}

export function notObservedRoster(auctionId = '1'): AuctionRosterV1Response {
  return auctionRosterV1ResponseSchema.parse({
    auctionId,
    revisionId: '11',
    state: 'not-observed',
    rows: [],
    award: null,
    meta: {
      rowCount: 0,
      sourceRosterSize: null,
      observedAt: '2026-12-04T02:30:00Z',
      provenance: {
        sourceSystem: 'eat',
        observationId: '4',
        normalizedRecordId: '5',
        contentSha256: 'b'.repeat(64)
      }
    }
  });
}

/** 확장과 같은 개찰 전 값 응답이다. */
export function learnedValue(rate: string, amount: string): BusinessBidValueRead {
  return {
    kind: 'answered',
    response: {
      state: 'evaluated',
      auction: {
        auctionId: '1',
        displayBidNo: 'E261204-000001-0',
        organizationLabel: '칠산초등학교',
        floorRate: { value: '89.100', unit: 'percentage-points' },
        closesAt: '2026-12-04T01:00:00Z'
      },
      value: {
        state: 'learned',
        version: '0123456789ab',
        position: {
          amount: { amount, currency: 'KRW' },
          baseRelativeRate: { value: rate, unit: 'percentage-points' }
        }
      }
    }
  } as BusinessBidValueRead;
}

const cellRate = (value: string) => ({ value, unit: 'percentage-points' as const });
const cellStatistics = (amount: string, bidders: number | null) => ({
  medianBaseAmount: { amount, currency: 'KRW' as const },
  medianBidderCount: bidders
});
const 김해 = {
  codeValueId: '15653',
  code: '15653',
  scheme: 'eat:eligibility-area',
  label: '경남/김해시'
};
const 양산 = {
  codeValueId: '15670',
  code: '15670',
  scheme: 'eat:eligibility-area',
  label: '경남/양산시'
};

/** 김해 참가제한지역·육류 공고의 칸 요약이다. 육류 칸은 가운데 값이 있고, 육류와 가금류 칸은 공고가 적어 가운데 값이 없다. */
export function itemCells(
  input: {
    readonly ownStatistics?: boolean;
    readonly areaId?: string;
    readonly schoolRounds?: number | null;
    readonly schoolPriorRounds?: number;
  } = {}
): AuctionItemCellsV1Response {
  const area = input.areaId === '15670' ? 양산 : 김해;
  const schoolRounds = input.schoolRounds === undefined ? 14 : input.schoolRounds;
  return auctionItemCellsV1ResponseSchema.parse({
    organization:
      schoolRounds === null
        ? null
        : {
            period: { from: '2025-12-01', to: '2026-11-30' },
            counts: {
              roundCount: schoolRounds,
              statistics: schoolRounds < 5 ? null : cellStatistics('2659000.00', 4)
            },
            priorRoundCount: input.schoolPriorRounds ?? schoolRounds
          },
    result: {
      kind: 'cells',
      area,
      areas: [김해, 양산],
      floorRate: cellRate('90.000'),
      period: { from: '2026-09-01', to: '2026-11-30' },
      auctionItems: { kind: 'items', items: ['육류'] },
      cells: [
        {
          items: { kind: 'items', items: ['육류'] },
          matchesAuction: true,
          roundCount: input.ownStatistics === false ? 4 : 112,
          statistics: input.ownStatistics === false ? null : cellStatistics('10074500.00', 68)
        },
        {
          items: { kind: 'no-item-restriction' },
          matchesAuction: false,
          roundCount: 81,
          statistics: cellStatistics('8641900.00', 69)
        },
        {
          items: { kind: 'items', items: ['육류', '가금류'] },
          matchesAuction: false,
          roundCount: 3,
          statistics: null
        }
      ],
      areaTotal: { roundCount: 198, statistics: cellStatistics('9808480.00', 68) },
      unknownItemRoundCount: 2
    },
    meta: {
      build: {
        buildId: '629',
        sourceReleaseId: null,
        calcVersion: 'r13',
        computedAt: '2026-12-09T11:40:05Z',
        coverage: 'complete',
        regionScheme: null
      }
    }
  });
}
