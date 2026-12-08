// 심화 분석 시험과 브라우저 검증이 함께 쓰는 합성 표본이다. 학교·업체 이름과 값은 지어낸 것이며 실측이 아니다.
import type {
  EligibilityArea,
  ListEligibilityAreasV1Response
} from '@eatbid/contracts/api/v1/eligibility-areas';
import type { AreaAnalysisRowWire, AreaAnalysisV1Response } from '@eatbid/contracts/api/v1/me';

const pct = (value: string) => ({ value, unit: 'percentage-points' as const });
const value = (rate: string) => ({
  rate: pct(rate),
  amount: { amount: '1000000.00', currency: 'KRW' as const }
});
const area = (codeValueId: string, code: string, label: string) => ({
  codeValueId,
  code,
  scheme: 'eat:eligibility-area',
  label
});

export const GIMHAE = area('460', '15653', '경남/김해시');
export const GYEONGNAM = area('189', '15000', '경남/전체');

export const areasResponse: ListEligibilityAreasV1Response = {
  scheme: 'eat:eligibility-area',
  groups: [
    {
      all: GYEONGNAM,
      parts: [GIMHAE, area('461', '15611', '경남/창원시'), area('462', '15880', '경남/거창군')]
    },
    { all: area('190', '11000', '서울/전체'), parts: [area('470', '11110', '서울/종로구')] }
  ],
  meta: { areaCount: 6, unlabeledAreaCount: 0 }
};

/** 천분율 정수(89200)를 네 자리 % 글자(`89.2000`)로 바꾼다. */
const text = (milli: number) =>
  `${Math.floor(milli / 1000)}.${String(milli % 1000).padStart(3, '0')}0`;

const SCHOOLS = [
  '칠산초등학교',
  '김해중학교',
  '장유유치원',
  '삼계초등학교',
  '진영고등학교'
] as const;

/**
 * 달마다 공고 다섯이다. 셋째 공고는 내가 하한 아래로 넣었고(하한미달), 다섯째는 유찰이며 내가 넣지 않았다. 첫째는 내가 땄다.
 * 값은 달과 공고 차례로 조금씩 움직여 띠와 평균 선이 평평하지 않게 한다.
 */
export function areaRows(months: readonly string[], businessId = '11'): AreaAnalysisRowWire[] {
  return months.flatMap((month, monthIndex) =>
    SCHOOLS.map((school, index): AreaAnalysisRowWire => {
      const floor = 89200 + ((monthIndex * 37 + index * 113) % 900);
      const failed = index === 4;
      const own =
        index === 4
          ? null
          : {
              value: value(text(index === 2 ? floor - 40 : floor + 60 + index * 10)),
              belowFloor: index === 2,
              won: index === 0
            };
      return {
        auctionId: `${7000 + monthIndex * 10 + index}`,
        businessId,
        openedAt: `${month}-${String(5 + index * 4).padStart(2, '0')}T02:00:00Z`,
        openedMonth: month,
        organization: { organizationId: `${41 + index}`, label: school },
        displayBidNo: null,
        title: null,
        baseAmount: { amount: '1000000.00', currency: 'KRW' },
        floorRate: pct('90.000'),
        floor: value(text(floor)),
        bidderCount: 30 + index,
        outcome: failed
          ? { state: 'failed' }
          : { state: 'awarded', winning: value(text(floor + 60)) },
        own
      };
    })
  );
}

export function areaAnalysisResponse(input: {
  readonly months: readonly string[];
  readonly area?: EligibilityArea;
  readonly chosenBy?: 'request' | 'most-submitted';
  readonly businessId?: string;
}): AreaAnalysisV1Response {
  const rows = areaRows(input.months, input.businessId);
  const count = (state: string) => rows.filter((row) => row.outcome.state === state).length;
  return {
    asOf: '2026-12-07T03:00:00Z',
    calculationVersion: 'auction-ledger-2',
    window: { fromMonth: input.months[0]!, throughMonth: input.months[input.months.length - 1]! },
    floorRate: pct('90.000'),
    basis: { roundSummaryBuildId: '601' },
    business: { businessId: input.businessId ?? '11', linked: true },
    area: { value: input.area ?? GIMHAE, chosenBy: input.chosenBy ?? 'most-submitted' },
    counts: {
      rows: rows.length,
      awarded: count('awarded'),
      failed: count('failed'),
      undetermined: 0
    },
    rows,
    firms: [
      {
        supplierPartyId: '7702',
        label: '(주)남해유통',
        mine: false,
        submitted: 40,
        won: 3,
        above: 20,
        below: 15,
        failed: 2,
        unknown: 0
      },
      {
        supplierPartyId: '7701',
        label: '(주)오뚜기축산',
        mine: true,
        submitted: input.months.length * 4,
        won: input.months.length,
        above: input.months.length * 2,
        below: input.months.length,
        failed: 0,
        unknown: 0
      }
    ]
  };
}
