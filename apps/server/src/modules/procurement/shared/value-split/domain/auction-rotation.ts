/**
 * @module 책임: 사업장 목록을 공고 번호로 정한 만큼 돌리는 규칙을 소유한다. 앞 번호를 공고마다 돌아가며 주는 데 쓴다(ADR 0142 결정 4, ADR 0148 결정 5).
 */

/** 목록을 공고 번호로 정한 만큼 돌린다. 같은 공고와 같은 목록이면 늘 같은 순서다. */
export function rotatedByAuction<Item>(items: readonly Item[], auctionAttemptId: bigint): readonly Item[] {
  if (items.length === 0) return [];
  const start = spread(auctionAttemptId) % items.length;
  return [...items.slice(start), ...items.slice(0, start)];
}

/** 공고 번호를 흩는 FNV-1a다. 번호를 그대로 나누면 같은 날 잇달아 올라온 공고의 순서가 규칙적으로 이어진다. */
function spread(auctionAttemptId: bigint): number {
  let hash = 0x811c9dc5;
  for (const character of auctionAttemptId.toString(10)) {
    hash = Math.imul(hash ^ character.charCodeAt(0), 0x01000193) >>> 0;
  }
  // 아래 비트만 쓰면 나머지가 치우친다. 위 비트를 섞어 내린다.
  return (hash ^ (hash >>> 15)) >>> 0;
}
