/** @module 책임: 펼친 칸의 id를 싣는 주소 값의 이름과, 지금 주소에 적힌 칸을 읽는 법을 갖는다. 판을 그리지 않는 셸도 이것으로 묻는다. */

/** 한 화면에 판은 하나다. */
export const OPEN_TILE_SEARCH_KEY = 'open';

/** 화면 상태가 아니라 주소를 읽는다. 뒤로 가기 직후에는 화면이 아직 옛 값을 쥐고 있다. */
export function openTileInAddress(): string | null {
  return new URLSearchParams(window.location.search).get(OPEN_TILE_SEARCH_KEY);
}
