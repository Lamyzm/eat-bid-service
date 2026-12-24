/**
 * @module 책임: 공고 상세의 `다른 공고` 창이 읽는 열린 공고 목록과 내 지역의 넣을 공고 목록을 지어낸 자료로 답하는 브라우저 시험 전용 응답기다. 제품 코드는
 * import하지 않는다.
 */
import { openAuctionListV1ResponseSchema } from '@eatbid/contracts/api/v1/auctions';
import {
  myBidBoardV1ResponseSchema,
  type BidBoardRowWire,
  type BidBoardValueCellWire
} from '@eatbid/contracts/api/v1/me';

import { board } from '../../../src/app/(workspace)/work/__fixtures__/bid-board';
import { homeAccountOf } from '../home/account';
import { businessesFor } from '../my-businesses-fixture';
import { hasPass } from './account-scene';
import { BEFORE_ID, BOARD_ORGANIZATION_ID, BOARD_SCHOOL, kstAt, minutesFromNow } from './world';

const AREA = {
  codeValueId: '4901',
  code: '15653',
  scheme: 'eat:eligibility-area',
  label: '경남/김해시'
};
const SCHOOLS = [
  '너른들초등학교',
  '한빛고등학교',
  '새솔중학교',
  '가람유치원',
  '다온초등학교',
  '별마루고등학교',
  '이름이 아주 긴 특수목적고등학교부설방송통신중학교',
  '온새미초등학교'
] as const;
const ITEMS = ['육류', '농산물', '육류,가금류', '수산물', '육류', null] as const;
const rate = (value: string) => ({ value, unit: 'percentage-points' }) as const;
const won = (amount: number) => ({ amount: `${amount}.00`, currency: 'KRW' }) as const;

/** 보고 있는 개찰 전 공고와 같은 날 여는 공고 둘, 다른 날 여는 공고 하나다. */
export function schoolOpenAuctions() {
  const row = (id: string, itemLabel: string | null, opensAt: string, base: number) => ({
    auctionAttemptId: id,
    organization: { organizationId: BOARD_ORGANIZATION_ID, label: BOARD_SCHOOL, type: 'school' },
    itemLabel,
    title: `${BOARD_SCHOOL} 12월 급식 ${itemLabel ?? '식재료'} 구매`,
    displayBidNo: `E261120-00${id}-0`,
    soloBidMethod: null,
    changeKind: null,
    floorRate: rate('90.000'),
    region: null,
    eligibilityAreas: [AREA],
    termsRevisionId: `${id}1`,
    closesAt: opensAt,
    baseAmount: won(base),
    bidCount: 12,
    observedAt: minutesFromNow(-10),
    sourceLastChangedAt: null,
    orgSummary: null,
    opensAt
  });
  const lineage = {
    buildId: '88',
    sourceReleaseId: null,
    calcVersion: 'round-v3',
    computedAt: minutesFromNow(-40),
    coverage: null,
    regionScheme: null
  };
  const auctions = [
    row(BEFORE_ID, '육류', minutesFromNow(18), 8_640_000),
    row('9311', '농산물', minutesFromNow(18), 5_210_000),
    row('9312', null, minutesFromNow(18), 3_480_000),
    row('9313', '수산물', kstAt(4), 4_120_000)
  ];
  return openAuctionListV1ResponseSchema.parse({
    auctions,
    nextCursor: null,
    meta: {
      sampleCount: auctions.length,
      asOf: minutesFromNow(0),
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
      organization: BOARD_ORGANIZATION_ID,
      openAuctionSnapshotBuild: lineage,
      orgRoundSummaryBuild: lineage
    }
  });
}

function cellOf(index: number, base: number, pass: boolean): BidBoardValueCellWire {
  if (index % 7 === 3) return { state: 'not-offered' };
  if (!pass) return { state: 'no-pass' };
  if (index % 7 === 5) return { state: 'not-computed' };
  const units = 881_000 + ((index * 733) % 5_000);
  const national = index % 7 === 2;
  return {
    state: 'value',
    method: national ? 'national-rule' : 'learned',
    position: {
      amount: won(Math.floor((base * units) / 1_000_000)),
      baseRelativeRate: rate((units / 10_000).toFixed(4))
    },
    nationalReason: national ? { reason: 'few-bids', bidCount: 3 } : null
  };
}

/** 지역이 정해지지 않은 사업장은 셋째다. 나머지는 모두 한 지역에 넣는다. */
export function nearBoard(request: Request) {
  const [businessId = '301'] = new URL(request.url).searchParams.getAll('businessId');
  const unset = businessId === '303';
  const rows = Array.from({ length: unset ? 0 : 34 }, (_unused, index): BidBoardRowWire => {
    const base = 3_000_000 + ((index * 1_370_000) % 21_000_000);
    return {
      auctionId: String(9_320 + index),
      closesAt: kstAt(1 + Math.floor(index / 6), 9 + (index % 3)),
      organizationLabel: SCHOOLS[index % SCHOOLS.length]!,
      title: '12월 급식 식재료 구매',
      itemLabel: ITEMS[index % ITEMS.length]!,
      displayBidNo: `E261121-00${9_320 + index}-0`,
      baseAmount: won(base),
      floorRate: rate(index % 7 === 3 ? '88.000' : '90.000'),
      bidCount: 9,
      observedAt: minutesFromNow(-10),
      rule: null,
      market: null,
      businessCells: [
        { registeredBusinessId: businessId, cell: cellOf(index, base, hasPass(request)) }
      ]
    };
  });
  return myBidBoardV1ResponseSchema.parse({
    ...board,
    asOf: minutesFromNow(0),
    closesBeforeDate: kstAt(30).slice(0, 10),
    businessAreas: businessesFor(request).businesses.map((business) => ({
      registeredBusinessId: business.businessId,
      source: business.businessId === '303' ? 'unset' : 'operator',
      eligibilityAreas: business.businessId === '303' ? [] : [AREA]
    })),
    rows,
    truncated: false
  });
}

export function nearResponse(request: Request, url: URL): Response | undefined {
  if (url.pathname === '/api/v1/auctions')
    return url.searchParams.get('organization') === BOARD_ORGANIZATION_ID
      ? Response.json(schoolOpenAuctions())
      : undefined;
  // 다른 화면의 시험 계정은 자기 표본을 받는다.
  if (homeAccountOf(request) === undefined) return undefined;
  return url.pathname === '/api/v1/me/bid-board' ? Response.json(nearBoard(request)) : undefined;
}
