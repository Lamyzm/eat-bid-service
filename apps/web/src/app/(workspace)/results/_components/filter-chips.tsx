/** @module 책임: 목록을 좁히는 칩 줄이다. 칩마다 해당하는 공고 수를 적고, 고른 칩은 검은 바탕이다. */
'use client';

import { cn } from '@/shared/lib/cn';
import { groupDigits } from '@/shared/lib/number-format';
import { Skeleton } from '@/shared/ui/skeleton';
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group';

export interface FilterChip<Value extends string> {
  readonly value: Value;
  readonly label: string;
  /** 셀 수 없으면 null이다. */
  readonly count: number | null;
}

export function FilterChips<Value extends string>({
  label,
  chips,
  value,
  onPick,
  isCounting,
  className
}: {
  readonly label: string;
  readonly chips: readonly FilterChip<Value>[];
  readonly value: Value;
  readonly onPick: (value: Value) => void;
  /** 새 조건의 수를 받는 동안 참이다. 수의 자리를 막대로 지켜 칩이 줄을 옮기지 않는다. */
  readonly isCounting: boolean;
  readonly className?: string;
}) {
  return (
    <ToggleGroup
      aria-label={label}
      spacing={1.5}
      value={[value]}
      onValueChange={(next) => {
        const picked = chips.find((chip) => chip.value === next[0]);
        if (picked !== undefined) onPick(picked.value);
      }}
      className={cn('flex-wrap', className)}
    >
      {chips.map((chip) => (
        <ToggleGroupItem
          key={chip.value}
          value={chip.value}
          className='h-8 cursor-pointer gap-1.5 rounded-cta bg-press px-3 text-label font-bold text-ink-2 hover:bg-press hover:text-ink-1 aria-pressed:bg-ink-1 aria-pressed:text-panel aria-pressed:hover:bg-ink-2 max-lg:h-10'
        >
          {chip.label}
          {isCounting ? (
            <Skeleton className='h-3 w-7 bg-line' />
          ) : (
            <span className='tabular-nums'>
              {chip.count === null ? '' : groupDigits(chip.count)}
            </span>
          )}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
