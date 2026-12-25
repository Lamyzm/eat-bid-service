/**
 * @module 책임: 전국 개찰(`/openings`)로 가는 주소를 만든다. 홈의 지도와 머리 찾기가 쓴다(PDR-0040 결정 6). 지역은 공고지역 시도의 숫자 id다(AGENTS 2·6).
 *
 * 이름은 읽는 쪽 parser(`openings/_utils/openings-search.ts`)와 같다. 고르지 않은 값은 화면이 정하므로 주소에서 뺀다.
 */
export type OpeningsRoute = '/openings' | `/openings?${string}`;

export function buildOpeningsRoute(input: {
  /** KST 날짜(`2026-11-23`)다. */
  readonly day?: string | null;
  /** 시도의 코드값 id다. `all`은 전국을 직접 고른 것이다. */
  readonly area?: string | null;
  readonly businessIds?: readonly string[];
}): OpeningsRoute {
  const params = new URLSearchParams();
  if (input.day !== undefined && input.day !== null) params.set('day', input.day);
  if (input.area !== undefined && input.area !== null) params.set('area', input.area);
  if (input.businessIds !== undefined && input.businessIds.length > 0)
    params.set('biz', input.businessIds.join(','));
  const query = params.toString();
  return query === '' ? '/openings' : `/openings?${query}`;
}
