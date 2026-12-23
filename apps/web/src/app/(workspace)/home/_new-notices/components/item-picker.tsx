/** @module 책임: 품목마다 오늘 공고 수를 막대 단추로 그린다. 자리가 높으면 세로로 쌓은 막대, 낮으면 줄을 바꾸는 단추다(`item-picker.css`). 고른 품목을 다시 누르면 풀린다. */
'use client';

import type { NoticeItemFilter } from '@/api/intake';
import { groupDigits } from '@/shared/lib/number-format';
import { ReadFailure } from '@/shared/ui/empty-state';
import { FlowText } from '@/shared/ui/flow-number';
import { RowFill } from '@/shared/ui/grow-bar';
import { PickedMark, useMarkTrail, type MarkTrail } from '@/shared/ui/picked-mark';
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
  const mark = useMarkTrail();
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
              mark={option.item === picked ? mark : null}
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
  mark,
  disabled
}: {
  readonly option: ItemOption;
  /** 고른 품목의 테두리가 품목 사이를 미끄러질 때 이어받는 앞자리다. 고르지 않은 품목은 null이다. */
  readonly mark: MarkTrail | null;
  readonly disabled: boolean;
}) {
  return (
    <ToggleGroupItem
      data-slot='item-option'
      value={item}
      disabled={disabled}
      className='pressable relative isolate aria-pressed:z-1 cursor-pointer justify-between gap-2 overflow-hidden rounded-nav bg-tile-line/60 px-3 text-control text-ink-1 tabular-nums hover:bg-tile-line hover:text-ink-1 focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-60 aria-pressed:bg-tile-line/60'
    >
      <span aria-hidden data-slot='item-share' className='absolute inset-0 -z-1'>
        <RowFill share={share} className='rounded-nav bg-tile-track/70' />
      </span>
      {mark === null ? null : (
        <PickedMark trail={mark} className='rounded-[inherit] inset-ring-2 inset-ring-ink-1' />
      )}
      <span className='font-semibold'>{name}</span>
      <span className='font-bold'>
        <FlowText>{groupDigits(count)}</FlowText>
        <span className='sr-only'>건</span>
      </span>
    </ToggleGroupItem>
  );
}
