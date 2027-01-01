/**
 * @module 책임: 담은 업체의 차례를 한 칸씩 옮긴다. 지역과 품목이 같은 업체는 늘 이어 서야 하므로 묶음 안에서 옮기고, 묶음의 끝에서는 묶음째 옮긴다(#1689).
 */
import { seatBlocks, type CallFirm } from './present-call-list';

export type Direction = 'up' | 'down';

function swapped<Item>(items: readonly Item[], at: number, to: number): readonly Item[] | null {
  const moving = items[at];
  const other = items[to];
  if (moving === undefined || other === undefined) return null;
  return items.with(at, other).with(to, moving);
}

/** 더 옮길 곳이 없으면 null이다. */
export function moved(
  firms: readonly CallFirm[],
  id: string,
  direction: Direction
): readonly CallFirm[] | null {
  const step = direction === 'up' ? -1 : 1;
  const blocks = seatBlocks(firms).map((block) => block.firms);
  const at = blocks.findIndex((block) => block.some((firm) => firm.id === id));
  const block = blocks[at];
  if (block === undefined) return null;
  const inside = block.findIndex((firm) => firm.id === id);
  const within = swapped(block, inside, inside + step);
  if (within !== null) return blocks.with(at, within).flat();
  return swapped(blocks, at, at + step)?.flat() ?? null;
}

/** 옮기는 사이 다시 읽은 목록에 옮긴 차례를 입힌다. 그사이 담긴 업체는 뒤에 서고, 빠진 업체는 없어진다. */
export function inOrder(firms: readonly CallFirm[], ids: readonly string[]): readonly CallFirm[] {
  const place = new Map(ids.map((id, index) => [id, index]));
  const last = ids.length;
  return firms.toSorted(
    (left, right) => (place.get(left.id) ?? last) - (place.get(right.id) ?? last)
  );
}
