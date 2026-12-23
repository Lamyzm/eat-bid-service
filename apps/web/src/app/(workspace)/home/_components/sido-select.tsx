/** @module 책임: 전국과 시도 가운데 하나를 고르는 목록을 그린다. 지역은 학교가 있는 공고지역 시도다. */
'use client';

import { useState } from 'react';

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
  readonly options: readonly SidoOption[];
  /** 전국이면 null이다. */
  readonly value: SidoOption | null;
  readonly onChange: (sido: SidoOption | null) => void;
  readonly className?: string;
}) {
  // 고르기 부품은 고른 값이 선택지에서 빠지면 말없이 첫 값(전국)으로 되돌린다. 다른 시도로 옮기는 순간에도 앞 시도가 있어야 해서,
  // 한 번 고른 시도는 새로 읽은 선택지에 없어도 끝에 남긴다.
  const [chosen, setChosen] = useState<readonly SidoOption[]>([]);
  const gone = chosen.filter((sido) => options.every(({ id }) => id !== sido.id));
  const sidos = [...options, ...gone];
  const choices = [NATIONWIDE, ...sidos];
  return (
    <Select
      items={choices.map(({ id, name }) => ({ value: id, label: name }))}
      value={(value ?? NATIONWIDE).id}
      onValueChange={(next) => {
        const sido = sidos.find(({ id }) => id === next);
        if (sido !== undefined) setChosen([...chosen.filter(({ id }) => id !== next), sido]);
        onChange(sido ?? null);
      }}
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
