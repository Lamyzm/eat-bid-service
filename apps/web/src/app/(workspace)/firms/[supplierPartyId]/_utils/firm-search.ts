/**
 * @module 책임: 업체 상세 주소의 화면 안 검색 상태(넣은 공고 표를 학교 하나로 거르기) nuqs parser를 소유한다. 오른쪽 열 `표에서 보기`와 넣은
 * 공고 표가 같은 열쇠를 읽어, 거른 상태가 새로 고침·공유 주소에도 남는다.
 */
import { parseAsString } from 'nuqs/server';

export const firmSearchParsers = {
  /** 넣은 공고 표를 거를 학교의 기관 id다. 없으면 모든 학교다. 보는 범위 칩은 이 값을 싣지 않아 범위를 바꾸면 풀린다. */
  school: parseAsString
};
