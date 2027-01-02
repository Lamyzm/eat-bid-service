/**
 * @module 책임: 업체 한 곳의 12달 합계를 화면의 글과 견줌으로 바꾼다. 세는 기간의 이름, 평균과 나란히 그려도 되는지, 하한미달의 몫과 추천이 나오는 공고의 비율이
 * 전화할 곳, 업체 찾기, 업체 한 곳에서 어긋나지 않게 한다(#1689·#1696).
 */
import type { OperatorFirmListV1Response, OperatorListedFirm } from '@/api/operator';

/** 명단에서 상호를 읽지 못한 업체를 부르는 말이다. */
export const UNNAMED_FIRM = '이름 없는 업체';

export type CountedPeriod = NonNullable<OperatorFirmListV1Response['period']>;

/** 한 해를 꽉 채우면 `2026년`이고, 달마다 밀려 두 해에 걸치면 `12달`이다. */
export function periodName(period: CountedPeriod): string {
  const year = period.fromKst.slice(0, 4);
  return period.fromKst === `${year}-01-01` && period.throughKst === `${year}-12-31`
    ? `${year}년`
    : '12달';
}

/**
 * 낙찰을 참여 업체 평균과 나란히 그려도 되는지다. 높은 투찰 때문에 적어 보일 뿐이거나 아직 가를 수 없는 업체는 평균을 글로만 적는다. 기준을 정하지 않았으면
 * 가른 적이 없으므로 모두 나란히 그린다.
 */
export function comparesToAverage(firm: OperatorListedFirm): boolean {
  return firm.standing === null || firm.standing.awardedPercentOfAverage !== null;
}

/** 넣은 공고 가운데 하한 미달인 몫이다. 넣은 공고가 없으면 null이다. */
export function belowFloorShare(firm: OperatorListedFirm): number | null {
  return firm.bidCount === 0 ? null : firm.belowFloorCount / firm.bidCount;
}

/**
 * 넣은 공고 가운데 eatbid 추천을 받을 수 있는 공고의 비율(%)이다. 아직 세지 않았거나 하한율을 아는 공고가 없으면 null이다. 소수점 아래는 버린다.
 * 반올림하면 `N% 미만`이라 빠진 업체가 N%로 보인다.
 */
export function recommendablePercent({
  bidCount,
  recommendableBids
}: OperatorListedFirm): number | null {
  const counted = recommendableBids ?? null;
  if (counted === null) return null;
  const known = bidCount - counted.unknownFloorBidCount;
  return known === 0 ? null : Math.floor((counted.bidCount * 100) / known);
}
