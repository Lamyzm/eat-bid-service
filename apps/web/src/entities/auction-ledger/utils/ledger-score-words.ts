/**
 * @module 책임: 성적(결과 화면 띠·성적 화면)이 eatbid 값 자리에 0건 대신 내는 까닭 표지 말을 한 곳에 둔다. 두 화면이 같은 까닭을 다른 말로
 * 부르지 않게 한다(ui-words.md 값이 안 뜨는 이유: 이용권 없음·계산 전).
 */
import type { NoValueReason } from './ledger-score';

export const SCORE_NO_VALUE_WORD: Readonly<Record<NoValueReason, string>> = {
  'outside-pass': '이용권 없음',
  'not-computed': '계산 전'
};
