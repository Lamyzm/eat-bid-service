/** @module 책임: 공고 id를 한 번에 물을 수 있는 만큼의 묶음으로 나눈다. 서버의 첫 읽기와 브라우저가 같은 묶음을 물어 답을 이어 쓴다. */
export function idPages(
  auctionIds: readonly string[],
  size: number
): readonly (readonly string[])[] {
  const ids = [...new Set(auctionIds)];
  return Array.from({ length: Math.ceil(ids.length / size) }, (_, index) =>
    ids.slice(index * size, (index + 1) * size)
  );
}
