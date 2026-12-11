/**
 * @module 책임: 머리 검색의 모두 보기 화면(`/search`)으로 가는 주소(검색어·종류)를 만든다. 팔레트의 모두 보기 줄과 화면의 탭이 같은 주소를 쓴다.
 *
 * 읽는 쪽(검색 화면의 nuqs parser)과 이름이 어긋나지 않는지는 그 segment의 시험이 이 함수의 결과를 되읽어 확인한다.
 */
export type SearchRoute = '/search' | `/search?${string}`;

export type SearchRouteKind = 'organization' | 'area' | 'auction';

export interface SearchRouteInput {
  readonly q: string;
  /** 고른 탭이다. 학교가 기본 탭이라 주소에서 뺀다 — 같은 화면이 두 주소를 갖지 않게 한다. */
  readonly kind?: SearchRouteKind;
}

export function buildSearchRoute(input: SearchRouteInput): SearchRoute {
  const query = new URLSearchParams();
  const q = input.q.trim();
  if (q !== '') query.set('q', q);
  if (input.kind !== undefined && input.kind !== 'organization') query.set('kind', input.kind);
  const text = query.toString();
  return text === '' ? '/search' : `/search?${text}`;
}
