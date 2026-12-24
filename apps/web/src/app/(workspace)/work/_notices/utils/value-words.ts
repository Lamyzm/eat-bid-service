/** @module 책임: 값이 없는 까닭의 글을 상태 사전에서 가져온다. 표와 카드가 같은 말을 쓴다. */
import { customerStateCopy } from '@eatbid/state-words';

export const NO_PASS = customerStateCopy('value.pass-waiting').label ?? '';
/** 어느 공고인지는 줄과 카드의 제목이 말하므로 표지만 쓴다. */
export const NOT_YET = customerStateCopy('value.not-yet', { schoolName: '' }).label ?? '';
/** 값을 내지 않는 공고다. 하한율 88%(`–`)와 다른 사실이다. */
export const NOT_OFFERED = '값 없음';
