/**
 * @module 책임: 공고 지도 화면 안에서 바꾸는 주소 상태 — 보고 있는 칸 지도(`map`: 시도 전체 코드 id 또는 `all`)와 고른 칸(`area`: 참가제한지역
 * id) — 의 이름과 parser를 소유한다. 서버 loader(첫 업체 표 미리 읽기)와 브라우저 hook이 같은 parser를 읽는다.
 */
import { parseAsString } from 'nuqs/server';

export const mapSearchParsers = {
  map: parseAsString,
  area: parseAsString
};
