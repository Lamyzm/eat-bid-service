/** @module 책임: 시계 칸의 사업자번호 폼을 등록 명령에 잇는다. 등록되면 홈의 모든 칸을 새로 읽어 그 사업장의 지난 결과가 나온다. */
'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';

import {
  accountQueries,
  myHomeQueryKeys,
  myNoticeQueryKeys,
  registerMyBusiness
} from '@/api/account';
import { useAppForm } from '@/shared/ui/form';

import { useHomeScope } from '@/app/(workspace)/home/_hooks/use-home-scope';
import { businessNumberOf } from '../utils/register-business';

export function useBusinessForm() {
  const client = useQueryClient();
  const { scope } = useHomeScope();
  const register = useMutation({
    mutationFn: (businessNumber: string) => registerMyBusiness({ businessNumber }),
    // 이름 목록을 먼저 받아야 새 숫자 옆에 사업장 이름이 바로 선다. 준비 순서(readiness)의 사업장 줄도 함께 바뀐다.
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: accountQueries.businesses(scope).queryKey }),
        client.invalidateQueries({ queryKey: accountQueries.readiness(scope).queryKey }),
        client.invalidateQueries({ queryKey: myHomeQueryKeys.root(scope) }),
        client.invalidateQueries({ queryKey: myNoticeQueryKeys.root(scope) })
      ])
  });
  const form = useAppForm({
    defaultValues: { businessNumber: '' },
    onSubmit: ({ value }) => {
      const businessNumber = businessNumberOf(value.businessNumber);
      if (businessNumber !== null) register.mutate(businessNumber);
    }
  });
  return { form, register };
}
