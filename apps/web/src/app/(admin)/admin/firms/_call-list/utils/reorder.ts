/**
 * @module 책임: 담은 업체의 차례를 한 칸씩 옮기고, 고친 차례를 그사이 바뀐 목록에 맞춘다. 지역과 품목이 같은 업체는 늘 이어 서야 하므로 묶음 안에서
 * 옮기고, 묶음의 끝에서는 묶음째 옮긴다. 번호부터 찾을 업체는 늘 뒤에 서므로 그 앞으로 넘기지 않는다(#1689·#1685).
 */
import type { CallFirm } from '@/app/(admin)/admin/firms/_call-firm/utils/present-call-firm';

import { hasPhone, seatBlocks, type SeatBlock } from './present-call-list';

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
  const blocks = seatBlocks(firms);
  const at = blocks.findIndex((block) => block.firms.some((firm) => firm.id === id));
  const block = blocks[at];
  if (block === undefined) return null;
  const flat = (ordered: readonly Pick<SeatBlock, 'firms'>[]) =>
    ordered.flatMap((ordering) => ordering.firms);
  const inside = block.firms.findIndex((firm) => firm.id === id);
  const within = swapped(block.firms, inside, inside + step);
  if (within !== null) return flat(blocks.with(at, { ...block, firms: within }));
  const beside = blocks[at + step];
  if (beside === undefined || hasPhone(beside) !== hasPhone(block)) return null;
  const swappedBlocks = swapped(blocks, at, at + step);
  return swappedBlocks === null ? null : flat(swappedBlocks);
}

/** 옮긴 차례에서 그사이 빠진 업체는 빼고, 새로 담긴 업체는 뒤에 붙인다. */
export function onLatest(
  ordered: readonly string[],
  current: readonly string[]
): readonly string[] {
  return [
    ...ordered.filter((id) => current.includes(id)),
    ...current.filter((id) => !ordered.includes(id))
  ];
}

/** 뺐다 다시 담은 업체를 빼기 전 바로 앞에 있던 업체 뒤에 세운다. 그 업체도 빠졌으면 그보다 앞의 업체를 본다. */
export function putBack(
  id: string,
  before: readonly string[],
  current: readonly string[]
): readonly string[] {
  const others = current.filter((other) => other !== id);
  const ahead = before
    .slice(0, before.indexOf(id))
    .findLast((candidate) => others.includes(candidate));
  return others.toSpliced(ahead === undefined ? 0 : others.indexOf(ahead) + 1, 0, id);
}
