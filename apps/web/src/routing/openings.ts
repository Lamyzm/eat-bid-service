/**
 * @module 책임: 전국 개찰(`/openings`)로 가는 주소를 만든다. 홈의 지도와 다시 보기로 들어가는 링크가 쓴다(PDR-0040
 * 결정 6). 지역은 공고지역 시도의 숫자 id다(AGENTS 2·6).
 *
 * 이름은 읽는 쪽 parser(`openings/_utils/openings-search.ts`)와 같다. 고르지 않은 값은 화면이 정하므로 주소에서 뺀다.
 */
export type OpeningsRoute = '/openings' | `/openings?${string}`;

export function buildOpeningsRoute(input: {
  /** KST 날짜(`2026-11-23`)다. */
  readonly day?: string | null;
  /** 시도의 코드값 id다. `all`은 전국을 직접 고른 것이다. */
  readonly area?: string | null;
  /** 지역을 정하지 않고 보내는 공고의 시도다. 전국 공고가 많은 날이면 내 시도 대신 이 시도로 연다. */
  readonly near?: string | null;
  /** `mine`은 내가 넣은 공고만이다. 없으면 모든 공고다. */
  readonly who?: 'all' | 'mine';
  /** 고른 사업장의 id다. 비면 계정의 모든 사업장이다. */
  readonly businessIds?: readonly string[];
  /** 다시 볼 공고의 id다. 그날의 고른 지역에 있는 공고여야 열린다. */
  readonly replay?: string | null;
  /** 처음부터 재생하며 연다. 없으면 결과 장면이다. */
  readonly play?: boolean;
}): OpeningsRoute {
  const params = new URLSearchParams();
  if (input.day !== undefined && input.day !== null) params.set('day', input.day);
  if (input.area !== undefined && input.area !== null) params.set('area', input.area);
  if (input.near !== undefined && input.near !== null) params.set('near', input.near);
  if (input.who === 'mine') params.set('who', input.who);
  if (input.businessIds !== undefined && input.businessIds.length > 0)
    params.set('biz', input.businessIds.join());
  if (input.replay !== undefined && input.replay !== null) {
    params.set('auction', input.replay);
    if (input.play === true) params.set('play', '1');
  }
  const query = params.toString();
  return query === '' ? '/openings' : `/openings?${query}`;
}
