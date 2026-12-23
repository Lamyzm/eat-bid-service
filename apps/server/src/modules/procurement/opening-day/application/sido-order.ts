/** @module 책임: 개찰 하루와 개찰일 목록이 시도별 건수를 늘어놓는 순서 하나를 소유한다. */

interface SidoCount {
  readonly sidoCodeValueId: bigint | null;
  readonly count: number;
}

/**
 * 공고가 많은 시도부터 놓는다. 같으면 코드 값 id 순이고 시도를 모르는 묶음이 마지막이다. 같은 사실이 늘 같은 순서여야 하루 응답의 ETag가 맞는다.
 */
export function bySidoCount(left: SidoCount, right: SidoCount): number {
  if (left.sidoCodeValueId === null) return right.sidoCodeValueId === null ? 0 : 1;
  if (right.sidoCodeValueId === null) return -1;
  return right.count - left.count || (left.sidoCodeValueId < right.sidoCodeValueId ? -1 : 1);
}
