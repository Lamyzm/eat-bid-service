/** @module 책임: 품목마다 오늘 새 공고 수를 누르는 단추의 차례와 막대 길이로 바꾼다. 수는 서버가 센 것을 그대로 쓴다. */
import type { NoticeItemFilter, TodayItemCountsRead } from '@/api/intake';

import { itemName } from './present-notices';

export type PickableItem = Exclude<NoticeItemFilter, null>;

export interface ItemOption {
  readonly item: PickableItem;
  readonly name: string;
  readonly count: number;
  /** 가장 많은 단추를 1로 본 막대 길이다. */
  readonly share: number;
}

/** 많은 품목부터이고 `품목 미표시`는 늘 끝이다. 한 공고가 품목 여럿에 걸리면 그 품목마다 센 수라, 더해도 공고 수가 되지 않는다. */
export function itemOptions({
  items,
  unknownItemCount
}: TodayItemCountsRead['itemCounts']): readonly ItemOption[] {
  const rows = [
    ...items.toSorted((left, right) => right.count - left.count),
    { item: 'unknown' as const, count: unknownItemCount }
  ];
  const most = Math.max(1, ...rows.map(({ count }) => count));
  return rows.map(({ item, count }) => ({
    item,
    name: itemName(item),
    count,
    share: count / most
  }));
}
