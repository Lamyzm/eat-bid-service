/**
 * @module 책임: 결과 판의 알약 단추 묶음(결과 칩 `전체 59 · 낙찰 4 …`, 묶기 `개찰일로 | 결과로`)을 그린다 — 고른 것은 진한 면,
 * 건수는 옅은 글, 0건은 막음(시안 R3 `.seg`). 고름의 뜻은 색이 아니라 `aria-pressed`가 낭독기에 말한다.
 */
'use client';

import { cn } from '@/shared/lib/cn';
import { groupDigits } from '@/shared/lib/number-format';

export interface SegItem<Value extends string> {
  readonly value: Value;
  readonly label: string;
  /** 건수. 없으면 글만 선다. */
  readonly count?: number;
  readonly disabled?: boolean;
}

export function SegButtons<Value extends string>({
  label,
  items,
  value,
  onChange,
  className
}: {
  readonly label: string;
  readonly items: readonly SegItem<Value>[];
  readonly value: Value;
  readonly onChange: (value: Value) => void;
  readonly className?: string;
}) {
  return (
    <div role='group' aria-label={label} className={cn('flex max-w-full gap-1', className)}>
      {items.map((item) => {
        const pressed = item.value === value;
        return (
          <button
            key={item.value}
            type='button'
            aria-pressed={pressed}
            disabled={item.disabled === true && !pressed}
            onClick={() => onChange(item.value)}
            className='group pressable inline-flex h-8.5 shrink-0 items-center gap-1 rounded-full px-3.5 text-label font-medium whitespace-nowrap text-ink-2 outline-none hover:bg-press hover:text-ink-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-default disabled:text-ink-3 disabled:hover:bg-transparent aria-pressed:bg-ink-1 aria-pressed:text-panel aria-pressed:hover:bg-ink-1 aria-pressed:hover:text-panel'
          >
            {item.label}
            {item.count === undefined ? null : (
              <span className='font-normal text-ink-3 tabular-nums group-aria-pressed:text-line'>
                {groupDigits(item.count)}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
