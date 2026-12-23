/** @module 책임: 품목마다 오늘 공고 수를 막대 단추로 그린다. 자리가 높으면 세로로 쌓은 막대, 낮으면 줄을 바꾸는 단추다(`item-picker.css`). 고른 품목을 다시 누르면 풀린다. */
'use client';

import type { NoticeItemFilter } from '@/api/intake';
import { groupDigits } from '@/shared/lib/number-format';
import { ReadFailure } from '@/shared/ui/empty-state';
import { Skeleton } from '@/shared/ui/skeleton';
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group';

import { useItemCounts } from '../hooks/use-recent-notices';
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
    case 'ready': {
      const options = itemOptions(state.value.itemCounts);
      return (
        <ToggleGroup
          data-slot='item-picker'
          orientation='vertical'
          aria-label='품목 고르기'
          value={picked === null ? [] : [picked]}
          onValueChange={([next]) =>
            onPick(options.find(({ item }) => item === next)?.item ?? null)
          }
        >
          {options.map((option) => (
            <ItemButton
              key={option.item}
              option={option}
              disabled={option.count === 0 && option.item !== picked}
            />
          ))}
        </ToggleGroup>
      );
    }
  }
}

function ItemButton({
  option: { item, name, count, share },
  disabled
}: {
  readonly option: ItemOption;
  readonly disabled: boolean;
}) {
  return (
    <ToggleGroupItem
      data-slot='item-option'
      value={item}
      disabled={disabled}
      className='pressable relative isolate cursor-pointer justify-between gap-2 overflow-hidden rounded-nav bg-tile-line/60 px-3 text-control text-ink-1 tabular-nums hover:bg-tile-line hover:text-ink-1 focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-60 aria-pressed:bg-tile-line/60 aria-pressed:outline-2 aria-pressed:-outline-offset-2 aria-pressed:outline-ink-1 aria-pressed:outline-solid'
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
    </ToggleGroupItem>
  );
}
