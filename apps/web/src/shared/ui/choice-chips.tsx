/**
 * @module 책임: 몇 개 안 되는 선택지 하나를 고르는 칩 줄을 공식 Radio Group(`radio-group.tsx`) 위에 짓고, 폼이 넘기는 틀림·오류 글
 * 연결을 줄과 칩에 나눠 잇는다(#882).
 */
'use client';

import type { ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { RadioGroup, RadioGroupChip } from '@/shared/ui/radio-group';

export interface Choice<Value extends string> {
  readonly value: Value;
  readonly label: ReactNode;
  /** 칩 안 오른쪽의 작은 보조 글(예: 그 기간의 만료일)이다. */
  readonly hint?: ReactNode;
}

interface ChoiceChipsProps<Value extends string> {
  /** 칩 줄의 이름이다. 화면에 보이는 머리글의 id를 주면 그 글로 읽힌다. */
  readonly labelledBy: string;
  readonly choices: readonly Choice<Value>[];
  /** 기본 선택이 없는 질문은 `null`로 시작한다. */
  readonly value: Value | null;
  readonly onValueChange: (value: Value) => void;
  readonly disabled?: boolean;
  /**
   * 칩 줄이 틀렸을 때(폼 검증) 그 오류 글 id다. 줄이 아니라 칩마다 잇는다 — 폼은 초점을 칩으로 옮기고, 줄의 설명은 낭독기마다 읽기도
   * 건너뛰기도 해서다. 틀림 표시(`invalid`)는 폼이 첫 틀린 칸을 찾도록 줄에 둔다.
   */
  readonly describedBy?: string;
  readonly invalid?: boolean;
  readonly className?: string;
}

/**
 * Select보다 칩을 쓰는 자리는 선택지가 다섯 이하이고 한눈에 비교해야 하는 곳이다. 화살표 키로 칩 사이를 옮기는 radio group 동작은
 * Base UI가 소유한다. 기본 선택은 두지 않는다 — 운영자가 늘 고르게 하는 질문(사유 등)이 있다.
 *
 * 공식 Toggle Group(single)이 아니라 Radio Group인 까닭: 하나를 고르는 질문이라 낭독기에 "라디오 단추, 3개 중 2번째"로 읽혀야 하고,
 * Toggle Group은 누름 단추(`aria-pressed`) 묶음이라 다시 눌러 고름을 풀 수 있으며 폼이 첫 틀린 칸을 `radiogroup`으로 찾는 길과도 어긋난다.
 */
export function ChoiceChips<Value extends string>({
  labelledBy,
  choices,
  value,
  onValueChange,
  disabled,
  describedBy,
  invalid,
  className
}: ChoiceChipsProps<Value>) {
  return (
    <RadioGroup
      aria-labelledby={labelledBy}
      aria-invalid={invalid || undefined}
      value={value}
      onValueChange={(next) => {
        // 공식 RadioGroup은 값을 `any`로 넘기므로, 단언 대신 이 줄의 선택지에서 다시 찾아 `Value`로 좁힌다.
        const picked = choices.find((choice) => choice.value === next);
        if (picked !== undefined) onValueChange(picked.value);
      }}
      disabled={disabled}
      className={cn('flex w-auto flex-wrap gap-1.5', className)}
    >
      {choices.map((choice) => (
        <RadioGroupChip key={choice.value} value={choice.value} aria-describedby={describedBy}>
          {choice.label}
          {choice.hint === undefined ? null : (
            <span className='text-label font-medium text-ink-3 tabular-nums in-data-checked:text-brand-strong'>
              {choice.hint}
            </span>
          )}
        </RadioGroupChip>
      ))}
    </RadioGroup>
  );
}
