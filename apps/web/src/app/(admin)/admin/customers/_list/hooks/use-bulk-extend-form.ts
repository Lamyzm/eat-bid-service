/** @module 책임: 일괄 연장 줄의 기간·사유 폼 하나를 정의한다(ADR 0023, #884). 보내기와 결과는 `use-bulk-extension`이 갖는다. */
'use client';

import type { AccountPassGrantReason } from '@/api/operator';
import { useAppForm } from '@/shared/ui/form';

import type { BulkTerm } from './use-bulk-extension';

export interface BulkExtendValues {
  readonly months: string;
  /** 사유는 기본값 없이 늘 고른다(admin-area §3). */
  readonly reason: AccountPassGrantReason | null;
}

const DEFAULTS: BulkExtendValues = { months: '3', reason: null };

export function useBulkExtendForm(onSubmit: (term: BulkTerm) => void) {
  return useAppForm({
    defaultValues: DEFAULTS,
    onSubmit: ({ value }) => {
      // 사유가 없으면 단추가 꺼져 있다. 키보드로 낸 제출도 같은 판정으로 막는다.
      if (value.reason === null) return;
      onSubmit({ months: Number(value.months), reason: value.reason });
    }
  });
}
