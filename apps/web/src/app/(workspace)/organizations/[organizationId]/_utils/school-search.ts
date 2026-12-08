/**
 * @module 책임: 학교 화면 주소의 검색 값(고른 사업장)을 nuqs parser로 읽는다. 이름은 주소를 만드는 `routing/school`과 같다.
 */
import { parseAsString } from 'nuqs/server';

export const schoolSearchParsers = {
  /** 고른 사업장 id다. 결과 화면의 `firm`과 같은 이름이다. */
  firm: parseAsString
};

export interface SchoolSearch {
  readonly firm: string | null;
}
