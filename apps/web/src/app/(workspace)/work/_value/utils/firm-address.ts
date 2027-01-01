/** @module 책임: 사업장별 목록에서 고른 사업장을 싣는 주소 값의 이름과, 지금 주소에 적힌 사업장을 읽는 법을 갖는다. 열린 칸 안에서만 뜻이 있다. */

export const FIRM_SEARCH_KEY = 'only';

/** 화면 상태가 아니라 주소를 읽는다. 뒤로 가기 직후에는 화면이 아직 옛 값을 쥐고 있다. */
export function firmInAddress(): string | null {
  return new URLSearchParams(window.location.search).get(FIRM_SEARCH_KEY);
}
