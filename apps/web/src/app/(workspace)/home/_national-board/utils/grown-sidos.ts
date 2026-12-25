/** @module 책임: 앞 그림보다 소식이 늘어난 시도를 고른다. 줄어든 시도(지난 공고가 빠지거나 날이 바뀜)는 새로 들어온 곳이 아니다. */

interface Counted {
  readonly id: string;
  readonly count: number;
}

export function grownSidos(
  before: readonly Counted[],
  after: readonly Counted[]
): ReadonlySet<string> {
  const counts = new Map(before.map(({ id, count }) => [id, count]));
  return new Set(
    after.filter(({ id, count }) => count > (counts.get(id) ?? 0)).map(({ id }) => id)
  );
}
