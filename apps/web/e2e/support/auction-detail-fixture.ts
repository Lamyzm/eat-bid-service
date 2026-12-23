/**
 * @module 책임: 공고 상세(D2 #932)가 읽는 공고·명단·기관 장부·내 결과·값 칸·열린 공고 줄·지역 낙찰 점을 재현하는 브라우저 검증 전용
 * fixture 응답기다. 제품 코드는 import하지 않는다.
 *
 * - 9001: 어제 개찰한 공고(사업장 둘 세션). 결과 화면 장부 표본의 같은 공고라 낙찰 값·내 값이 장부 줄과 맞는다.
 * - 9105: 내일 개찰할 공고(개찰 전). 같은 날 같은 학교 공고 9106이 열린 공고 줄에 함께 있다.
 * - 9201: 오늘 개찰한 긴 실명 10곳 공고(하한 90%, 낙찰 값 90.048%). 내 값이 몰려 있어 이름표 배치를 시험한다.
 * - 9202: 개찰했지만 명단 대기인 공고. `ROSTER_ARRIVE_PATH`를 부르면 명단이 들어온 상태로 바뀐다.
 * - 9203: 어제 개찰해 유찰된 공고. 명단이 없다.
 * 그 밖의 공고 id는 내 결과 `not-opened`·값 칸 `not-open`으로 답한다 — 공통 셸 시험의 공고가 개찰 전 화면으로 선다.
 * 예정가격을 기초금액과 같게 두어 명단 투찰률이 그대로 기초금액 대비 %가 된다. 숫자와 업체 이름은 합성이다.
 */
import { valueModelsFor } from './value-models-fixture';
import {
  auctionRosterV1ResponseSchema,
  auctionV1Operations,
  auctionV1ResponseSchema,
  openAuctionListV1ResponseSchema
} from '@eatbid/contracts/api/v1/auctions';
import {
  areaAwardPointsV1Operations,
  awardPointsV1ResponseSchema
} from '@eatbid/contracts/api/v1/analysis';
import {
  auctionLedgerV1Operations,
  auctionLedgerV1ResponseSchema,
  myAuctionBidValuesV1ResponseSchema,
  myAuctionOutcomeV1ResponseSchema,
  myAuctionV1Operations
} from '@eatbid/contracts/api/v1/me';

import { WORK_BUSINESSES } from '../../src/app/(workspace)/work/__fixtures__/work-board';
import { ledgerResponse } from '../../src/entities/auction-ledger/__fixtures__/ledger';
import { ledgerRowsFor } from './auction-ledger-fixture';
import { openAuctionsResponse } from './open-auctions-fixture';
import { schoolHistoryRows } from './school-history-fixture';
import { OWNER_SESSION_COOKIE_PREFIX, SESSION_COOKIE_NAME } from './session-fixture';

export const SETTLED_AUCTION_ID = '9001';
export const UPCOMING_AUCTION_ID = '9105';
export const SAME_DAY_AUCTION_ID = '9106';
export const CROWDED_AUCTION_ID = '9201';
export const WAITING_AUCTION_ID = '9202';
export const FAILED_AUCTION_ID = '9203';
/** 명단 대기 공고(9202)의 명단을 들인다. 계약 경로가 아니라 시험이 부르는 제어 경로다. */
export const ROSTER_ARRIVE_PATH = '/__auction-roster-arrive';
export const AUCTION_FIXTURE_RESET_PATH = '/__auction-reset';
const UPCOMING_BID_NO = 'E261209-000105-0';
const AREA_ID = '4903';
const ORGANIZATION_ID = '41';
const DAY_MILLISECONDS = 86_400_000;
const KST_OFFSET_MILLISECONDS = 9 * 3_600_000;

let waitingArrived = false;

