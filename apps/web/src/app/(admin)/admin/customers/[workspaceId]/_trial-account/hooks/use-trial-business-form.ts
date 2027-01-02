/**
 * @module 책임: 체험 계정에 사업자번호를 넣는 폼 하나를 정의하고 명령에 잇는다. 넣으면 칸을 비워 다음 번호를 바로 적게 하고 고객 화면을 새로 읽는다
 * (ADR 0159 결정 7).
 */
'use client';

import { useRef } from 'react';

import { operatorQueries } from '@/api/operator';
import { useCustomerRefresh } from '@/app/(admin)/admin/customers/_hooks/use-customer-refresh';
import { businessNumberOf } from '@/entities/business/utils/business-number-field';
import { useSingleMutation } from '@/shared/lib/use-single-mutation';
import { useAppForm } from '@/shared/ui/form';

export function useTrialBusinessForm(workspaceId: string) {
  const { refresh } = useCustomerRefresh();
  const fieldRef = useRef<HTMLInputElement>(null);
  const add = useSingleMutation({
    ...operatorQueries.addTrialBusiness(workspaceId),
    onSuccess: ({ kind }, businessNumber) => {
      if (kind === 'full') return;
      // 답을 기다리는 동안 다음 번호를 적기 시작했으면 지우지 않는다.
      if (businessNumberOf(form.state.values.businessNumber) === businessNumber) form.reset();
      // 단추로 보냈으면 초점이 단추에 있다. 폼 밖으로 옮겨 간 초점은 데려오지 않는다.
      const field = fieldRef.current;
      if (field?.form?.contains(document.activeElement)) field.focus();
      // 새 화면이 올 때까지 단추를 막지 않는다. 같은 번호를 다시 넣어도 서버가 한 번만 넣는다.
      void refresh();
    }
  });
  const form = useAppForm({
    defaultValues: { businessNumber: '' },
    // 앞 번호의 결과 글은 다음 번호를 적기 시작하면 지운다.
    listeners: { onChange: () => add.reset() },
    onSubmit: ({ value }) => {
      const businessNumber = businessNumberOf(value.businessNumber);
      if (businessNumber !== null) add.mutate(businessNumber);
    }
  });
  return { form, add, fieldRef };
}
