/** @module 책임: `사업장 추가` 폼(사업자등록번호 한 칸)을 정의하고 등록 명령에 잇는다. 값과 칸 오류는 폼이, 보내는 중과 실패는 명령이 가진다. */
'use client';

import { useMutation } from '@tanstack/react-query';

import { registerMyBusiness } from '@/api/account';
import { useAppForm } from '@/shared/ui/form';

import { businessNumberOf } from '../utils/business-register';
import { useRefreshBusinesses } from './use-refresh-businesses';

export function useRegisterForm({
  initialNumber,
  onRegistered
}: {
  readonly initialNumber: string;
  readonly onRegistered: (businessNumber: string) => void;
}) {
  const refresh = useRefreshBusinesses();
  const register = useMutation({
    mutationFn: (businessNumber: string) => registerMyBusiness({ businessNumber }),
    onSuccess: (_data, businessNumber) => {
      form.reset({ businessNumber: '' });
      onRegistered(businessNumber);
    },
    // 이미 등록된 번호로 실패해도 다른 창에서 등록한 것일 수 있어 목록을 다시 읽는다.
    onSettled: refresh
  });
  const form = useAppForm({
    defaultValues: { businessNumber: initialNumber },
    onSubmit: ({ value }) => {
      const businessNumber = businessNumberOf(value.businessNumber);
      if (businessNumber !== null) register.mutate(businessNumber);
    }
  });
  return { form, register };
}
