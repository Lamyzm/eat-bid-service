/** @module 책임: 품목마다 오늘 공고 수를 막대 단추로 그린다. 자리가 높으면 세로로 쌓은 막대, 낮으면 줄을 바꾸는 단추다(`item-picker.css`). 고른 품목을 다시 누르면 풀린다. */
'use client';

import type { NoticeItemFilter } from '@/api/intake';
import { cn } from '@/shared/lib/cn';
import { groupDigits } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { ReadFailure } from '@/shared/ui/empty-state';
import { Skeleton } from '@/shared/ui/skeleton';

import { useItemCounts } from '../hooks/use-new-notices';
import { itemOptions, type ItemOption } from '../utils/item-options';
import './item-picker.css';

export function ItemPicker({
  picked,
  onPick
}: {
  readonly picked: NoticeItemFilter;
  readonly onPick: (item: NoticeItemFilter) => void;
}) {
  const state = useItemCounts();
  switch (state.kind) {
    case 'pending':
      return (
        <div data-slot='item-picker' aria-busy='true'>
          {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((row) => (
            <Skeleton key={row} data-slot='item-option' className='w-24 rounded-nav' />
          ))}
        </div>
      );
    case 'failed':
      return <ReadFailure subject='품목별 건수' onRetry={state.retry} />;
    case 'ready':
      return (
        <div data-slot='item-picker' role='group' aria-label='품목 고르기'>
          {itemOptions(state.value.itemCounts).map((option) => (
            <ItemButton
              key={option.item}
              option={option}
              picked={option.item === picked}
              onPick={() => onPick(option.item === picked ? null : option.item)}
            />
          ))}
        </div>
      );
  }
}

function ItemButton({
  option: { name, count, share },
  picked,
  onPick
}: {
  readonly option: ItemOption;
  readonly picked: boolean;
  readonly onPick: () => void;
}) {
  return (
    <Button
      variant='ghost'
      data-slot='item-option'
      aria-pressed={picked}
      disabled={count === 0 && !picked}
      onClick={onPick}
      className={cn(
        'relative isolate justify-between gap-2 overflow-hidden rounded-nav bg-tile-line/60 px-3 text-control text-ink-1 tabular-nums disabled:opacity-60',
        picked && 'outline-2 -outline-offset-2 outline-ink-1 outline-solid'
      )}
    >
      <span
        aria-hidden
        data-slot='item-share'
        className='absolute inset-y-0 left-0 -z-1 rounded-nav bg-tile-track/70'
        style={{ width: `${share * 100}%` }}
      />
      <span className='font-semibold'>{name}</span>
      <span className='font-bold'>
        {groupDigits(count)}
        <span className='sr-only'>건</span>
      </span>
    </Button>
  );
}
