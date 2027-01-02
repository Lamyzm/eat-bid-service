/** @module 책임: 줄 목록을 열쇠마다 묶는다. 받은 순서를 지킨다. 번호표가 읽은 줄을 공고나 업체별로 나눌 때 쓴다. */
export function groupedBy<Item, Key>(items: readonly Item[], keyOf: (item: Item) => Key): ReadonlyMap<Key, readonly Item[]> {
  const found = new Map<Key, Item[]>();
  for (const item of items) {
    const known = found.get(keyOf(item));
    if (known === undefined) found.set(keyOf(item), [item]);
    else known.push(item);
  }
  return found;
}
