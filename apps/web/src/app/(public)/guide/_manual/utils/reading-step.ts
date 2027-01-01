/** @module 책임: 지금 읽는 사진 번호를 정한다(#1633). 나란히 선 두 장이 함께 보일 때도 번호 고르기에는 하나만 켜야 한다. */

export function readingStep({
  onLine,
  picked,
  before
}: {
  /** 화면의 읽는 높이에 걸친 번호다. */
  readonly onLine: readonly number[];
  /** 마지막으로 누른 번호다. 걸쳐 있는 동안은 옆 사진보다 먼저다. */
  readonly picked: number | null;
  /** 사진 사이의 빈 곳을 지날 때 그대로 둘 번호다. */
  readonly before: number;
}): number {
  if (picked !== null && onLine.includes(picked)) return picked;
  return onLine.length === 0 ? before : Math.min(...onLine);
}
