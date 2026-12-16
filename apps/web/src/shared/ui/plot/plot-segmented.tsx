/**
 * @module 책임: 그림 띠의 분절 단추 묶음(보기·기간처럼 2~5개 중 하나)을 공식 Toggle Group으로 그린다. 고른 것을 다시 눌러도 풀리지 않게
 * 늘 하나가 골라진 상태를 지킨다(screen-system §9.6).
 */
'use client';

import { Toggle } from '@/shared/ui/toggle';
import { ToggleGroup } from '@/shared/ui/toggle-group';

export interface PlotSegmentOption<T extends string> {
  readonly value: T;
  readonly label: string;
  readonly disabled?: boolean;
}

export function PlotSegmented<T extends string>({
  label,
  value,
  options,
  onValueChange
}: {
  /** 묶음 이름(`그림 보기`·`기간`)이다. 낭독기가 단추들을 이 이름으로 묶어 읽는다. */
  readonly label: string;
  readonly value: T;
  readonly options: readonly PlotSegmentOption<T>[];
  readonly onValueChange: (value: T) => void;
}) {
  return (
    <ToggleGroup
      aria-label={label}
      value={[value]}
      spacing={0}
      className='rounded-chip'
      onValueChange={(next: readonly unknown[]) => {
        // 하나만 고르는 묶음에서 고른 단추를 다시 누르면 빈 배열이 온다. 보기가 사라지면 안 되므로 무시한다.
        const picked = options.find((option) => option.value === next[0]);
        if (picked !== undefined && picked.value !== value) onValueChange(picked.value);
      }}
    >
      {options.map((option) => (
        <Toggle
          key={option.value}
          value={option.value}
          variant='segment'
          disabled={option.disabled}
        >
          {option.label}
        </Toggle>
      ))}
    </ToggleGroup>
  );
}
