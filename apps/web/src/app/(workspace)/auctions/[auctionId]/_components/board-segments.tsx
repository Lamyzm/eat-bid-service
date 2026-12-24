/**
 * @module 책임: 펼친 칸 머리에서 둘이나 셋 중 하나를 고르는 이어 붙은 단추 줄이다. 칸 색 위에서는 조금 짙은 바탕, 흰 자료 판 위에서는 회색 바탕에 서고 고른 것만 흰
 * 바탕이다. 조건을 거르는 줄은 고른 것이 파랑이다.
 */
'use client';

import { cn } from '@/shared/lib/cn';
import { RadioGroup, RadioGroupSegment } from '@/shared/ui/radio-group';

const GROUND = { tile: 'bg-tile-line', sheet: 'bg-press', brand: 'bg-tile-line' } as const;
const WHITE =
  'px-2.5 text-label data-checked:bg-panel data-checked:text-ink-1 data-checked:shadow-xs';
const CHECKED = {
  tile: `text-tile-sub hover:text-tile-ink ${WHITE}`,
  sheet: `flex-auto text-ink-2 hover:text-ink-1 ${WHITE}`,
  brand:
    'flex-auto px-1.5 text-table tracking-tight text-tile-ink hover:text-tile-ink tabular-nums data-checked:bg-brand data-checked:text-on-brand'
} as const;

export function BoardSegments<Value extends string>({
  label,
  value,
  options,
  onPick,
  tone = 'tile',
  className
}: {
  readonly label: string;
  /** 고른 것이 없으면(직접 고른 날짜) null이다. */
  readonly value: Value | null;
  readonly options: readonly { readonly value: Value; readonly text: string }[];
  readonly onPick: (value: Value) => void;
  readonly tone?: keyof typeof GROUND;
  readonly className?: string;
}) {
  return (
    <RadioGroup
      aria-label={label}
      value={value}
      onValueChange={(next) => {
        const found = options.find((option) => option.value === next);
        if (found !== undefined) onPick(found.value);
      }}
      className={cn('flex w-auto shrink-0 gap-0 rounded-cta p-0.75', GROUND[tone], className)}
    >
      {options.map((option) => (
        <RadioGroupSegment
          key={option.value}
          value={option.value}
          className={cn('h-9 flex-1 rounded-row font-semibold', CHECKED[tone])}
        >
          {option.text}
        </RadioGroupSegment>
      ))}
    </RadioGroup>
  );
}
