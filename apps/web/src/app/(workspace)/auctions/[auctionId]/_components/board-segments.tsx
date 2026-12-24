/** @module 책임: 펼친 칸 머리에서 둘이나 셋 중 하나를 고르는 이어 붙은 단추 줄이다. 칸 색이나 조금 짙은 바탕 위에 서고 고른 것만 흰 바탕이다. */
'use client';

import { cn } from '@/shared/lib/cn';
import { RadioGroup, RadioGroupSegment } from '@/shared/ui/radio-group';

export function BoardSegments<Value extends string>({
  label,
  value,
  options,
  onPick,
  className
}: {
  readonly label: string;
  /** 고른 것이 없으면(직접 고른 날짜) null이다. */
  readonly value: Value | null;
  readonly options: readonly { readonly value: Value; readonly text: string }[];
  readonly onPick: (value: Value) => void;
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
      className={cn('flex w-auto shrink-0 gap-0 rounded-cta bg-tile-line p-0.75', className)}
    >
      {options.map((option) => (
        <RadioGroupSegment
          key={option.value}
          value={option.value}
          className='h-9 flex-1 rounded-row px-2.5 text-label font-semibold text-tile-sub hover:text-tile-ink data-checked:bg-panel data-checked:text-ink-1 data-checked:shadow-xs'
        >
          {option.text}
        </RadioGroupSegment>
      ))}
    </RadioGroup>
  );
}
