/**
 * @module 책임: 이용권 발급·연장 폼 하나를 정의하고 판이 넘긴 명령에 잇는다 — 값은 TanStack Form이 갖고, 보낼 수 있는지는
 * `passCommandOf` 하나가 정한다(ADR 0023, #868). 보내는 중·거절은 판이 가진다.
 */
'use client';

import type { Temporal } from '@eatbid/domain';

import type { AccountPassGrantReason } from '@/api/operator';
import { useAppForm } from '@/shared/ui/form';

import {
  initialPassPeriod,
  passCommandOf,
  type PassFormCommand,
  type PassFormValues
} from '../utils/present-pass';

export function usePassForm(input: {
  /** 연장은 지난번 기간·사유·입금자가 골라진 채 펼친다. 발급은 아무것도 고르지 않는다. */
  readonly initial: {
    readonly months: number | null;
    readonly reason: AccountPassGrantReason | null;
    readonly payerName: string | null;
  };
  readonly base: { readonly now: Temporal.Instant; readonly liveEndsAt: string | null };
  readonly disabled: boolean;
  readonly onSubmit: (command: PassFormCommand) => void;
}) {
  const defaultValues: PassFormValues = {
    term: { period: initialPassPeriod(input.initial.months), until: null },
    reason: input.initial.reason,
    payerName: input.initial.payerName ?? '',
    memo: ''
  };
  return useAppForm({
    defaultValues,
    onSubmit: ({ value }) => {
      // 기간·사유를 고르기 전엔 단추가 꺼져 있다. Enter 제출도 같은 판정으로 막는다.
      const command = passCommandOf(value, input.base, input.disabled);
      if (command !== null) input.onSubmit(command);
    }
  });
}
