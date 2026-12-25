/**
 * @module 책임: 학교 상세(#934)가 읽는 조회 다섯 — 기관 장부(getOrganizationAuctionLedger), 머리·요약(getOrganizationProfile), 자주 넣는
 * 업체(listOrganizationBidders), 이 학교 열린 공고(listOpenAuctions?organization=), 그 공고의 값 칸(getMyAuctionBidValues) — 을 재현하는
 * 브라우저 검증 전용 fixture 응답기다. 제품 코드는 import하지 않는다.
 *
 * 공고 22건(하한율 90% 16건·88% 6건), 업체·금액은 합성 값이다. 장부와 값 칸은 세션 쿠키의 사업장 수(1·3·10곳 …)를 따라 줄이 늘어
 * 사업장 1곳·여러 곳 계정이 같은 학교를 본다. 첫 사업장은 지난 공고 일곱에 넣어 하나를 땄고, 둘째는 넷에 넣었다.
 */
import {
  auctionV1Operations,
  openAuctionListV1ResponseSchema
} from '@eatbid/contracts/api/v1/auctions';
import {
  auctionLedgerV1Operations,
  auctionLedgerV1ResponseSchema,
  myAuctionBidValuesV1ResponseSchema,
  myAuctionV1Operations
} from '@eatbid/contracts/api/v1/me';
import {
  organizationBiddersV1ResponseSchema,
  organizationDetailV1Operations,
  organizationProfileV1ResponseSchema
} from '@eatbid/contracts/api/v1/organizations';

import { WORK_BUSINESSES } from '../../src/app/(workspace)/work/__fixtures__/work-board';
import {
  ledgerResponse,
  ledgerRow,
  ledgerValue
} from '../../src/entities/auction-ledger/__fixtures__/ledger';
import { instantSecondsIso, lineage } from './open-auction-rows';
import { OWNER_SESSION_COOKIE_PREFIX, SESSION_COOKIE_NAME } from './session-fixture';
import { waitsForOpening } from './split-values';

/** 화면 검사가 여는 학교다. 공고 상세 표본의 학교(43~45)와 겹치지 않게 따로 둔다. */
export const FIXTURE_SCHOOL_ID = '42';
/** 지난 1년 공고가 하나도 없는 학교다(처음 공고를 낸 학교). 빈 학교 갈래와 그 넓은 폭 배치를 본다. */
export const EMPTY_SCHOOL_ID = '46';
/** 장부·머리가 없다고 답하는(404 Problem) 기관이다. */
export const MISSING_SCHOOL_ID = '999';
const SCHOOL = '진영대창초등학교';
const AS_OF = '2026-12-14T00:00:00Z';
const WINDOW = { fromMonth: '2026-01', throughMonth: '2026-12' };
/** 이 학교 열린 공고 둘이다. 공고 상세 fixture의 공고 id와 겹치지 않는다. */
const OPEN_AUCTION_IDS = ['9401', '9402'] as const;

const pathPattern = (path: string) => new RegExp(`^${path.replace(/\{[A-Za-z]+\}/, '([^/]+)')}$`);
const LEDGER_PATTERN = pathPattern(
  auctionLedgerV1Operations.getOrganizationAuctionLedger.openApiPath
);
const PROFILE_PATTERN = pathPattern(
  organizationDetailV1Operations.getOrganizationProfile.openApiPath
);
const BIDDERS_PATTERN = pathPattern(
  organizationDetailV1Operations.listOrganizationBidders.openApiPath
);
const BID_VALUES_PATTERN = pathPattern(myAuctionV1Operations.getMyAuctionBidValues.openApiPath);

const WINNERS = [
  '가야축산',
  '장유푸드',
  '진례미트',
  '김해수산',
  '대동유통',
  '한림식품',
  '삼계축산',
  '율하푸드',
  '내외유통',
  '활천미트'
] as const;

