/** @module 책임: 날짜순으로 볼 공고를 고르는 창 — 품목 여럿과 몇 건까지 — 을 연다. 건수는 이 학교의 최근 2년 낙찰에서 센다. */
'use client';

import { AUCTION_ITEM_ATOMS } from '@eatbid/contracts/api/v1/auctions';

import { formatCount } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/shared/ui/popover';
import { RadioGroup, RadioGroupChip } from '@/shared/ui/radio-group';

import { PickRow } from '@/app/(workspace)/auctions/[auctionId]/_components/pick-row';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { hasItem, RECENT_COUNT, toggleItem, type ItemPick } from '../utils/past-view';
import { PICK_TRIGGER } from '../utils/pick-trigger';

function pickText(items: readonly ItemPick[]): string {
  const [first, ...rest] = items;
  if (first === undefined) return '전체 품목';
  const name = first === 'unknown' ? '품목 모름' : first;
  return rest.length === 0 ? name : `${name} 외 ${rest.length}개`;
}

export function ItemPicker({
  all,
  items,
  recent,
  onItems,
  onRecent,
  onReset
}: {
  readonly all: readonly Round[];
  readonly items: readonly ItemPick[];
  readonly recent: boolean;
  readonly onItems: (items: readonly ItemPick[]) => void;
  readonly onRecent: (recent: boolean) => void;
  readonly onReset: () => void;
}) {
  const picks: readonly ItemPick[] = [...AUCTION_ITEM_ATOMS, 'unknown'];
  const rows = picks
    .map((item) => ({ item, count: all.filter((round) => hasItem(round, [item])).length }))
    .toSorted((left, right) => right.count - left.count);
  const total = all.filter((round) => hasItem(round, items)).length;
  return (
    <Popover>
      <PopoverTrigger appearance='bare' className={PICK_TRIGGER}>
        {pickText(items)}{' '}
        {recent && total > RECENT_COUNT ? `최근 ${RECENT_COUNT}건` : formatCount(total)}
      </PopoverTrigger>
      <PopoverContent variant='kit' align='center' className='max-h-(--available-height) w-75 p-3'>
        <PopoverTitle className='flex items-baseline gap-2 px-2 pb-1 text-label font-bold text-ink-1'>
          품목 <small className='text-table font-medium text-ink-3'>이 학교 최근 2년 낙찰</small>
        </PopoverTitle>
        <PickRow
          checked={items.length === 0}
          count={formatCount(all.length)}
          onToggle={() => onItems([])}
        >
          전체 품목
        </PickRow>
        {rows.map(({ item, count }) => (
          <PickRow
            key={item}
            checked={items.includes(item)}
            disabled={count === 0 && !items.includes(item)}
            count={formatCount(count)}
            onToggle={() => onItems(toggleItem(items, item))}
          >
            {item === 'unknown' ? '품목 모름' : item}
          </PickRow>
        ))}
        <h4 className='px-2 pt-3 pb-1.5 text-label font-bold text-ink-1'>몇 건까지</h4>
        <div className='flex items-center justify-between gap-2 pl-2'>
          <RadioGroup
            aria-label='몇 건까지'
            value={recent}
            onValueChange={(next) => onRecent(next === true)}
            className='flex w-auto gap-1.5'
          >
            <RadioGroupChip value={true} className='h-9 px-3 text-label'>
              최근 {RECENT_COUNT}건
            </RadioGroupChip>
            <RadioGroupChip value={false} className='h-9 px-3 text-label'>
              전체 {formatCount(total)}
            </RadioGroupChip>
          </RadioGroup>
          <Button variant='ghost' size='md' onClick={onReset}>
            초기화
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
