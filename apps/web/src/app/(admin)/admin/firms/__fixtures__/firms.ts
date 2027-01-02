import type {
  OperatorFirmListRule,
  OperatorFirmListV1Response,
  OperatorListedFirm
} from '@/api/operator';

type Area = OperatorFirmListV1Response['areas'][number];

/** 지어낸 표본이다. 기준의 숫자도 운영에서 쓰는 값이 아니다. */
const areaOf = (code: string, label: string): Area => ({
  codeValueId: `9${code}`,
  scheme: 'eat:eligibility-area',
  code,
  label
});

export const DAEJEON = areaOf('07000', '대전/전체');
export const CHUNCHEON = areaOf('10110', '강원/춘천시');
export const NAMHAE = areaOf('15801', '경남/남해군');

export const RULE: OperatorFirmListRule = {
  minimumBidCount: 300,
  minimumAverageAwardCount: '5.0',
  awardShareBelow: { value: '0.825000', unit: 'ratio' },
  activeWithinDays: 45,
  highBidFloorMultiplier: '1.2000',
  singleSeatShare: { value: '0.600000', unit: 'ratio' },
  excludedAreaCodeValueIds: [NAMHAE.codeValueId],
  recommendableShareBelow: { value: '0.275000', unit: 'ratio' },
  changedAt: '2026-12-30T01:00:00Z'
};

/** 많이 넣고 낙찰은 적은 대전 김치류 업체 한 곳이다. 시험마다 다른 것만 바꾼다. */
export function firm(id: string, over: Partial<OperatorListedFirm> = {}): OperatorListedFirm {
  return {
    supplierPartyId: id,
    supplierLabel: `예시푸드 ${id}`,
    bidCount: 400,
    awardedCount: 4,
    averageAwardCount: '8.0',
    nextRankCount: 3,
    belowFloorCount: 100,
    awardedAmount: { amount: '12340000', currency: 'KRW' },
    lastOpenedOn: '2026-12-29',
    highBids: { bidCount: 0, awardedCount: 0 },
    recommendableBids: { bidCount: 200, unknownFloorBidCount: 0 },
    mainAreaCodeValueId: DAEJEON.codeValueId,
    items: { kind: 'known', items: ['김치류'] },
    standing: { bidsMany: true, awardedFew: true, awardedPercentOfAverage: 50 },
    setAside: [],
    ...over
  };
}

export function firmListResponse(
  over: Partial<OperatorFirmListV1Response> = {}
): OperatorFirmListV1Response {
  return {
    period: { fromKst: '2026-01-01', throughKst: '2026-12-31' },
    lineage: {
      buildId: '901',
      sourceReleaseId: '00000000-0000-4000-8000-000000000001',
      calcVersion: 'v1',
      computedAt: '2027-01-04T12:40:00Z',
      coverage: null,
      regionScheme: 'eat:eligibility-area'
    },
    rule: RULE,
    countedHighBidFloorMultiplier: RULE.highBidFloorMultiplier,
    areas: [DAEJEON, CHUNCHEON, NAMHAE],
    firms: [firm('1')],
    asOf: '2027-01-05T03:00:00Z',
    ...over
  };
}