const ORGANIZATION_LEDGER_PATTERN = new RegExp(
  `^${auctionLedgerV1Operations.getOrganizationAuctionLedger.openApiPath.replace('{organizationId}', '([^/]+)')}$`
);
const OUTCOME_PATTERN = new RegExp(
  `^${myAuctionV1Operations.getMyAuctionOutcome.openApiPath.replace('{auctionId}', '([^/]+)')}$`
);
const BID_VALUES_PATTERN = new RegExp(
  `^${myAuctionV1Operations.getMyAuctionBidValues.openApiPath.replace('{auctionId}', '([^/]+)')}$`
);
const AWARD_POINTS_PATH = areaAwardPointsV1Operations.listAreaAwardPoints.buildPath({
  path: { eligibilityAreaId: AREA_ID }
});
const PLACEHOLDER = { amount: '10000000043768.00', currency: 'KRW' } as const;
const PROVENANCE = {
  sourceSystem: 'eat',
  observationId: '4',
  normalizedRecordId: '5',
  contentSha256: 'b'.repeat(64)
} as const;
const META = {
  calculationVersion: 'ledger-v1',
  roundSummaryBuildId: '77',
  learnedValueBuild: null
} as const;

/** 오늘(KST)에서 `days`일 뒤(음수면 앞) `hourKst`시 KST의 UTC 시각이다. 장부 표본과 같은 시각 규칙이다. */
function kstAt(days: number, hourKst = 11): string {
  const day = new Date(Date.now() + KST_OFFSET_MILLISECONDS + days * DAY_MILLISECONDS)
    .toISOString()
    .slice(0, 10);
  return `${day}T${String(hourKst - 9).padStart(2, '0')}:00:00Z`;
}

/** 지금에서 `minutes`분 앞(음수면 뒤)의 초 단위 시각이다. 계약은 소수 끝 0을 받지 않아 초로 내린다. */
function minutesAgo(minutes: number): string {
  return new Date(Math.floor((Date.now() - minutes * 60_000) / 1_000) * 1_000)
    .toISOString()
    .replace(/\.\d{3}Z$/, 'Z');
}

function rate(value: string) {
  return { value, unit: 'percentage-points' } as const;
}

/** 기초금액 대비 %와 %p 차이는 계약이 소수 넷째 자리까지 받는다. */
function fine(text: string): string {
  return Number(text).toFixed(4);
}

function value(rateText: string) {
  return {
    rate: rate(fine(rateText)),
    amount: { amount: '48190000.00', currency: 'KRW' }
  } as const;
}

function auction(input: {
  readonly auctionId: string;
  readonly openedAt: string;
  readonly deadlineAt: string;
  readonly bidNo: string | null;
  readonly floor: string;
  readonly base: string;
  readonly title: string;
  /** 품목이다. null이면 원천에 품목이 없는 공고다. */
  readonly item?: string | null;
}) {
  return auctionV1ResponseSchema.parse({
    identity: {
      auctionId: input.auctionId,
      revisionId: `${input.auctionId}1`,
      externalBidId: `fixture-${input.auctionId}`,
      displayBidNumber: input.bidNo,
      title: input.title,
      status: '진행중'
    },
    organization: { organizationId: ORGANIZATION_ID, name: '칠산초등학교', type: 'school' },
    schedule: {
      announcedAt: '2026-11-20T00:00:00Z',
      deadlineAt: input.deadlineAt,
      openedAt: input.openedAt
    },
    pricing: {
      baseAmount: { amount: input.base, currency: 'KRW' },
      plannedAmount: { amount: input.base, currency: 'KRW' }
    },
    provenance: {
      sourceSystem: 'eat',
      observationId: '12',
      normalizedRecordId: '13',
      contentSha256: 'a'.repeat(64)
    },
    terms: {
      floorRate: rate(input.floor),
      awardMethod: {
        codeValueId: '31',
        code: '003',
        scheme: 'eat:award-method',
        label: '예정가격의 []%이상 최저가'
      }
    },
    location: null,
    classification: input.item === null ? null : { itemLabel: input.item ?? '축산' },
    participation: null,
    latestObservation: { state: 'reflected' }
  });
}

