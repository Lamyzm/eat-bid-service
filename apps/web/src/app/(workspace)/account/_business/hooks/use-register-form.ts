/** @module 책임: `사업장 추가` 폼(사업자등록번호 한 칸)을 정의하고 등록 명령에 잇는다. 값과 칸 오류는 폼이, 보내는 중과 실패는 명령이 가진다. */
'use client';

import { useMutation } from '@tanstack/react-query';

import { registerMyBusiness } from '@/api/account';
import { useAppForm } from '@/shared/ui/form';

import { businessNumberOf } from '../utils/business-register';
import { useRefreshBusinesses } from './use-refresh-businesses';

export function useRegisterForm({
  initialNumber,
  announce
}: {
  readonly initialNumber: string;
  /** 등록한 번호를 알린다. 새로 보낼 때는 null로 앞 알림을 거둔다. */
  readonly announce: (businessNumber: string | null) => void;
}) {
  const refresh = useRefreshBusinesses();
  const register = useMutation({
    mutationFn: (businessNumber: string) => registerMyBusiness({ businessNumber }),
    onMutate: () => announce(null),
    onSuccess: (_data, businessNumber) => {
      // 기본값까지 비우면 다음 그림에서 폼이 `initialNumber`를 새 기본값으로 보고 방금 등록한 번호를 다시 적는다.
      form.reset({ businessNumber: '' }, { keepDefaultValues: true });
      announce(businessNumber);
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
