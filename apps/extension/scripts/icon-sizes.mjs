/**
 * @module 책임: 확장 아이콘 PNG의 크기와 그 안에서 그림이 차지하는 칸을 한 곳에 둔다. 만드는 스크립트(write-icons.mjs)와 manifest
 * 연결(wxt.config.ts)과 시험이 같은 목록을 본다.
 *
 * 128은 크롬 웹 스토어 규격대로 96×96 그림에 둘레 16px 투명 여백을 둔다(https://developer.chrome.com/docs/webstore/images).
 * 같은 파일을 manifest 128과 스토어 등록 아이콘에 함께 쓴다. 작은 크기는 툴바·확장 목록에 들어가므로 여백 없이 꽉 채운다.
 */
export const ICON_SIZES = Object.freeze([
  { size: 16, artwork: 16 },
  { size: 32, artwork: 32 },
  { size: 48, artwork: 48 },
  { size: 128, artwork: 96 },
]);

/** manifest `icons`·`action.default_icon`에 넣는 값이다. 경로는 public/ 기준이다. */
export const MANIFEST_ICONS = Object.freeze(Object.fromEntries(ICON_SIZES.map(({ size }) => [String(size), `icon/${size}.png`])));