function auctionFor(auctionId: string) {
  switch (auctionId) {
    case SETTLED_AUCTION_ID:
      return auction({
        auctionId,
        openedAt: kstAt(-1),
        deadlineAt: kstAt(-1, 10),
        bidNo: null,
        floor: '89.100',
        base: '1000000.00',
        title: '12월 축산물 구매'
      });
    case UPCOMING_AUCTION_ID:
      return auction({
        auctionId,
        openedAt: kstAt(1),
        deadlineAt: kstAt(1, 10),
        bidNo: UPCOMING_BID_NO,
        floor: '89.100',
        base: '15858160.00',
        title: '12월 축산물 구매'
      });
    case CROWDED_AUCTION_ID:
      return auction({
        auctionId,
        openedAt: minutesAgo(60),
        deadlineAt: minutesAgo(120),
        bidNo: 'E261215-000201-0',
        floor: '90.000',
        base: '48190000.00',
        title: '1월 육류 납품'
      });
    case WAITING_AUCTION_ID:
      return auction({
        auctionId,
        openedAt: minutesAgo(5),
        deadlineAt: minutesAgo(65),
        bidNo: 'E261215-000202-0',
        floor: '90.000',
        base: '48190000.00',
        title: '1월 가금류 납품'
      });
    case FAILED_AUCTION_ID:
      return auction({
        auctionId,
        openedAt: kstAt(-1, 16),
        deadlineAt: kstAt(-1, 15),
        bidNo: null,
        floor: '90.000',
        base: '2072340.00',
        title: '1월 김치류 구매'
      });
    case SAME_DAY_TITLE_ONLY_ID:
      // eaT 원천에 품목이 빠지고 공고명만 있는 공고다. 같은 날 공고 줄은 품목 자리에 공고명을 쓴다(#1136).
      return auction({
        auctionId,
        openedAt: kstAt(-1),
        deadlineAt: kstAt(-1, 10),
        bidNo: null,
        floor: '90.000',
        base: '2072340.00',
        title: '1월 소액수의 가금류 납품',
        item: null
      });
    default:
      return null;
  }
}

/** 등록 사업장 id다. my-businesses fixture와 같은 규칙이다(사업장 10곳 세션은 넣을 공고의 긴 실명 10곳). */
function sessionBusinessIds(request: Request): readonly string[] {
  const owner = new RegExp(`${SESSION_COOKIE_NAME}=${OWNER_SESSION_COOKIE_PREFIX}(\\d+)`).exec(
    request.headers.get('cookie') ?? ''
  );
  if (owner === null) return ['7', '8'];
  if (owner[1] === '10') return WORK_BUSINESSES.map((business) => business.businessId);
  return Array.from({ length: Number(owner[1]) }, (_unused, index) => String(20 + index));
}

interface RosterLine {
  readonly rate: string;
  readonly supplierPartyId: string;
  readonly name: string;
}

/** 9001 명단, 개찰 순위순 다섯 곳이다. 둘째(여우비축산)가 장부의 낙찰 값 89.350으로 땄고, 넷째가 솔향유통이다. */
const SETTLED_ROSTER: readonly RosterLine[] = [
  { rate: '88.900', supplierPartyId: '9101', name: '한빛정육' },
  { rate: '89.350', supplierPartyId: '4200', name: '여우비축산' },
  { rate: '89.420', supplierPartyId: '9102', name: '대성미트' },
  { rate: '89.450', supplierPartyId: '4201', name: '솔향유통' },
  { rate: '89.600', supplierPartyId: '9103', name: '해들식품' }
];

/**
 * 9201·9202 내 값이다(긴 실명 10곳, 등록 순). 여덟은 90.05~90.15에 몰아 넣어 이름표가 겹치게 하고, 하나는 하한 아래, 하나는 넣지 않았다.
 * null은 넣지 않은 사업장이다.
 */
const CROWDED_MINE: readonly (string | null)[] = [
  '90.052',
  '90.061',
  '90.075',
  '90.083',
  '90.097',
  '90.112',
  '90.128',
  '90.146',
  '89.950',
  null
];

/** 다른 업체 여섯이다. 첫째가 낙찰 값 90.048로 땄다. */
const CROWDED_OTHERS: readonly RosterLine[] = [
  { rate: '90.048', supplierPartyId: '9201', name: '대성미트' },
  { rate: '89.870', supplierPartyId: '9202', name: '한빛정육' },
  { rate: '90.210', supplierPartyId: '9203', name: '해들식품' },
  { rate: '90.330', supplierPartyId: '9204', name: '남해수산' },
  { rate: '90.460', supplierPartyId: '9205', name: '대동축산' },
  { rate: '91.200', supplierPartyId: '9206', name: '경남푸드' }
];

