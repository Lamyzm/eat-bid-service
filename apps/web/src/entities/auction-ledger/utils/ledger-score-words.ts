/**
 * @module 책임: 성적(결과 화면 띠·성적 화면)이 eatbid 값 자리에 0건 대신 내는 까닭 표지 말과 지난 공고 값의 이름(`eatbid 추천값`)을 한 곳에 둔다. 두 화면이 같은 까닭을 다른 말로
 * 부르지 않게 한다(ui-words.md 값이 안 뜨는 이유: 이용권 없음·계산 전).
 */
import type { NoValueReason } from './ledger-score';

/**
 * 지난 공고에서 eatbid가 그 공고에 낸 값의 이름이다(2026-12-19 사장님 "eatbid 추천값", #1150). 결과 표 열 머리·공고 상세 개찰 뒤 범례가 이
 * 한 글을 쓴다. 성적은 줄 이름 `eatbid 값`(두 줄 `내 값`·`eatbid 값`)을 그대로 쓴다 — 같은 대상을 화면마다 다른 이름으로 부르지 않게. eaT(조달 시스템)와 헷갈리지 않게 `eatbid`를 붙인다.
 */
export const PAST_VALUE_LABEL = 'eatbid 추천값';

export const SCORE_NO_VALUE_WORD: Readonly<Record<NoValueReason, string>> = {
  'outside-pass': '이용권 없음',
  'not-computed': '계산 전'
};
