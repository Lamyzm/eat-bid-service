/**
 * @module 책임: 넣을 공고 화면으로 가는 주소(고른 참가제한지역, 품목, 마감 날짜)를 만든다. 머리 찾기의 지역과 업체 화면의 `주로 낸 지역`이 그 지역으로,
 * 결과 화면이 고른 품목으로, 홈이 그날 마감하는 공고로 거른 넣을 공고를 연다.
 *
 * 이름은 넣을 공고 화면의 parser(`entities/open-notice/utils/notice-search.ts`의 `area`·`item`·`day`)와 같다. 지역은 참가제한지역 code value의 숫자 id다(AGENTS 2).
 * 홈에서 고른 공고지역은 다른 code scheme이라 넘기지 않는다(AGENTS 6).
 */
export type WorkRoute = '/work' | `/work?${string}`;

export function buildWorkRoute({
  areaIds = [],
  items = [],
  day
}: {
  readonly areaIds?: readonly string[];
  /** 품목 이름이다. */
  readonly items?: readonly string[];
  /** 마감 날짜(YYYY-MM-DD)다. */
  readonly day?: string;
}): WorkRoute {
  const params = new URLSearchParams();
  if (areaIds.length > 0) params.set('area', areaIds.join(','));
  if (items.length > 0) params.set('item', items.join(','));
  if (day !== undefined) params.set('day', day);
  // `URLSearchParams.size`는 지원 하한 Chrome 109에 없다(ADR 0126).
  const query = params.toString();
  return query === '' ? '/work' : `/work?${query}`;
}