function crowdedLines(): readonly RosterLine[] {
  const mine = WORK_BUSINESSES.flatMap((business, index) => {
    const bid = CROWDED_MINE[index];
    if (bid === null || bid === undefined || business.supplier.kind !== 'linked') return [];
    return [
      {
        rate: bid,
        supplierPartyId: business.supplier.supplierPartyId,
        name: business.supplierLabel ?? '사업장'
      }
    ];
  });
  return [...mine, ...CROWDED_OTHERS].toSorted(
    (left, right) => Number(left.rate) - Number(right.rate)
  );
}

function roster(auctionId: string, lines: readonly RosterLine[], winnerRate: string) {
  const rows = lines.map((line, index) => ({
    submissionId: `${auctionId}${String(index).padStart(2, '0')}`,
    rosterOrdinal: index,
    supplier: {
      supplierPartyId: line.supplierPartyId,
      sourceSupplierAccountId: `${8100 + index}`,
      name: line.name
    },
    sourceCalculatedAmount: PLACEHOLDER,
    submittedAmount: null,
    bidRate: rate(line.rate),
    rank: index + 1,
    submittedAt: null,
    sourceStatus: { codeValueId: '3', code: '005', scheme: 'eat:bid-status', label: '낙찰실패' },
    withdrawal: null
  }));
  const winner = rows.findIndex((row) => row.bidRate.value === winnerRate);
  return auctionRosterV1ResponseSchema.parse({
    auctionId,
    revisionId: `${auctionId}1`,
    state: 'observed',
    rows,
    award: {
      rosterOrdinal: winner,
      sourceCalculatedAmount: PLACEHOLDER,
      bidRate: rows[winner]!.bidRate,
      secondRate: rows[winner + 1]?.bidRate ?? null
    },
    meta: {
      rowCount: rows.length,
      sourceRosterSize: rows.length,
      observedAt: minutesAgo(30),
      provenance: PROVENANCE
    }
  });
}

function rosterFor(auctionId: string) {
  if (auctionId === SETTLED_AUCTION_ID) return roster(auctionId, SETTLED_ROSTER, '89.350');
  if (auctionId === CROWDED_AUCTION_ID) return roster(auctionId, crowdedLines(), '90.048');
  if (auctionId === WAITING_AUCTION_ID && waitingArrived)
    return roster(auctionId, crowdedLines(), '90.048');
  return null;
}

function settledOutcome(businessIds: readonly string[]) {
  const bids: Record<string, string> = { '20': '89.350', '21': '89.450' };
  return {
    state: 'opened',
    asOf: minutesAgo(0),
    openedAt: kstAt(-1),
    outcome: { state: 'awarded', winning: value('89.350') },
    floor: value('89.100'),
    bidderCount: SETTLED_ROSTER.length,
    rows: businessIds.map((businessId) => {
      const bid = bids[businessId];
      return {
        businessId,
        result: bid === undefined ? 'not-bid' : businessId === '20' ? 'won' : 'above-floor',
        bid: bid === undefined ? null : value(bid),
        rank:
          bid === undefined
            ? null
            : { rank: businessId === '20' ? 2 : 4, of: SETTLED_ROSTER.length },
        gapPp: businessId === '21' ? rate('0.1000') : null,
        shownValue: { state: 'value', value: value('89.300'), modelVersion: '0123456789ab' },
        sameAsShown: false
      };
    }),
    meta: META
  };
}

function crowdedOutcome(businessIds: readonly string[], openedAt: string) {
  const lines = crowdedLines();
  return {
    state: 'opened',
    asOf: minutesAgo(0),
    openedAt,
    outcome: { state: 'awarded', winning: value('90.048') },
    floor: value('90.000'),
    bidderCount: lines.length,
    rows: businessIds.map((businessId) => {
      const index = WORK_BUSINESSES.findIndex((business) => business.businessId === businessId);
      const bid = CROWDED_MINE[index] ?? null;
      if (index < 0 || bid === null)
        return {
          businessId,
          result: 'not-bid',
          bid: null,
          rank: null,
          gapPp: null,
          shownValue: { state: 'none', reason: 'not-computed' },
          sameAsShown: null
        };
      const below = Number(bid) < 90;
      const gap = (Number(bid) - 90.048).toFixed(4);
      return {
        businessId,
        result: below ? 'below-floor' : 'above-floor',
        bid: value(bid),
        rank: { rank: lines.findIndex((line) => line.rate === bid) + 1, of: lines.length },
        gapPp: below ? null : rate(gap),
        // 셋째·여섯째는 eatbid 값과 다르게 넣어 그 값 표지가 따로 선다.
        shownValue: {
          state: 'value',
          value: value(index === 2 || index === 5 ? '90.068' : bid),
          modelVersion: '0123456789ab'
        },
        sameAsShown: !(index === 2 || index === 5)
      };
    }),
    meta: META
  };
}