// [개찰일, 하한율, 하한선, 낙찰 값, 참여 수, 기초금액, 낙찰 업체 차례(-1은 첫 사업장), 첫 사업장 값, 둘째 사업장 값]
type Notice = readonly [
  string,
  '90.000' | '88.000',
  string,
  string,
  number,
  string,
  number,
  string | null,
  string | null
];
const NOTICES: readonly Notice[] = [
  ['2026-01-15', '90.000', '89.6200', '89.6500', 66, '14029700', 0, null, null],
  ['2026-01-22', '88.000', '87.6100', '87.6400', 18, '4226500', 1, null, null],
  ['2026-02-12', '90.000', '89.4100', '89.5900', 64, '20185600', 2, '89.7000', null],
  ['2026-02-26', '90.000', '89.8800', '89.9100', 15, '4413400', 3, null, '89.9900'],
  // 유찰 하나 — 그림(낙찰만)과 표(유찰 포함)의 건수가 다르게 서는지 본다.
  ['2026-03-05', '90.000', '89.4000', 'failed', 2, '3150000', 0, null, null],
  ['2026-03-19', '90.000', '89.2000', '89.2470', 70, '21791300', 4, null, null],
  ['2026-04-16', '90.000', '89.5500', '89.6600', 19, '4425000', 0, '89.8000', null],
  ['2026-04-23', '88.000', '87.9000', '87.9300', 15, '4141000', 5, null, null],
  ['2026-05-14', '90.000', '89.0100', '89.0310', 67, '9488000', 6, '89.0050', '89.1500'],
  ['2026-05-28', '90.000', '89.7300', '89.8800', 15, '4207500', 1, null, null],
  ['2026-06-18', '90.000', '89.3300', '89.3500', 66, '11622816', -1, '89.3500', null],
  ['2026-06-25', '88.000', '87.4000', '87.4600', 13, '2245800', 7, null, null],
  ['2026-07-16', '90.000', '89.6600', '89.6900', 68, '12468800', 2, '89.7400', '89.7200'],
  ['2026-07-23', '90.000', '89.1500', '89.4900', 20, '4830000', 8, null, null],
  ['2026-08-20', '90.000', '89.9200', '89.9600', 62, '13900000', 0, null, null],
  ['2026-08-27', '88.000', '87.5800', '87.6100', 14, '3982000', 9, null, null],
  ['2026-09-17', '90.000', '89.4400', '89.5000', 70, '20880000', 3, '89.4200', null],
  ['2026-09-24', '90.000', '89.2600', '89.3000', 17, '4630000', 4, null, '89.4000'],
  ['2026-10-15', '90.000', '89.8100', '89.8600', 65, '15200000', 5, '89.9000', null],
  ['2026-10-22', '88.000', '87.3500', '87.3800', 16, '1210000', 6, null, null],
  ['2026-11-12', '90.000', '89.5600', '89.6000', 69, '14029700', 1, null, null],
  ['2026-11-19', '88.000', '87.7000', '87.8800', 18, '4226500', 7, null, null],
  ['2026-12-10', '90.000', '89.3800', '89.4100', 61, '13200000', 0, null, '89.3900']
];

/** 세션 쿠키의 사업장이다. 등록 사업자 fixture(`my-businesses-fixture`)와 같은 id·업체 id를 낸다. */
function sessionBusinesses(
  request: Request
): readonly { businessId: string; supplierPartyId: string }[] {
  const owner = new RegExp(`${SESSION_COOKIE_NAME}=${OWNER_SESSION_COOKIE_PREFIX}(\\d+)`).exec(
    request.headers.get('cookie') ?? ''
  );
  if (owner !== null && owner[1] === '10')
    return WORK_BUSINESSES.map((business) => ({
      businessId: business.businessId,
      supplierPartyId: business.supplier.kind === 'linked' ? business.supplier.supplierPartyId : '1'
    }));
  const count = owner === null ? 2 : Number(owner[1]);
  return Array.from({ length: count }, (_unused, index) => ({
    businessId: String(20 + index),
    supplierPartyId: String(4200 + index)
  }));
}

function own(value: string | null, floor: string, won: boolean) {
  if (value === null) return null;
  return { value: ledgerValue(value), belowFloor: Number(value) < Number(floor), won };
}

/**
 * 낙찰 업체 칸이다. 업체 id는 `include=winner-party`로 물었을 때만 싣는다(서버와 같은 opt-in). 바깥 업체 id는 자주 넣는 업체 응답과 같은
 * `5100 + 차례`이고, 첫 사업장이 딴 공고는 그 사업장의 업체 id다.
 */
