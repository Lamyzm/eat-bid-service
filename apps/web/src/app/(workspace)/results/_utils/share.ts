/** @module 책임: 건수의 몫을 소수 한 자리 %로 적는다. 낙찰률처럼 10% 안팎에서 견주는 비율이라, 10%부터 정수로 줄이는 공용 꼴을 쓰지 않는다. */

/** `7.6%`. 나눌 것이 없으면 `–`다. */
export function shareText(part: number, whole: number): string {
  return whole === 0 ? '–' : `${((part / whole) * 100).toFixed(1)}%`;
}
