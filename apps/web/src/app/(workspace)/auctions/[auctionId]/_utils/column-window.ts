/** @module 책임: 옆으로 넘기는 그림이 처음 설 때 어느 열까지 보일지 정한다. */

/** 보이는 마지막 열의 차례다. 최근 끝에서 시작하되, 고른 열이 거기서 안 보이면 그 열이 가운데쯤 오게 한다. */
export function startingLast({
  count,
  fit,
  active
}: {
  readonly count: number;
  /** 한 번에 보이는 열의 수다. */
  readonly fit: number;
  readonly active: number;
}): number {
  if (active >= count - fit) return count;
  return Math.max(fit, active + 1 + Math.floor(fit / 2));
}
