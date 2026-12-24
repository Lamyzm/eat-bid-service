/** @module 책임: 판에서 하나를 고르는 흰 목록이다. 고른 줄은 파랑 바탕이고, 이 학교가 있는 지역에는 표시가, 오른쪽에는 건수가 선다. */
'use client';

import { formatCount } from '@/shared/lib/number-format';
import { RadioGroup, RadioGroupSegment } from '@/shared/ui/radio-group';

export interface OptionRow {
  readonly value: string;
  readonly text: string;
  readonly note?: string | null;
  /** 아직 못 읽었거나 세지 않는 목록이면 null이다. */
  readonly count?: number | null;
}

export function OptionRows({
  label,
  value,
  rows,
  onPick
}: {
  readonly label: string;
  readonly value: string;
  readonly rows: readonly OptionRow[];
  readonly onPick: (value: string) => void;
}) {
  return (
    <RadioGroup
      aria-label={label}
      value={value}
      onValueChange={(next) => {
        if (typeof next === 'string') onPick(next);
      }}
      className='flex min-h-0 flex-col gap-0 overflow-y-auto rounded-nav bg-panel p-1.5 [scrollbar-width:thin]'
    >
      {rows.map(({ value: each, text, note, count }) => (
        <RadioGroupSegment
          key={each}
          value={each}
          className='group/row min-h-10 shrink-0 justify-start gap-2 rounded-row px-2.5 text-label font-semibold text-ink-1 hover:bg-press data-checked:bg-brand data-checked:text-on-brand'
        >
          <span className='min-w-0 truncate'>{text}</span>
          {note == null ? null : (
            <span className='shrink-0 rounded-badge bg-brand-weak px-1.5 text-table font-semibold text-brand-strong'>
              {note}
            </span>
          )}
          <span className='ml-auto shrink-0 pl-2 text-table font-medium text-ink-2 tabular-nums group-data-checked/row:text-on-brand'>
            {count == null ? null : formatCount(count)}
          </span>
        </RadioGroupSegment>
      ))}
    </RadioGroup>
  );
}