function outcomeFor(auctionId: string, businessIds: readonly string[]) {
  switch (auctionId) {
    case SETTLED_AUCTION_ID:
      return settledOutcome(businessIds);
    case CROWDED_AUCTION_ID:
      return crowdedOutcome(businessIds, minutesAgo(60));
    case FAILED_AUCTION_ID:
      return {
        state: 'opened',
        asOf: minutesAgo(0),
        openedAt: kstAt(-1, 16),
        outcome: { state: 'failed' },
        floor: null,
        bidderCount: 0,
        rows: businessIds.map((businessId) => ({
          businessId,
          result: 'not-bid',
          bid: null,
          rank: null,
          gapPp: null,
          shownValue: { state: 'none', reason: 'not-computed' },
          sameAsShown: null
        })),
        meta: META
      };
    case WAITING_AUCTION_ID:
      if (waitingArrived) return crowdedOutcome(businessIds, minutesAgo(5));
      return {
        state: 'roster-pending',
        asOf: minutesAgo(0),
        openedAt: minutesAgo(5),
        rosterExpectedAt: minutesAgo(-15),
        businessIds: [...businessIds]
      };
    default:
      return { state: 'not-opened', asOf: minutesAgo(0) };
  }
}

const position = (rateText: string) => ({
  amount: { amount: '892170.00', currency: 'KRW' as const },
  baseRelativeRate: rate(rateText)
});

/** 9105 값 칸이다. 첫 사업장은 학습 값, 둘째는 값을 받지 않고, 지역 미정인 사업장은 값이 나오지 않는다. */
function bidValuesFor(auctionId: string, businessIds: readonly string[]) {
  if (auctionId !== UPCOMING_AUCTION_ID) return { state: 'not-open' };
  return {
    state: 'open',
    computedAt: kstAt(-1, 21),
    asOf: minutesAgo(0),
    cells: businessIds.map((businessId, index) => ({
      registeredBusinessId: businessId,
      cell:
        businessId === '21'
          ? { state: 'no-pass' }
          : index >= 8
            ? { state: 'not-receiving', reason: 'area-unset' }
            : {
                state: 'value',
                method: index % 2 === 0 ? 'learned' : 'market-pick',
                position: position(`89.2${17 + index}0`),
                nationalReason: null
              }
    }))
  };
}

/** 같은 날 공고 가운데 품목 없이 공고명만 있는 공고다. */
const SAME_DAY_TITLE_ONLY_ID = '9002';

/** 어제 개찰한 같은 날 공고 둘(9002·9003)의 표본이다. 유찰 공고(9203)의 같은 날 이 학교 공고 줄이 된다. */
const YESTERDAY: Readonly<
  Record<
    string,
    {
      readonly floorRate: string;
      readonly base: string;
      readonly floor: string;
      readonly winning: string;
      readonly bidders: number;
      readonly winner: string;
    }
  >
> = {
  '9002': {
    floorRate: '90.000',
    base: '2072340.00',
    floor: '89.5120',
    winning: '89.6290',
    bidders: 11,
    winner: '미진식품'
  },
  '9003': {
    floorRate: '89.100',
    base: '5422000.00',
    floor: '89.3000',
    winning: '89.3820',
    bidders: 33,
    winner: '해담푸드'
  }
};

function amountOf(base: string, rateText: string) {
  return {
    rate: rate(rateText),
    amount: {
      amount: Math.floor((Number(base) * Number(rateText)) / 100).toFixed(2),
      currency: 'KRW' as const
    }
  };
}