function winnerOf(winner: number, firstParty: string | undefined, withParty: boolean) {
  const name = winner === -1 ? '여우비축산' : (WINNERS[winner] ?? null);
  const supplierPartyId = winner === -1 ? firstParty : String(5100 + winner);
  return withParty && supplierPartyId !== undefined ? { name, supplierPartyId } : { name };
}

function ledgerRows(
  businesses: readonly { businessId: string; supplierPartyId: string }[],
  withParty: boolean
) {
  const businessIds = businesses.map((business) => business.businessId);
  const firstParty = businesses[0]?.supplierPartyId;
  return NOTICES.flatMap(
    ([day, floorRate, floor, winning, bidders, base, winner, first, second], index) =>
      businessIds.map((businessId, position) => {
        const value = position === 0 ? first : position === 1 ? second : null;
        return {
          ...ledgerRow({
            auctionId: String(9301 + index),
            businessId,
            openedAt: `${day}T02:00:00Z`,
            openedMonth: day.slice(0, 7),
            label: SCHOOL,
            title: `2026년 ${Number(day.slice(5, 7))}월 학교급식 식재료(${floorRate === '88.000' ? '수산물' : '육류'}) 구매 견적 공고`,
            floor,
            outcome:
              winning === 'failed'
                ? { state: 'failed' }
                : { state: 'awarded', winning: ledgerValue(winning) },
            own: own(value, floor, winner === -1 && position === 0),
            eatbid:
              floorRate === '90.000' && winning !== 'failed'
                ? {
                    state: 'value',
                    // 짝수 차례는 낙찰 값보다 조금 낮은 자리(낙찰), 홀수 차례는 낙찰 값보다 높은 자리(하한 위)다.
                    value: ledgerValue(
                      (Number(winning) + (index % 2 === 0 ? -0.01 : 0.02)).toFixed(4)
                    ),
                    modelVersion: '207040fa1412'
                  }
                : { state: 'none', reason: 'not-computed' }
          }),
          organization: { organizationId: FIXTURE_SCHOOL_ID, label: SCHOOL },
          displayBidNo: `E26${day.slice(5, 7)}${day.slice(8, 10)}-6${String(91671 + index)}-0`,
          baseAmount: { amount: `${base}.00`, currency: 'KRW' as const },
          floorRate: { value: floorRate, unit: 'percentage-points' as const },
          bidderCount: bidders,
          winner: winning === 'failed' ? null : winnerOf(winner, firstParty, withParty)
        };
      })
  );
}

function notFound(operation: {
  problemResponses: { 404: { schema: { parse: (value: unknown) => unknown } } };
}) {
  const problem = operation.problemResponses[404].schema.parse({
    type: 'about:blank',
    title: '기관을 찾을 수 없음',
    status: 404,
    code: 'NOT_FOUND',
    requestId: 'fixture-request-organization-404'
  });
  return Response.json(problem, { status: 404 });
}

function ledger(request: Request, empty: boolean): Response {
  const businesses = sessionBusinesses(request);
  const body = {
    ...ledgerResponse(
      empty
        ? []
        : ledgerRows(
            businesses,
            new URL(request.url).searchParams.get('include') === 'winner-party'
          )
    ),
    asOf: AS_OF,
    window: WINDOW,
    businesses: businesses.map((business) => ({ businessId: business.businessId, linked: true }))
  };
  return Response.json(auctionLedgerV1ResponseSchema.parse(body));
}

const area = (codeValueId: string, code: string, label: string) => ({
  codeValueId,
  code,
  scheme: 'eat:eligibility-area',
  label
});

