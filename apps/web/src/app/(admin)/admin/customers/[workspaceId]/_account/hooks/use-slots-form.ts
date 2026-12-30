/**
 * @module 책임: 사업장 칸 수를 고르는 폼 하나를 정의한다. 칸 수를 정한 적이 없는 계정은 등록한 사업장 수에서 시작하고, 지금과 같은 수는 보내지
 * 않는다(ADR 0023, #868).
 */
'use client';

import { useAppForm } from '@/shared/ui/form';

export interface SlotsFormValues {
  readonly slots: number | null;
}

export function useSlotsForm(input: {
  readonly slots: number | null;
  readonly used: number;
  readonly onSubmit: (slots: number) => void;
}) {
  const defaultValues: SlotsFormValues = { slots: input.slots ?? Math.max(1, input.used) };
  return useAppForm({
    defaultValues,
    onSubmit: ({ value }) => {
      // 단추가 꺼져 있을 때 칸 안 Enter로 낸 제출도 같은 판정으로 막는다.
      if (canSaveSlots(value.slots, input.slots)) input.onSubmit(value.slots);
    }
  });
}

/** 비운 칸과 지금 그대로인 수는 저장하지 않는다. */
export function canSaveSlots(next: number | null, current: number | null): next is number {
  return next !== null && next !== current;
}