function organizationLedger(request: Request) {
  const businessIds = sessionBusinessIds(request);
  // 9001은 결과 화면과 같은 공고라 그대로 두고(하한율 89.1), 어제 같은 날 공고 둘은 학교 장부처럼 값이 서로 다르게 둔다. 지난 1년 줄은
  // `school-history-fixture`가 공고마다 기초금액·하한율·낙찰 값·참여 수·낙찰 업체를 다르게 깐다. 개찰 뒤 공고 9201도 장부에 있어 그림이
  // `이 공고`를 짚는다.
  const rows = businessIds.flatMap((businessId, index) => [
    ...ledgerRowsFor(businessId, businessId === '21')
      .slice(0, 4)
      .map((row) => {
        if (row.auctionId === SETTLED_AUCTION_ID) return { ...row, floorRate: rate('89.100') };
        const spec = YESTERDAY[row.auctionId];
        if (spec === undefined) return row;
        return {
          ...row,
          baseAmount: { amount: spec.base, currency: 'KRW' as const },
          floorRate: rate(spec.floorRate),
          floor: amountOf(spec.base, spec.floor),
          bidderCount: spec.bidders,
          outcome: { state: 'awarded' as const, winning: amountOf(spec.base, spec.winning) },
          own: null,
          winner: { name: spec.winner }
        };
      }),
    {
      ...ledgerRowsFor(businessId, false)[0]!,
      auctionId: CROWDED_AUCTION_ID,
      openedAt: minutesAgo(60),
      openedMonth: kstAt(0).slice(0, 7),
      title: '1월 육류 납품',
      baseAmount: { amount: '48190000.00', currency: 'KRW' as const },
      floorRate: rate('90.000'),
      floor: amountOf('48190000.00', '90.0000'),
      bidderCount: crowdedLines().length,
      outcome: { state: 'awarded' as const, winning: amountOf('48190000.00', '90.0480') },
      own: null,
      winner: { name: '대성미트' }
    },
    ...schoolHistoryRows(businessId, index === 0)
  ]);
  const response = ledgerResponse(rows, businessIds[0]);
  return auctionLedgerV1ResponseSchema.parse({
    ...response,
    businesses: businessIds.map((businessId) => ({ businessId, linked: true }))
  });
}

/** 열린 공고 줄이다. 9105와 같은 날 같은 학교 공고 9106이 참가제한지역 양산시로 온다. */
async function openRows(request: Request): Promise<Response | undefined> {
  const url = new URL(request.url);
  if (url.pathname !== auctionV1Operations.listOpen.openApiPath) return undefined;
  if (url.searchParams.get('q') !== '칠산초등학교') return undefined;
  const observedAt = minutesAgo(30);
  const row = (auctionAttemptId: string, itemLabel: string, closesAt: string, base: string) => ({
    auctionAttemptId,
    termsRevisionId: `${auctionAttemptId}1`,
    observedAt,
    sourceLastChangedAt: null,
    region: {
      sido: {
        codeValueId: '41',
        code: '48',
        scheme: 'eat:auction-location-sido',
        label: '경상남도'
      },
      sigungu: {
        codeValueId: '44',
        code: '48330',
        scheme: 'eat:auction-location-sigungu',
        label: '양산시'
      }
    },
    eligibilityAreas: [
      { codeValueId: AREA_ID, code: '15655', scheme: 'eat:eligibility-area', label: '양산시' }
    ],
    orgSummary: null,
    title: '12월 식재료 구매',
    organization: { organizationId: ORGANIZATION_ID, label: '칠산초등학교', type: 'school' },
    itemLabel,
    displayBidNo: `E${auctionAttemptId}`,
    soloBidMethod: null,
    changeKind: null,
    floorRate: rate('89.100'),
    closesAt,
    baseAmount: { amount: base, currency: 'KRW' },
    bidCount: 4
  });
  const auctions = [
    row(UPCOMING_AUCTION_ID, '축산', kstAt(1, 10), '1000000.00'),
    row(SAME_DAY_AUCTION_ID, '가공식품', kstAt(1, 14), '650000.00')
  ];
  // 목록 봉투(meta)는 열린 공고 응답기가 소유하므로 그 응답의 meta를 빌려 줄만 바꾼다.
  const shell = new URL(url);
  shell.searchParams.set('q', '봉투만');
  const envelope = (await openAuctionsResponse(new Request(shell, request))?.json()) as {
    readonly meta: Record<string, unknown>;
  };
  return Response.json(
    openAuctionListV1ResponseSchema.parse({
      auctions,
      nextCursor: null,
      meta: { ...envelope.meta, sampleCount: auctions.length, q: '칠산초등학교' }
    })
  );
}

