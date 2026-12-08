/**
 * @module 책임: 공고 상세(#314)가 읽는 공고 둘(어제 개찰한 9001·내일 개찰할 9105)과 9001 명단, 기관 장부, 개찰 전 사업장 값 조회를
 * 재현하는 브라우저 검증 전용 fixture 응답기다. 제품 코드는 import하지 않는다.
 *
 * 9001은 결과 화면 장부 표본의 같은 공고다 — 기관·기초금액·하한·낙찰 값이 장부 줄과 맞아야 두 화면이 같은 숫자를 내는지 볼 수 있다.
 * 예정가격을 기초금액과 같게 두어 명단 투찰률이 그대로 기초금액 대비 %가 된다. 숫자와 업체 이름은 합성이다.
 */
import {
  auctionRosterV1ResponseSchema,
  auctionV1Operations,
  auctionV1ResponseSchema
} from '@eatbid/contracts/api/v1/auctions';
import {
  auctionLedgerV1Operations,
  auctionLedgerV1ResponseSchema,
  businessBidValueV1ResponseSchema,
  myBusinessBidValueV1Operations
} from '@eatbid/contracts/api/v1/me';

import { ledgerResponse } from '../../src/entities/auction-ledger/__fixtures__/ledger';
import { ledgerRowsFor } from './auction-ledger-fixture';
import { OWNER_SESSION_COOKIE_PREFIX, SESSION_COOKIE_NAME } from './session-fixture';

export const SETTLED_AUCTION_ID = '9001';
export const UPCOMING_AUCTION_ID = '9105';
const UPCOMING_BID_NO = 'E261209-000105-0';
const DAY_MILLISECONDS = 86_400_000;
const KST_OFFSET_MILLISECONDS = 9 * 3_600_000;

const ORGANIZATION_LEDGER_PATTERN = new RegExp(
  `^${auctionLedgerV1Operations.getOrganizationAuctionLedger.openApiPath.replace('{organizationId}', '([^/]+)')}$`
);
const BID_VALUE_PATTERN = new RegExp(
  `^${myBusinessBidValueV1Operations.getMyBusinessBidValue.openApiPath.replace('{businessId}', '([^/]+)')}$`
);
const ROSTER_PATH = auctionV1Operations.roster.buildPath({
  path: { auctionId: SETTLED_AUCTION_ID }
});
const PLACEHOLDER = { amount: '10000000043768.00', currency: 'KRW' } as const;
const PROVENANCE = {
  sourceSystem: 'eat',
  observationId: '4',
  normalizedRecordId: '5',
  contentSha256: 'b'.repeat(64)
} as const;

/** 오늘(KST)에서 `days`일 뒤(음수면 앞) 11시 KST의 UTC 시각이다. 장부 표본과 같은 시각 규칙이다. */
function kstElevenAt(days: number): string {
  const day = new Date(Date.now() + KST_OFFSET_MILLISECONDS + days * DAY_MILLISECONDS)
    .toISOString()
    .slice(0, 10);
  return `${day}T02:00:00Z`;
}

function auction(auctionId: string, openedAt: string, bidNo: string | null) {
  return auctionV1ResponseSchema.parse({
    identity: {
      auctionId,
      revisionId: `${auctionId}1`,
      externalBidId: `fixture-${auctionId}`,
      displayBidNumber: bidNo,
      title: '12월 축산물 구매',
      status: '진행중'
    },
    organization: { organizationId: '41', name: '칠산초등학교', type: 'school' },
    schedule: {
      announcedAt: '2026-11-20T00:00:00Z',
      deadlineAt: openedAt.replace('T02:00:00Z', 'T01:00:00Z'),
      openedAt
    },
    pricing: {
      baseAmount: { amount: '1000000.00', currency: 'KRW' },
      plannedAmount: { amount: '1000000.00', currency: 'KRW' }
    },
    provenance: {
      sourceSystem: 'eat',
      observationId: '12',
      normalizedRecordId: '13',
      contentSha256: 'a'.repeat(64)
    },
    terms: {
      floorRate: { value: '89.100', unit: 'percentage-points' },
      awardMethod: {
        codeValueId: '31',
        code: '003',
        scheme: 'eat:award-method',
        label: '예정가격의 []%이상 최저가'
      }
    },
    location: null,
    classification: { itemLabel: '축산' },
    participation: null,
    latestObservation: { state: 'reflected' }
  });
}

/** 개찰 순위순 다섯 곳이다. 둘째(오뚜기축산)가 장부의 낙찰 값 89.350으로 땄고, 넷째가 신성유통이다. */
const ROSTER = [
  { rate: '88.900', supplierPartyId: '9101', name: '한빛정육' },
  { rate: '89.350', supplierPartyId: '4200', name: '오뚜기축산' },
  { rate: '89.420', supplierPartyId: '9102', name: '대성미트' },
  { rate: '89.450', supplierPartyId: '4201', name: '신성유통' },
  { rate: '89.600', supplierPartyId: '9103', name: '청솔식품' }
] as const;

