// `내 지역 최근 낙찰` 표시 시험과 브라우저 fixture 서버가 함께 쓰는 합성 낙찰 표본이다. 숫자·업체 이름은 합성 값이며 실측이 아니다.
// "지금"은 넣을 공고 표본과 같은 날(2026-12-14 월) 11:20이다.
import type { MyAreaAwardRowWire, MyAreaAwardsV1Response } from '@eatbid/contracts/api/v1/me';
import { Temporal } from '@eatbid/domain';

function kst(date: string, time: string): string {
  return Temporal.PlainDateTime.from(`${date}T${time}`)
    .toZonedDateTime('Asia/Seoul')
    .toInstant()
    .toString();
}

const RESULTS_TODAY = '2026-12-14';
const RESULTS_NOW = kst(RESULTS_TODAY, '11:20');
const RESULTS_BUILD_ID = '7301';
/** 내 지역 최근 30일 낙찰 표본에서 참가제한지역이 옛 코드뿐인 사업장과 지역 미정 사업장이다. */
const RESULTS_LEGACY_AREA_BUSINESS = '109';
const RESULTS_UNSET_AREA_BUSINESS = '110';

const pct = (value: string) => ({ value, unit: 'percentage-points' as const });

const SCHOOLS = [
  '봉명중학교',
  '김해율산초등학교',
  '김해구산중학교',
  '김해여자중학교',
  '김해봉황초등학교',
  '김해신명초등학교',
  '김해활천초등학교',
  '삼정중학교',
  '내덕중학교',
  '대청초등학교',
  '장유고등학교',
  '수남중학교',
  '주동유치원',
  '장유중학교',
  '내동초등학교',
  '양산웅상중학교',
  '양산물금고등학교'
] as const;

const FIRMS = ['가온축산(주)', '나래푸드', '다솜유통', '라온식품', '마루미트', '바른축산'] as const;

/** 2026-12-14부터 거꾸로 `days`일(주말 빼고)의 개찰 날이다. */
function openDays(days: number): readonly string[] {
  const start = Temporal.PlainDate.from(RESULTS_TODAY);
  return Array.from({ length: days }, (_unused, index) => start.subtract({ days: index }))
    .filter((day) => day.dayOfWeek < 6)
    .map((day) => day.toString());
}

const GIMHAE = {
  codeValueId: '4901',
  code: '15653',
  scheme: 'eat:eligibility-area',
  label: '경남 김해시'
};
const YANGSAN = {
  codeValueId: '4903',
  code: '15655',
  scheme: 'eat:eligibility-area',
  label: '경남 양산시'
};

const GWANGJU_ALL = {
  codeValueId: '4801',
  code: '15100',
  scheme: 'eat:eligibility-area',
  label: '광주 전체'
};
const JEONNAM_ALL = {
  codeValueId: '4802',
  code: '15200',
  scheme: 'eat:eligibility-area',
  label: '전남 전체'
};

/** 지난 30일(주말 빼고) 날마다 여덟 공고의 내 지역 낙찰 줄이다. 낙찰 업체 이름은 실명 자리의 합성 이름이다. */
function myAreaAwardRows(): readonly MyAreaAwardRowWire[] {
  let seq = 0;
  return openDays(30).flatMap((day, dayIndex) =>
    ['09:30', '10:00', '10:00', '10:00', '11:00', '11:00', '13:00', '14:00']
      .filter((time) => day !== RESULTS_TODAY || time < '11:00')
      .map((time, index) => {
        seq += 1;
        return {
          auctionId: String(800_000 + dayIndex * 100 + index),
          openedAt: kst(day, time),
          organization: {
            organizationId: String(600 + (seq % SCHOOLS.length)),
            label: SCHOOLS[(seq + 3) % SCHOOLS.length] ?? '학교'
          },
          displayBidNo: `E2612${String(800_000 + dayIndex * 100 + index).slice(-6)}-0`,
          title: '축산물 구매',
          eligibilityAreas:
            seq % 3 === 0 ? [YANGSAN] : seq % 5 === 0 ? [GIMHAE, YANGSAN] : [GIMHAE],
          winner:
            seq % 11 === 0
              ? null
              : {
                  supplierPartyId: String(4300 + (seq % FIRMS.length)),
                  name: FIRMS[seq % FIRMS.length] ?? '업체'
                },
          participantCount: 30 + (seq % 60),
          awardedRate: pct(`89.${String(300 + (seq % 9) * 41).padStart(3, '0')}0`)
        };
      })
  );
}

export function myAreaAwardsResponse(input: {
  readonly businessIds: readonly string[];
  readonly cursor: string | null;
}): MyAreaAwardsV1Response {
  const only = input.businessIds.length === 1 ? input.businessIds[0] : undefined;
  if (only === RESULTS_LEGACY_AREA_BUSINESS || only === RESULTS_UNSET_AREA_BUSINESS)
    return {
      period: { fromDate: '2026-11-15', throughDate: RESULTS_TODAY },
      businesses: [
        {
          businessId: only,
          areaSource: only === RESULTS_UNSET_AREA_BUSINESS ? 'unset' : 'past-bids'
        }
      ],
      areas:
        only === RESULTS_LEGACY_AREA_BUSINESS
          ? [
              { area: GWANGJU_ALL, inUse: false },
              { area: JEONNAM_ALL, inUse: false }
            ]
          : [],
      total: 0,
      rows: [],
      nextCursor: null,
      meta: {
        asOf: RESULTS_NOW,
        calculationVersion: 'area-awards-1',
        roundSummaryBuildId: RESULTS_BUILD_ID
      }
    };
  const all = myAreaAwardRows();
  const start =
    input.cursor === null ? 0 : all.findIndex((row) => row.auctionId === input.cursor) + 1;
  const rows = all.slice(start, start + 30);
  return {
    period: { fromDate: '2026-11-15', throughDate: RESULTS_TODAY },
    businesses: input.businessIds.map((businessId) => ({ businessId, areaSource: 'past-bids' })),
    areas: [
      { area: GIMHAE, inUse: true },
      { area: YANGSAN, inUse: true }
    ],
    total: all.length,
    rows: [...rows],
    nextCursor: start + 30 < all.length ? (rows.at(-1)?.auctionId ?? null) : null,
    meta: {
      asOf: RESULTS_NOW,
      calculationVersion: 'area-awards-1',
      roundSummaryBuildId: RESULTS_BUILD_ID
    }
  };
}
