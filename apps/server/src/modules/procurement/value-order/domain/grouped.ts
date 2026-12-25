/** @module 책임: 값 배정 줄을 열쇠마다 묶는 함수 하나를 소유한다. TypeScript 대상 라이브러리에 `Map.groupBy`가 없어 이 기능 안에 둔다. */

/** 열쇠가 처음 나온 순서와 줄의 순서를 지킨다. 묶음은 비어 있지 않다. */
export function groupedBy<Row, Key>(rows: readonly Row[], keyOf: (row: Row) => Key): ReadonlyMap<Key, readonly [Row, ...Row[]]> {
  const groups = new Map<Key, [Row, ...Row[]]>();
  for (const row of rows) {
    const key = keyOf(row);
    const group = groups.get(key);
    if (group === undefined) groups.set(key, [row]);
    else group.push(row);
  }
  return groups;
}
