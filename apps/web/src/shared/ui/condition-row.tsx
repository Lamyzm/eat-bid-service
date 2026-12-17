/** @module 책임: 조건 판 안 한 줄(라디오·체크 + 이름 + 건수)과 "누르면 0건이 되는 칸만 막는다" 규칙을 그린다. */
'use client';

import type { ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { Checkbox } from '@/shared/ui/checkbox';
import { RadioGroupItem } from '@/shared/ui/radio-group';

/**
 * 조건 판 한 칸의 표시 모델이다. 숫자 두 개를 따로 받는 까닭은 판 꼴마다 보이는 숫자의 뜻이 달라서다(08 §8.6) —
 * 한 줄 목록은 `count`가 곧 바꾼 뒤 남는 건수이고, 세 칸 묶음은 `count`가 그 칸에 걸리는 공고 수라 누른 뒤 목록 건수(`resultCount`)와 다르다.
 * 화면이 두 숫자를 서로 바꿔 계산하지 않도록 서버 응답 그대로 받는다.
 */
export interface ConditionRowView {
  readonly value: string;
  readonly label: ReactNode;
  readonly count: number;
  /** 이 칸을 누른 뒤 목록 건수다. 없으면 `count`와 같다(한 줄 목록). 0이면 칸을 막는다. */
  readonly resultCount?: number;
  readonly checked: boolean;
}

interface ConditionRowProps {
  readonly row: ConditionRowView;
  readonly kind: 'radio' | 'checkbox';
  readonly onCheckedChange: (checked: boolean) => void;
}

/** 막는 규칙은 하나다: 누르면 목록이 0건이 되는 칸만 막는다. 0건이어도 눌러서 목록이 줄지 않는 칸은 막지 않는다. */
export function isConditionRowBlocked(row: ConditionRowView): boolean {
  return (row.resultCount ?? row.count) === 0;
}

export function ConditionRow({ row, kind, onCheckedChange }: ConditionRowProps) {
  const blocked = isConditionRowBlocked(row);
  return (
    <label
      data-slot='condition-row'
      data-blocked={blocked || undefined}
      className={cn(
        'flex min-h-row items-center justify-between gap-4 rounded-row px-2 text-table',
        blocked ? 'cursor-not-allowed' : 'cursor-pointer hover:bg-press'
      )}
    >
      <span
        className={cn(
          // 긴 이름은 이름 칸 안에서 줄을 바꾸고 숫자 칸을 밀어내지 않는다.
          'flex min-w-0 items-center gap-2',
          blocked ? 'font-medium text-ink-3' : 'font-semibold text-ink-1'
        )}
      >
        {kind === 'radio' ? (
          <RadioGroupItem value={row.value} disabled={blocked} />
        ) : (
          <Checkbox
            className='size-4'
            checked={row.checked}
            disabled={blocked}
            onCheckedChange={(checked) => onCheckedChange(checked)}
          />
        )}
        {row.label}
      </span>
      <span
        className={cn(
          'shrink-0 whitespace-nowrap tabular-nums',
          blocked ? 'font-medium text-ink-3' : 'font-semibold text-ink-2'
        )}
      >
        {formatCount(row.count)}
      </span>
    </label>
  );
}