function profile(empty: boolean): Response {
  if (empty)
    return Response.json(
      organizationProfileV1ResponseSchema.parse({
        organization: { organizationId: EMPTY_SCHOOL_ID, name: '율하새봄초등학교', type: 'school' },
        eligibilityAreas: [],
        summary: {
          auctionCount: 0,
          participants: { median: null, sampleCount: 0 },
          baseAmount: { median: null, sampleCount: 0 }
        },
        meta: {
          asOf: AS_OF,
          window: WINDOW,
          roundSummaryBuild: lineage('org-round-1', null),
          eligibilityRoundBuild: lineage('eligibility-round-1', 'eat:eligibility-area')
        }
      })
    );
  return Response.json(
    organizationProfileV1ResponseSchema.parse({
      organization: { organizationId: FIXTURE_SCHOOL_ID, name: SCHOOL, type: 'school' },
      eligibilityAreas: [
        { area: area('15653', '15653', '경남 김해시'), auctionCount: 20 },
        { area: area('15000', '15000', '경남 전체'), auctionCount: 12 }
      ],
      summary: {
        auctionCount: NOTICES.length,
        participants: { median: 41, sampleCount: NOTICES.length },
        baseAmount: {
          median: { amount: '7262100.00', currency: 'KRW' },
          sampleCount: NOTICES.length
        }
      },
      meta: {
        asOf: AS_OF,
        window: WINDOW,
        roundSummaryBuild: lineage('org-round-1', null),
        eligibilityRoundBuild: lineage('eligibility-round-1', 'eat:eligibility-area')
      }
    })
  );
}

const BIDDER_NAMES = [
  '가야축산',
  '장유푸드',
  '진례미트',
  '김해수산',
  '대동유통',
  '한림식품',
  '삼계축산',
  '율하푸드',
  '내외유통',
  '활천미트',
  '주촌식품',
  '칠산유통'
] as const;

function bidders(request: Request, empty: boolean): Response {
  if (empty)
    return Response.json(
      organizationBiddersV1ResponseSchema.parse({
        bidders: [],
        meta: {
          asOf: AS_OF,
          window: WINDOW,
          lineage: lineage('supplier-round-1', null),
          auctionCount: 0,
          bidderCount: 0
        }
      })
    );
  const [first] = sessionBusinesses(request);
  const lines = BIDDER_NAMES.map((name, index) => ({
    supplierPartyId: String(5100 + index),
    name,
    bidCount: 14 - index,
    wonCount: index < 8 ? 2 - (index % 3 === 0 ? 0 : 1) : 0
  }));
  // 첫 사업장은 넣은 횟수 넷째 자리에 든다 — 줄을 빼지 않고 `내 사업장` 표지를 다는지 본다.
  const mine =
    first === undefined
      ? []
      : [{ supplierPartyId: first.supplierPartyId, name: '여우비축산', bidCount: 7, wonCount: 1 }];
  const all = [...lines.slice(0, 3), ...mine, ...lines.slice(3)];
  return Response.json(
    organizationBiddersV1ResponseSchema.parse({
      bidders: all,
      meta: {
        asOf: AS_OF,
        window: WINDOW,
        lineage: lineage('supplier-round-1', null),
        auctionCount: 18,
        bidderCount: all.length
      }
    })
  );
}

const eligibility = [area('15653', '15653', '경남 김해시')];

function openRow(now: number, auctionId: string, index: number) {
  const closesAt = instantSecondsIso(now + (25 + index * 24) * 60 * 60 * 1_000);
  return {
    auctionAttemptId: auctionId,
    organization: { organizationId: FIXTURE_SCHOOL_ID, label: SCHOOL, type: 'school' },
    itemLabel: index === 0 ? '가공식품 , 김치류 , 곡류 , 농산물 , 수산물 , 육류 , 가금류' : '육류',
    title:
      index === 0
        ? '2027년 1월-2월 (농수공산품)구매 소액수의(함양군지역유의 투찰용망)'
        : '2027년 1-2월 (육류)구매 소액수의(함양군지역유의투찰요망)',
    displayBidNo: index === 0 ? 'E261211-707710-0' : 'E261211-707711-0',
    soloBidMethod: null,
    changeKind: null,
    floorRate: { value: '90.000', unit: 'percentage-points' },
    region: null,
    eligibilityAreas: eligibility,
    termsRevisionId: String(5800000 + index),
    closesAt,
    baseAmount: { amount: index === 0 ? '12468800.00' : '2245800.00', currency: 'KRW' },
    bidCount: null,
    observedAt: instantSecondsIso(now - 30 * 60 * 1_000),
    sourceLastChangedAt: null,
    orgSummary: null
  };
}

