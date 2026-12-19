/**
 * @module 책임: 결과 칩 줄(전체·낙찰·하한 위·하한미달·유찰·결과 모름·명단 나오기 전·개찰 전)에서 하나를 고르게 하고, 0건 칩은 막는다.
 */
'use client';

import type { MyLedgerResultFilter } from '@/api/account';

import { RadioGroup, RadioGroupChip } from '@/shared/ui/radio-group';

import type { ResultChipView } from '../utils/present-mine-head';

export function ResultChips({
  chips,
  value,
  onChange
}: {
  readonly chips: readonly ResultChipView[];
  readonly value: MyLedgerResultFilter | null;
  readonly onChange: (value: MyLedgerResultFilter | null) => void;
}) {
  return (
    <RadioGroup
      aria-label='결과로 거르기'
      value={value ?? 'all'}
      onValueChange={(next) => {
        const picked = chips.find((chip) => chip.value === next);
        if (picked !== undefined) onChange(picked.value === 'all' ? null : picked.value);
      }}
      className='flex w-auto flex-wrap gap-1.5'
    >
      {chips.map((chip) => (
        <RadioGroupChip
          key={chip.value}
          value={chip.value}
          // 누르면 목록이 0건이 되는 칩만 막는다. 고른 칩은 0건이어도 풀 수 있게 둔다.
          disabled={chip.count === 0 && chip.value !== 'all' && chip.value !== value}
          className='h-chip gap-1 rounded-chip px-chip text-table font-semibold'
        >
          {chip.label}
          <span className='font-semibold text-ink-2 tabular-nums in-data-checked:text-brand-strong'>
            {chip.count}
          </span>
        </RadioGroupChip>
      ))}
    </RadioGroup>
  );
}
