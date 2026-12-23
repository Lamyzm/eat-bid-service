/** @module 책임: 전국과 시도 가운데 하나를 고르는 목록을 그린다. 지역은 학교가 있는 공고지역 시도다. */
'use client';

import { cn } from '@/shared/lib/cn';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';

export interface SidoOption {
  readonly id: string;
  readonly name: string;
}

/** 고르기 부품은 빈 값을 고름으로 치지 않아 전국에도 값을 준다. 시도의 값은 숫자 id라 겹치지 않는다. */
const NATIONWIDE = 'all';

export function SidoSelect({
  options,
  value,
  onChange,
  className
}: {
  readonly options: readonly SidoOption[];
  /** 전국이면 null이다. */
  readonly value: string | null;
  readonly onChange: (sido: string | null) => void;
  readonly className?: string;
}) {
  const items = [
    { value: NATIONWIDE, label: '전국' },
    ...options.map(({ id, name }) => ({ value: id, label: name }))
  ];
  return (
    <Select
      items={items}
      value={value ?? NATIONWIDE}
      onValueChange={(next) => onChange(next === NATIONWIDE ? null : next)}
    >
      <SelectTrigger
        size='sm'
        aria-label='지역'
        className={cn('font-semibold text-ink-1', className)}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
