/** @module 책임: `사업장 추가` 폼(사업자등록번호 한 칸)을 정의하고 등록 명령에 잇는다. 값과 칸 오류는 폼이, 보내는 중과 실패는 명령이 가진다. */
'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { accountQueries, registerMyBusiness } from '@/api/account';
import { useAccountScope } from '@/app/(workspace)/account/_hooks/use-account-scope';
import { businessNumberOf } from '@/entities/business/utils/business-number-field';
import { useAppForm } from '@/shared/ui/form';

import type { AnnounceChange } from '../utils/business-change';
import { registerFailureText } from '../utils/business-register';
import { useRefreshBusinesses } from './use-refresh-businesses';

export function useRegisterForm({
  initialNumber,
  announce
}: {
  readonly initialNumber: string;
  readonly announce: AnnounceChange;
}) {
  const client = useQueryClient();
  const { scope } = useAccountScope();
  const refresh = useRefreshBusinesses();
  // 까닭은 실패한 때의 목록으로 한 번 정한다. 그릴 때마다 정하면 그 사업장을 삭제한 뒤 다른 까닭으로 바뀐다.
  const [failureText, setFailureText] = useState<string | null>(null);
  const register = useMutation({
    mutationFn: (businessNumber: string) => registerMyBusiness({ businessNumber }),
    onMutate: () => {
      announce(null);
      setFailureText(null);
    },
    onSuccess: (_data, businessNumber) => {
      form.reset({ businessNumber: '' });
      announce({ kind: 'registered', businessNumber });
      return refresh();
    },
    onError: async (error, businessNumber) => {
      // 다른 창에서 등록한 번호일 수 있어 목록을 다시 읽는다. 다시 읽지 못했으면 목록으로 까닭을 가르지 않는다.
      await refresh();
      const { queryKey } = accountQueries.businesses(scope);
      const list = client.getQueryState(queryKey)?.isInvalidated
        ? undefined
        : client.getQueryData(queryKey);
      setFailureText(registerFailureText(error, businessNumber, list?.businesses ?? null));
    }
  });
  const form = useAppForm({
    defaultValues: { businessNumber: initialNumber },
    listeners: { onChange: () => setFailureText(null) },
    onSubmit: ({ value }) => {
      const businessNumber = businessNumberOf(value.businessNumber);
      if (businessNumber !== null) register.mutate(businessNumber);
    }
  });
  return { form, register, failureText };
}