function roster() {
  const rows = ROSTER.map((row, index) => ({
    submissionId: `${700 + index}`,
    rosterOrdinal: index,
    supplier: {
      supplierPartyId: row.supplierPartyId,
      sourceSupplierAccountId: `${8100 + index}`,
      name: row.name
    },
    sourceCalculatedAmount: PLACEHOLDER,
    submittedAmount: null,
    bidRate: { value: row.rate, unit: 'percentage-points' },
    rank: index + 1,
    submittedAt: null,
    sourceStatus: { codeValueId: '3', code: '005', scheme: 'eat:bid-status', label: '낙찰실패' },
    withdrawal: null
  }));
  return auctionRosterV1ResponseSchema.parse({
    auctionId: SETTLED_AUCTION_ID,
    revisionId: '90011',
    state: 'observed',
    rows,
    award: {
      rosterOrdinal: 1,
      sourceCalculatedAmount: PLACEHOLDER,
      bidRate: rows[1]!.bidRate,
      secondRate: rows[2]!.bidRate
    },
    meta: {
      rowCount: rows.length,
      sourceRosterSize: rows.length,
      observedAt: kstElevenAt(-1),
      provenance: PROVENANCE
    }
  });
}

/** 세션의 등록 사업장 id다. my-businesses fixture와 같은 규칙이다. */
function sessionBusinessIds(request: Request): readonly string[] {
  const owner = new RegExp(`${SESSION_COOKIE_NAME}=${OWNER_SESSION_COOKIE_PREFIX}(\\d)`).exec(
    request.headers.get('cookie') ?? ''
  );
  if (owner === null) return ['7'];
  return Array.from({ length: Number(owner[1]) }, (_unused, index) => String(20 + index));
}

function organizationLedger(request: Request) {
  const businessIds = sessionBusinessIds(request);
  const rows = businessIds.flatMap((businessId) => ledgerRowsFor(businessId, businessId === '21'));
  const response = ledgerResponse(rows, businessIds[0]);
  return auctionLedgerV1ResponseSchema.parse({
    ...response,
    businesses: businessIds.map((businessId) => ({ businessId, linked: true }))
  });
}

/** 첫 사업장은 학습 값, 둘째는 값을 받지 않는 사업장, 그 밖은 이 공고가 값을 만들지 않는다. */
function bidValue(businessId: string) {
  const header = {
    auctionId: UPCOMING_AUCTION_ID,
    displayBidNo: UPCOMING_BID_NO,
    organizationLabel: '칠산초등학교',
    floorRate: { value: '89.100', unit: 'percentage-points' },
    closesAt: kstElevenAt(1).replace('T02:00:00Z', 'T01:00:00Z')
  };
  if (businessId === '21')
    return businessBidValueV1ResponseSchema.parse({
      state: 'business-not-enabled',
      auction: header
    });
  return businessBidValueV1ResponseSchema.parse({
    state: 'evaluated',
    auction: header,
    value:
      businessId === '20' || businessId === '7'
        ? {
            state: 'learned',
            version: '0123456789ab',
            position: {
              amount: { amount: '892170.00', currency: 'KRW' },
              baseRelativeRate: { value: '89.2170', unit: 'percentage-points' }
            }
          }
        : null
  });
}

export function auctionDetailResponse(request: Request): Response | undefined {
  const url = new URL(request.url);
  const { pathname } = url;
  if (pathname === auctionV1Operations.find.buildPath({ path: { auctionId: SETTLED_AUCTION_ID } }))
    return Response.json(auction(SETTLED_AUCTION_ID, kstElevenAt(-1), null));
  if (pathname === auctionV1Operations.find.buildPath({ path: { auctionId: UPCOMING_AUCTION_ID } }))
    return Response.json(auction(UPCOMING_AUCTION_ID, kstElevenAt(1), UPCOMING_BID_NO));
  if (pathname === ROSTER_PATH) return Response.json(roster());
  const organization = ORGANIZATION_LEDGER_PATTERN.exec(pathname);
  if (organization !== null) {
    if (organization[1] !== '41') return new Response(null, { status: 404 });
    return Response.json(organizationLedger(request));
  }
  const value = BID_VALUE_PATTERN.exec(pathname);
  if (value !== null) {
    if (url.searchParams.get('bidNo') !== UPCOMING_BID_NO)
      return new Response(null, { status: 404 });
    return Response.json(bidValue(decodeURIComponent(value[1] ?? '')));
  }
  return undefined;
}
