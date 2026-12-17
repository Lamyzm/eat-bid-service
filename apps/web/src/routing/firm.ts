/**
 * @module 책임: 업체 상세(`/firms/[supplierPartyId]`)와 업체 찾기 결과(`/firms?q=`)로 가는 주소를 만든다. 머리 찾기 판·업체 찾기 표·업체 상세 안
 * 링크가 같은 주소를 쓴다.
 *
 * 주소의 식별자는 업체(`supplier_party`)의 내부 숫자 ID다. 상호는 관측 라벨이라 바뀌고 겹치므로 주소에 넣지 않는다(AGENTS 2). 검색어는 찾는
 * 입력일 뿐이라 query에 둔다.
 */
export type FirmRoute = `/firms/${string}`;
export type FirmSearchRoute = '/firms' | `/firms?${string}`;

/**
 * 업체 상세의 보는 범위다. 비우면 서버가 기본(12달 — 비면 2년, 이 업체가 가장 많이 넣은 묶음)을 고른다 — 다른 화면에서 오는 링크는 범위를 싣지 않는다.
 * `bundle: 'all'`은 묶음을 거르지 않는다. 낙찰 방식은 코드 값의 숫자 id, 하한율은 소수 셋 글자다.
 */
export interface FirmScopeInput {
  readonly period?: '12m' | '24m' | null;
  readonly awardMethod?: string | null;
  readonly floorRate?: string | null;
  readonly bundle?: 'all' | null;
}

export function buildFirmRoute(
  input: { readonly supplierPartyId: string } & FirmScopeInput
): FirmRoute {
  const path = `/firms/${encodeURIComponent(input.supplierPartyId)}` as const;
  const query = new URLSearchParams();
  // 기간을 고른 링크는 12달도 주소에 싣는다 — 비우면 서버가 12달이 빈 업체를 2년으로 넓혀 `지난 1년`을 눌러도 2년이 다시 열린다.
  if (input.period !== undefined && input.period !== null) query.set('period', input.period);
  if (input.bundle === 'all') query.set('bundle', 'all');
  else {
    if (input.awardMethod !== undefined && input.awardMethod !== null)
      query.set('awardMethod', input.awardMethod);
    if (input.floorRate !== undefined && input.floorRate !== null)
      query.set('floorRate', input.floorRate);
  }
  const text = query.toString();
  return text === '' ? path : `${path}?${text}`;
}

/**
 * 검색어가 비면 빈 찾기 화면이다. 앞뒤 공백은 걷는다 — 같은 검색이 두 주소를 갖지 않게 한다. `cursor`는 다음 쪽(앞 쪽 마지막 업체 id)이다 —
 * 다음 쪽은 하루 검색 횟수를 쓰지 않는다.
 */
export function buildFirmSearchRoute(input: {
  readonly q: string;
  readonly cursor?: string | null;
}): FirmSearchRoute {
  const q = input.q.trim();
  if (q === '') return '/firms';
  const query = new URLSearchParams({ q });
  if (input.cursor !== undefined && input.cursor !== null) query.set('cursor', input.cursor);
  return `/firms?${query.toString()}`;
}
