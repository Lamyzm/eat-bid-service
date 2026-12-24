/** @module 책임: 전국과 시도 가운데 하나를 고르는 목록을 그린다. 지역은 학교가 있는 공고지역 시도다. */
'use client';

import { cn } from '@/shared/lib/cn';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';

export interface SidoOption {
  readonly id: string;
  readonly name: string;
}

/** 고르기 부품은 빈 값을 고름으로 치지 않아 전국에도 값을 준다. 시도의 값은 숫자 id라 겹치지 않는다. */
const NATIONWIDE: SidoOption = { id: 'all', name: '전국' };

export function SidoSelect({
  options,
  value,
  onChange,
  className
}: {
  /** 시도 전부다. 소식이 0건인 시도도 들어 있어 고른 시도가 빠지지 않는다. */
  readonly options: readonly SidoOption[];
  /** 전국이면 null이다. */
  readonly value: SidoOption | null;
  readonly onChange: (sido: SidoOption | null) => void;
  readonly className?: string;
}) {
  const choices = [NATIONWIDE, ...options];
  return (
    <Select
      items={choices.map(({ id, name }) => ({ value: id, label: name }))}
      value={(value ?? NATIONWIDE).id}
      onValueChange={(next) => onChange(options.find(({ id }) => id === next) ?? null)}
    >
      <SelectTrigger
        size='sm'
        aria-label='지역'
        className={cn('font-semibold text-ink-1', className)}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {choices.map(({ id, name }) => (
          <SelectItem key={id} value={id}>
            {name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
