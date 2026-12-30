/**
 * @module 책임: 여럿 가운데 하나를 고르는 붙은 단추 줄이다(기간, 값 방식, 정렬, 지역). 공식 Toggle Group이라 화살표로 옮기고, 고른 것을 다시 눌러도 풀리지
 * 않는다. 단추 이름 옆에 건수를 함께 쓸 수 있다.
 */
'use client';

import type { ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group';

export interface SegmentOption<Value extends string> {
  readonly value: Value;
  /** 글 하나나, 좁으면 줄여 쓰는 이름처럼 꾸민 글이다. */
  readonly label: ReactNode;
  /** 이름 옆에 쓰는 건수 글이다(`전국 74`의 `74`). */
  readonly count?: string;
  readonly disabled?: boolean;
}

/** `md`는 그림·칸 위의 줄(38), `lg`는 화면 제목과 나란히 서는 줄(44)이다. */
const SIZE = {
  md: { group: 'p-0.75', item: 'h-8 px-3 text-label' },
  lg: { group: 'p-1', item: 'h-9 px-3.25 text-control' }
} as const;

export function Segments<Value extends string>({
  label,
  options,
  value,
  onPick,
  size = 'md',
  className
}: {
  /** 읽기 도구가 읽는 줄 이름이다. */
  readonly label: string;
  readonly options: readonly SegmentOption<Value>[];
  /** 이 줄에 없는 것을 골랐으면 null이다. */
  readonly value: Value | null;
  readonly onPick: (value: Value) => void;
  readonly size?: keyof typeof SIZE;
  readonly className?: string;
}) {
  return (
    <ToggleGroup
      aria-label={label}
      spacing={1}
      value={value === null ? [] : [value]}
      onValueChange={(next) => {
        const picked = options.find((option) => option.value === next[0]);
        if (picked !== undefined) onPick(picked.value);
      }}
      className={cn('shrink-0 rounded-control bg-press', SIZE[size].group, className)}
    >
      {options.map((option) => (
        <ToggleGroupItem
          key={option.value}
          value={option.value}
          disabled={option.disabled}
          className={cn(
            'cursor-pointer rounded-nav font-bold text-ink-2 hover:bg-transparent hover:text-ink-1 focus-visible:border-transparent aria-pressed:bg-panel aria-pressed:text-ink-1 aria-pressed:shadow-panel aria-pressed:hover:text-brand-strong max-sm:px-2.5',
            SIZE[size].item
          )}
        >
          {option.label}
          {option.count === undefined ? null : <span className='tabular-nums'>{option.count}</span>}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
