/**
 * @module 책임: 내 계정 `사업장 추가` 폼(사업자등록번호 한 칸) 하나를 정의하고 등록 명령에 잇고, 방금 등록한 번호를 알림 줄에 넘긴다 — 값과 칸
 * 오류는 TanStack Form이, 보내는 중·실패는 명령이 가진다(ADR 0023, #401·#868·#1065). 확장이 주소 조각에 실어 보낸 번호도 여기서 칸에 채운다.
 */
'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { accountQueries, registerMyBusiness, type PrivateWorkspaceScope } from '@/api/account';
import { useAppForm } from '@/shared/ui/form';

import { businessNumberFromHash, checkOptionalBusinessNumber } from '../_utils/business-register';

export function useBusinessRegisterForm(input: { readonly scope: PrivateWorkspaceScope }) {
  const client = useQueryClient();
  const { scope } = input;
  // 등록이 끝났다는 사실은 목록에 줄이 느는 것만으로는 열 곳이 넘을 때 화면 밖에서 일어난다(#1065 B10). 칸 아래 알림 줄이 그 번호를 말한다.
  const [registered, setRegistered] = useState<string | null>(null);

  const register = useMutation({
    mutationFn: (businessNumber: string) => registerMyBusiness({ businessNumber }),
    onMutate: () => setRegistered(null),
    onSuccess: (_data, businessNumber) => {
      setRegistered(businessNumber);
      form.reset();
    },
    // 사업장이 늘면 준비 순서의 사업장 줄과 확장 연결 수도 바뀐다.
    onSettled: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: accountQueries.businesses(scope).queryKey }),
        client.invalidateQueries({ queryKey: accountQueries.readiness(scope).queryKey })
      ])
  });

  const form = useAppForm({
    defaultValues: { businessNumber: '' },
    onSubmit: ({ value }) => {
      const business = checkOptionalBusinessNumber(value.businessNumber);
      if (business?.ok) register.mutate(business.businessNumber);
    }
  });

  // 확장에서 넘어온 번호를 한 번 채우고 주소 조각을 지운다. 남겨 두면 등록 뒤 새로고침에 같은 번호가 다시 칸에 선다.
  // 이미 열린 이 화면에서 주소 조각만 바뀌면(같은 문서 이동) 화면이 다시 붙지 않으므로 hashchange도 듣는다.
  useEffect(() => {
    const fill = () => {
      const businessNumber = businessNumberFromHash(window.location.hash);
      if (businessNumber === null) return;
      form.setFieldValue('businessNumber', businessNumber);
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    };
    fill();
    window.addEventListener('hashchange', fill);
    return () => window.removeEventListener('hashchange', fill);
  }, [form]);

  return { form, register, registered };
}