/** 양산시 지난 낙찰 점이다. 다섯은 이 학교(41), 나머지는 같은 지역 다른 학교다. */
function awardPoints(url: URL) {
  const points = Array.from({ length: 24 }, (_unused, index) => ({
    auctionId: String(9300 + index),
    organizationId: index % 5 === 0 ? ORGANIZATION_ID : String(60 + index),
    openedAt: kstAt(-(index * 14 + 3)),
    aboveFloorPp: rate((((index * 37) % 29) / 100 - 0.02).toFixed(4)),
    baseAmount: { amount: '1000000.00', currency: 'KRW' },
    floorRate: rate('89.100')
  }));
  const period = url.searchParams.get('period') === '6m' ? '6m' : '12m';
  return awardPointsV1ResponseSchema.parse({
    points,
    facets: {
      periods: [
        { period: '12m', count: 24 },
        { period: '6m', count: 13 }
      ],
      floorRate: { value: rate('89.100'), applied: true, ifToggled: 31 },
      baseAmount: null
    },
    meta: {
      lineage: {
        buildId: '88',
        sourceReleaseId: null,
        calcVersion: 'eligibility-round-v1',
        computedAt: kstAt(-1, 6),
        coverage: 'unknown',
        regionScheme: 'eat:eligibility-area'
      },
      period: { period, fromKst: kstAt(-365).slice(0, 10), throughKst: kstAt(0).slice(0, 10) },
      sampleCount: points.length
    }
  });
}

export async function auctionDetailResponse(request: Request): Promise<Response | undefined> {
  const url = new URL(request.url);
  const { pathname } = url;
  if (pathname === ROSTER_ARRIVE_PATH) {
    waitingArrived = true;
    return new Response(null, { status: 204 });
  }
  if (pathname === AUCTION_FIXTURE_RESET_PATH) {
    waitingArrived = false;
    return new Response(null, { status: 204 });
  }
  if (request.method !== 'GET') return undefined;
  for (const auctionId of [
    SETTLED_AUCTION_ID,
    UPCOMING_AUCTION_ID,
    CROWDED_AUCTION_ID,
    WAITING_AUCTION_ID,
    FAILED_AUCTION_ID
  ]) {
    if (pathname === auctionV1Operations.find.buildPath({ path: { auctionId } }))
      return Response.json(auctionFor(auctionId));
    if (pathname === auctionV1Operations.roster.buildPath({ path: { auctionId } })) {
      const body = rosterFor(auctionId);
      return body === null ? new Response(null, { status: 404 }) : Response.json(body);
    }
  }
  // 같은 날 공고 줄이 품목을 읽으려 공고 상세를 부른다. 명단·결과는 없어 상세만 준다. 9003은 상세가 없어 `품목 모름`으로 남는다.
  if (
    pathname === auctionV1Operations.find.buildPath({ path: { auctionId: SAME_DAY_TITLE_ONLY_ID } })
  )
    return Response.json(auctionFor(SAME_DAY_TITLE_ONLY_ID));
  const outcome = OUTCOME_PATTERN.exec(pathname);
  if (outcome !== null) {
    const auctionId = decodeURIComponent(outcome[1] ?? '');
    return Response.json(
      myAuctionOutcomeV1ResponseSchema.parse(outcomeFor(auctionId, sessionBusinessIds(request)))
    );
  }
  const values = BID_VALUES_PATTERN.exec(pathname);
  if (values !== null) {
    const auctionId = decodeURIComponent(values[1] ?? '');
    const response = bidValuesFor(auctionId, sessionBusinessIds(request));
    const withModels =
      url.searchParams.getAll('include').includes('value-models') && response.state === 'open'
        ? {
            ...response,
            valueModels: valueModelsFor(response.cells as Parameters<typeof valueModelsFor>[0])
          }
        : response;
    return Response.json(myAuctionBidValuesV1ResponseSchema.parse(withModels));
  }
  const organization = ORGANIZATION_LEDGER_PATTERN.exec(pathname);
  if (organization !== null && organization[1] === ORGANIZATION_ID)
    return Response.json(organizationLedger(request));
  if (pathname === AWARD_POINTS_PATH) return Response.json(awardPoints(url));
  return await openRows(request);
}
