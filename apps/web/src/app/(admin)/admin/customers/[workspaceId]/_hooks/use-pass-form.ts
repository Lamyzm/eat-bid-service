/**
 * @module 책임: 계정 켜기와 연장이 함께 쓰는 이용권 폼 하나를 정의한다. 값은 TanStack Form이 갖고, 보낼 수 있는지는 부르는 쪽이 넘긴 판정
 * (`extendCommandOf`·`enableCommandOf`) 하나가 정한다(ADR 0023, #868). 보내는 중과 거절은 부르는 쪽의 명령이 갖는다.
 */
'use client';

import { useAppForm } from '@/shared/ui/form';

import { initialPassPeriod, type PassFormValues } from '../_utils/pass-form';

export type PassForm = ReturnType<typeof usePassForm>;

export function usePassForm(input: {
  readonly lastMonths: number | null;
  readonly slots: number | null;
  readonly onSubmit: (values: PassFormValues) => void;
}) {
  const defaultValues: PassFormValues = {
    term: { period: initialPassPeriod(input.lastMonths), until: null },
    // 사유는 늘 고르게 한다. 지난번 사유를 골라 두면 시범을 입금으로, 입금을 시범으로 잘못 남긴다.
    reason: null,
    payerName: '',
    memo: '',
    slots: input.slots
  };
  return useAppForm({ defaultValues, onSubmit: ({ value }) => input.onSubmit(value) });
}
