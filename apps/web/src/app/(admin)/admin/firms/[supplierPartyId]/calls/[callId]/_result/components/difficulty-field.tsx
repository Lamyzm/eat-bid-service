/** @module 책임: 통화에서 들은 어려워하는 점을 여럿 고르게 한다(#1693). */
'use client';

import type { OperatorCallDifficulty } from '@/api/operator-calls';
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group';

import {
  DIFFICULTIES,
  DIFFICULTY_TEXT
} from '@/app/(admin)/admin/firms/_call-list/utils/difficulty-text';

interface DifficultyFieldProps {
  readonly labelledBy: string;
  readonly value: readonly OperatorCallDifficulty[];
  readonly onChange: (value: readonly OperatorCallDifficulty[]) => void;
}

export function DifficultyField({ labelledBy, value, onChange }: DifficultyFieldProps) {
  return (
    <ToggleGroup
      multiple
      aria-labelledby={labelledBy}
      value={[...value]}
      // 고른 차례가 아니라 화면에 보이는 차례로 남긴다.
      onValueChange={(next) => onChange(DIFFICULTIES.filter((each) => next.includes(each)))}
      className='w-auto flex-wrap gap-1.5'
    >
      {DIFFICULTIES.map((difficulty) => (
        <ToggleGroupItem
          key={difficulty}
          value={difficulty}
          className='pressable h-10 cursor-pointer rounded-control bg-press px-3.5 text-body font-normal text-ink-1 hover:bg-press hover:text-ink-1 aria-pressed:bg-brand-weak aria-pressed:font-bold aria-pressed:text-brand-strong'
        >
          {DIFFICULTY_TEXT[difficulty]}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
