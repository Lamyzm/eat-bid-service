/** @module 책임: 여럿 가운데 하나를 고르는 붙은 단추 줄이다(기간, 값 방식, 정렬, 배율). 공식 Toggle Group이라 화살표로 옮기고, 고른 것을 다시 눌러도 풀리지 않는다. */
'use client';

import type { ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group';

export function Segments<Value extends string>({
  label,
  options,
  value,
  onPick,
  className
}: {
  /** 읽기 도구가 읽는 줄 이름이다. */
  readonly label: string;
  readonly options: readonly { readonly value: Value; readonly label: ReactNode }[];
  readonly value: Value;
  readonly onPick: (value: Value) => void;
  readonly className?: string;
}) {
  return (
    <ToggleGroup
      aria-label={label}
      spacing={1}
      value={[value]}
      onValueChange={(next) => {
        const picked = options.find((option) => option.value === next[0]);
        if (picked !== undefined) onPick(picked.value);
      }}
      className={cn('shrink-0 rounded-control bg-press p-0.75', className)}
    >
      {options.map((option) => (
        <ToggleGroupItem
          key={option.value}
          value={option.value}
          className='h-8 cursor-pointer rounded-nav px-3 text-label font-bold text-ink-2 hover:bg-transparent hover:text-ink-1 focus-visible:border-transparent aria-pressed:bg-panel aria-pressed:text-ink-1 aria-pressed:shadow-panel aria-pressed:hover:text-brand-strong max-sm:px-2.5'
        >
          {option.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