function openAuctions(organization: string): Response {
  const now = Date.now();
  const auctions =
    organization === FIXTURE_SCHOOL_ID
      ? OPEN_AUCTION_IDS.map((auctionId, index) => openRow(now, auctionId, index))
      : [];
  return Response.json(
    openAuctionListV1ResponseSchema.parse({
      auctions,
      nextCursor: null,
      meta: {
        sampleCount: auctions.length,
        asOf: instantSecondsIso(now),
        sido: null,
        sigungu: null,
        regionUnknown: null,
        closesOn: null,
        announcedOn: null,
        eligibilityArea: null,
        eligibilityMatchedCount: null,
        eligibilityUnobservedCount: null,
        items: null,
        itemUnknown: null,
        q: null,
        bidState: null,
        closesWithinHours: null,
        baseAmountMin: null,
        baseAmountMax: null,
        organization,
        openAuctionSnapshotBuild: lineage('mart-r2', 'eat:auction-location-sigungu'),
        orgRoundSummaryBuild: lineage('org-round-1', null)
      }
    })
  );
}

/** 값 칸이다. 첫 사업장은 학습 값, 둘째는 이용권이 없고, 셋째부터는 값·지역 미정이 번갈아 선다. */
function bidValues(request: Request, auctionId: string): Response {
  const offset = auctionId === OPEN_AUCTION_IDS[0] ? 0 : 4;
  const unopened = waitsForOpening(request, auctionId);
  const cells = sessionBusinesses(request).map(({ businessId }, index) => ({
    registeredBusinessId: businessId,
    cell: unopened
      ? { state: 'not-opened' as const }
      : index === 1
        ? { state: 'no-pass' as const }
        : index >= 8 || index % 3 === 2
          ? { state: 'not-receiving' as const, reason: 'area-unset' as const }
          : {
              state: 'value' as const,
              method: 'learned' as const,
              position: {
                amount: { amount: '11236000.00', currency: 'KRW' as const },
                baseRelativeRate: {
                  value: `90.1${offset}${index}0`,
                  unit: 'percentage-points' as const
                }
              },
              nationalReason: null
            }
  }));
  return Response.json(
    myAuctionBidValuesV1ResponseSchema.parse({
      state: 'open',
      cells,
      computedAt: instantSecondsIso(Date.now() - 12 * 60 * 60 * 1_000),
      asOf: instantSecondsIso(Date.now())
    })
  );
}

/** 학교 화면 조회면 답하고, 아니면 undefined를 돌려 다음 응답기로 넘긴다. 다른 기관은 넘긴다. */
export function organizationLedgerResponse(request: Request): Response | undefined {
  const url = new URL(request.url);
  const { pathname } = url;
  const ours = (match: RegExpExecArray | null) => {
    const id = decodeURIComponent(match?.[1] ?? '');
    return [FIXTURE_SCHOOL_ID, EMPTY_SCHOOL_ID, MISSING_SCHOOL_ID].includes(id) ? id : null;
  };
  const ledgerId = ours(LEDGER_PATTERN.exec(pathname));
  if (ledgerId !== null)
    return ledgerId === MISSING_SCHOOL_ID
      ? notFound(auctionLedgerV1Operations.getOrganizationAuctionLedger)
      : ledger(request, ledgerId === EMPTY_SCHOOL_ID);
  const profileId = ours(PROFILE_PATTERN.exec(pathname));
  if (profileId !== null)
    return profileId === MISSING_SCHOOL_ID
      ? notFound(organizationDetailV1Operations.getOrganizationProfile)
      : profile(profileId === EMPTY_SCHOOL_ID);
  const biddersId = ours(BIDDERS_PATTERN.exec(pathname));
  if (biddersId !== null)
    return biddersId === MISSING_SCHOOL_ID
      ? notFound(organizationDetailV1Operations.listOrganizationBidders)
      : bidders(request, biddersId === EMPTY_SCHOOL_ID);
  if (
    pathname === auctionV1Operations.listOpen.openApiPath &&
    url.searchParams.get('organization') !== null
  ) {
    const organization = url.searchParams.get('organization');
    return organization === FIXTURE_SCHOOL_ID || organization === EMPTY_SCHOOL_ID
      ? openAuctions(organization)
      : undefined;
  }
  const values = BID_VALUES_PATTERN.exec(pathname);
  const auctionId = decodeURIComponent(values?.[1] ?? '');
  if ((OPEN_AUCTION_IDS as readonly string[]).includes(auctionId))
    return bidValues(request, auctionId);
  return undefined;
}
