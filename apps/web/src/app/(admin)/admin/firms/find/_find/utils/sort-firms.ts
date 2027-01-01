/** @module 책임: 업체 줄을 고른 순서로 세운다. 값을 모르는 업체는 어느 방향이든 맨 뒤이고, 값이 같으면 투찰이 많은 업체가 먼저다(#1676). */
import {
  belowFloorShare,
  recommendablePercent
} from '@/app/(admin)/admin/firms/_listed-firm/utils/listed-firm';
import type { FirmSort, FirmSortKey } from '@/app/(admin)/admin/firms/find/_utils/firm-list-search';

import type { FirmRow } from './firm-rows';

type Value = number | bigint | string | null;

const VALUE: Record<FirmSortKey, (row: FirmRow) => Value> = {
  share: ({ percent }) => percent,
  bids: ({ firm }) => firm.bidCount,
  recommendable: ({ firm }) => recommendablePercent(firm),
  awarded: ({ firm }) => firm.awardedCount,
  average: ({ firm }) => Number(firm.averageAwardCount),
  next: ({ firm }) => firm.nextRankCount,
  below: ({ firm }) => belowFloorShare(firm),
  amount: ({ firm }) =>
    firm.awardedAmount === null ? null : BigInt(firm.awardedAmount.amount.split('.')[0] ?? '0'),
  last: ({ firm }) => firm.lastOpenedOn,
  name: ({ firm }) => firm.supplierLabel,
  place: ({ placeText }) => placeText,
  'last-contact': ({ contact }) => contact?.lastOn ?? null,
  'next-contact': ({ contact }) => contact?.nextOn ?? null
};

const korean = new Intl.Collator('ko');

function compare(left: NonNullable<Value>, right: NonNullable<Value>): number {
  if (typeof left === 'string' && typeof right === 'string') return korean.compare(left, right);
  return left < right ? -1 : left > right ? 1 : 0;
}

export function sortFirms(rows: readonly FirmRow[], sort: FirmSort): readonly FirmRow[] {
  const value = VALUE[sort.key];
  const direction = sort.descending ? -1 : 1;
  return rows
    .map((row) => ({ row, value: value(row) }))
    .toSorted((left, right) => {
      if (left.value !== null && right.value !== null) {
        const order = compare(left.value, right.value) * direction;
        if (order !== 0) return order;
      } else if (left.value !== right.value) {
        return left.value === null ? 1 : -1;
      }
      return right.row.firm.bidCount - left.row.firm.bidCount;
    })
    .map(({ row }) => row);
}
