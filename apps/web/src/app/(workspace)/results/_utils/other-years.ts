/** @module 책임: 공고 표에 올해가 아닌 날짜(`25.11.23`)가 설 수 있는지 판정한다. 그 날짜는 올해 날짜(`11.23`)보다 길어 개찰일 열이 더 넓어야 이름과 겹치지 않는다. */
import type { ResultSpan } from '@/api/account';

/**
 * 고른 기간이 지난해까지 걸치면 다른 해의 줄이 아직 없어도 참이다. 줄만 보면 이어 읽은 쪽에 지난해 공고가 처음 올 때 열이 움직인다. 기간을 바꾼 직후에는 앞 기간의 줄이
 * 남아 있으므로 줄의 날짜도 함께 본다.
 */
export function hasOtherYears(
  { fromMonth }: Pick<ResultSpan, 'fromMonth'>,
  days: readonly string[],
  thisMonth: string
): boolean {
  const thisYear = thisMonth.slice(0, 4);
  return [fromMonth, ...days].some((date) => !date.startsWith(thisYear));
}
