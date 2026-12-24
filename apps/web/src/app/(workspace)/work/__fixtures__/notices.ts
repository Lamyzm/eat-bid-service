import type {
  AuctionItemAtom,
  OpenAuctionFacets,
  OpenAuctionSummaryV1Response
} from '@eatbid/contracts/api/v1/auctions';

import type { OpenAuction } from '@/api/auctions';
import type { NoticeSummary } from '../_utils/notice-summary';
import { areaOf, resolveAreas, type AreaBasis } from '../_utils/areas';
import { NO_CONDITIONS, type NoticeSearch } from '../_utils/notice-search';

/** 시험이 못 박은 오늘이다(목요일). */
export const TODAY = '2026-12-24';

type AreaWire = OpenAuctionFacets['eligibilityAreas'][number]['area'];

const wire = (codeValueId: string, code: string, label: string | null): AreaWire => ({
  codeValueId,
  code,
  scheme: 'eat:eligibility-area',
  label
});

/** 지어낸 번호다. 코드의 앞 두 자리가 시도이고 뒤 세 자리가 000이면 그 시도 전체다. */
export const AREAS = {
  gyeongnam: wire('100', '15000', '경남/전체'),
  gimhae: wire('101', '15001', '경남/김해시'),
  changwon: wire('102', '15002', '경남/창원시'),
  busan: wire('200', '02000', '부산/전체'),
  gangseo: wire('201', '02001', '부산/강서구'),
  unnamed: wire('301', '09001', null)
} as const;

export function notice(id: string, over: Partial<OpenAuction> = {}): OpenAuction {
  return {
    auctionAttemptId: id,
    title: '1월 급식 식재료 구매',
    organization: { organizationId: '9001', label: '가온중학교' },
    itemLabel: '육류 , 가금류',
    closesAt: '2026-12-24T01:00:00Z',
    opensAt: '2026-12-24T02:00:00Z',
    baseAmount: { amount: '14381340.0000', currency: 'KRW' },
    floorRate: { value: '90.0000', unit: 'percentage-point' },
    changeKind: null,
    eligibilityAreas: [AREAS.gimhae],
    ...over
  } as OpenAuction;
}

const counted = (area: AreaWire, count: number) => ({ area, count });

export const FACETS = {
  floorRates: [
    { floorRate: '90', count: 30 },
    { floorRate: '88', count: 12 }
  ],
  floorRateUnobserved: 1,
  changeKinds: [
    { changeKind: 'rebid', count: 4 },
    { changeKind: 'amended', count: 2 }
  ],
  announcedToday: 7,
  closingDays: [
    { day: '2026-12-24', count: 10 },
    { day: '2026-12-28', count: 20 }
  ],
  closingUnobserved: 0,
  closingHours: {
    day: TODAY,
    counts: Array.from({ length: 24 }, (_, hour) => (hour === 10 ? 8 : 0))
  },
  eligibilitySidos: [
    { sido: AREAS.gyeongnam, shapeKeys: ['gyeongnam'], count: 40 },
    { sido: AREAS.busan, shapeKeys: ['busan'], count: 10 }
  ],
  eligibilityAreas: [
    counted(AREAS.gimhae, 9),
    counted(AREAS.gyeongnam, 15),
    counted(AREAS.changwon, 16),
    counted(AREAS.busan, 6)
  ],
  eligibilityUnobserved: 5,
  areaSetCount: 24,
  items: (['육류', '수산물', '곡류'] as const).map((item: AuctionItemAtom, index) => ({
    item,
    count: [10, 20, 0][index]!
  })),
  itemUnobserved: 3
} as unknown as OpenAuctionFacets;

export const BASIS: AreaBasis = {
  recent: [AREAS.gimhae].map(areaOf),
  catalog: [AREAS.gyeongnam, AREAS.gimhae, AREAS.changwon, AREAS.busan, AREAS.gangseo].map(areaOf)
};

export const CATALOG = {
  totalCount: 1240,
  facets: {
    ...FACETS,
    eligibilityAreas: [AREAS.gyeongnam, AREAS.gimhae, AREAS.changwon, AREAS.busan].map((area) =>
      counted(area, 1)
    )
  }
} as unknown as OpenAuctionSummaryV1Response;

/** 화면이 읽은 요약 하나다. 지역은 실제 판정(`resolveAreas`)으로 만든다. */
export function summaryOf(
  search: Partial<NoticeSearch> = {},
  basis: AreaBasis = BASIS
): NoticeSummary {
  const full = { ...NO_CONDITIONS, ...search };
  const areas = resolveAreas({ chosen: full.area, without: full.without }, basis);
  return {
    filter: { search: full, areaIds: areas.ids, today: TODAY },
    areas,
    basis,
    recentIds: resolveAreas({ chosen: null, without: [] }, basis).ids,
    open: { total: 1240, facets: CATALOG.facets! },
    total: 24,
    facets: FACETS,
    unknownCounted: areas.ids.length === 0 || full.areaUnknown
  };
}
