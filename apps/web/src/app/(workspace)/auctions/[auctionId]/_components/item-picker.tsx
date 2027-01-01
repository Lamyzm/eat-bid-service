/** @module 책임: 이 학교 공고를 품목 여럿으로 거르는 창을 연다. 품목마다의 건수는 부르는 칸이 센 것이다. */
'use client';

import type { ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/shared/ui/popover';

import {
  ITEM_PICKS,
  itemPickName,
  itemPicksText,
  toggleItem,
  type ItemPick
} from '../_utils/item-pick';
import { PICK_TRIGGER } from '../_utils/pick-trigger';
import { PickRow } from './pick-row';

export function ItemPicker({
  countOf,
  items,
  amount,
  note,
  isEmptyPickable = false,
  className,
  onItems,
  onReset,
  children
}: {
  /** 품목마다의 공고 수다. null은 전체 품목이다. */
  readonly countOf: (item: ItemPick | null) => number;
  readonly items: readonly ItemPick[];
  /** 단추에서 품목 뒤에 서는 건수다(`최근 12건`). */
  readonly amount: string;
  /** 무엇을 센 건수인지다(`이 학교 최근 2년 낙찰`). */
  readonly note: string;
  /** 센 기간보다 넓게 보는 칸이 켠다. 센 기간에는 없어도 그 밖에는 있을 수 있어 0건인 품목도 고른다. */
  readonly isEmptyPickable?: boolean;
  readonly className?: string;
  readonly onItems: (items: readonly ItemPick[]) => void;
  readonly onReset: () => void;
  /** 품목 아래에 더 고를 것이다. */
  readonly children?: ReactNode;
}) {
  const rows = ITEM_PICKS.map((item) => ({
    item,
    count: countOf(item)
  })).toSorted((left, right) => right.count - left.count);
  return (
    <Popover>
      <PopoverTrigger appearance='bare' className={cn(PICK_TRIGGER, className)}>
        {itemPicksText(items)} {amount}
      </PopoverTrigger>
      <PopoverContent variant='kit' align='center' className='max-h-(--available-height) w-75 p-3'>
        <PopoverTitle className='flex items-baseline gap-2 px-2 pb-1 text-label font-bold text-ink-1'>
          품목 <small className='text-table font-medium text-ink-3'>{note}</small>
        </PopoverTitle>
        <PickRow
          checked={items.length === 0}
          count={formatCount(countOf(null))}
          onToggle={() => onItems([])}
        >
          전체 품목
        </PickRow>
        {rows.map(({ item, count }) => (
          <PickRow
            key={item}
            checked={items.includes(item)}
            disabled={count === 0 && !isEmptyPickable && !items.includes(item)}
            count={formatCount(count)}
            onToggle={() => onItems(toggleItem(items, item))}
          >
            {itemPickName(item)}
          </PickRow>
        ))}
        {children}
        <div className='flex justify-end pt-1'>
          <Button variant='ghost' size='md' onClick={onReset}>
            초기화
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
