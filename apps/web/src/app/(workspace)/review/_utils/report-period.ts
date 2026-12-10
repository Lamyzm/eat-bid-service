/**
 * @module 책임: 성적 화면이 쓰는 기간 말("9월부터 11월")과, 넣은 공고에 eatbid 값이 없을 때의 까닭(이용권 없음·계산 전)을 정한다. 위
 * 석 달 칸과 달별 추이가 같은 말을 쓰게 한 곳에 둔다.
 */
import type { Temporal } from '@eatbid/domain';

/** 두 달 사이를 "9월부터 11월" 꼴로 쓴다. 해가 다르면 둘 다에, `withYear`이면 앞에 해를 붙인다. */
export function rangeTextOf(
  first: Temporal.PlainYearMonth,
  last: Temporal.PlainYearMonth,
  withYear: boolean
): string {
  if (first.year !== last.year)
    return `${first.year}년 ${first.month}월부터 ${last.year}년 ${last.month}월`;
  const head = withYear ? `${first.year}년 ` : '';
  return first.month === last.month
    ? `${head}${first.month}월`
    : `${head}${first.month}월부터 ${last.month}월`;
}

// 값이 없던 까닭의 규칙은 띠와 위 칸이 함께 쓰는 장부 규칙이 소유한다. 이 화면의 옛 import 자리를 지키려고 다시 내보낸다.
export { noValueOf, type NoValueReason } from '@/entities/auction-ledger/utils/ledger-score';

// 까닭 표지 말은 결과 화면 띠와 함께 쓰는 표가 소유한다.
export { SCORE_NO_VALUE_WORD as NO_VALUE_WORD } from '@/entities/auction-ledger/utils/ledger-score-words';
