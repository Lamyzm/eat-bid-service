/** @module 책임: 지금 읽는 사진 번호를 정한다(#1633). 나란히 선 두 장이 함께 보일 때도 번호 고르기에는 하나만 켜야 한다. */

/** 주소의 `#5`가 가리키는 번호다. 번호가 아니거나 없는 번호면 null이다. */
export function stepOfHash(hash: string, last: number): number | null {
  const no = /^#([1-9]\d*)$/.exec(hash)?.[1];
  return no !== undefined && Number(no) <= last ? Number(no) : null;
}

export function readingStep({
  onLine,
  picked,
  before,
  end
}: {
  /** 화면의 읽는 높이에 걸친 번호다. */
  readonly onLine: readonly number[];
  /** 마지막으로 누른 번호다. 걸쳐 있는 동안은 옆 사진보다 먼저다. */
  readonly picked: number | null;
  /** 사진 사이의 빈 곳을 지날 때 그대로 둘 번호다. */
  readonly before: number;
  /** 사진이 모두 위로 지나가고 설명서 끝 칸을 읽을 때의 마지막 번호다. 아직 끝이 아니면 null이다. */
  readonly end: number | null;
}): number {
  if (picked !== null && onLine.includes(picked)) return picked;
  return onLine.length === 0 ? (end ?? before) : Math.min(...onLine);
}
