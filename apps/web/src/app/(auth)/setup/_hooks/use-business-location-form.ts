/**
 * @module 책임: 등록 사업자 하나의 사업장 주소 폼을 정의하고 저장·삭제 두 명령 가운데 하나에 잇는다 — 값은 TanStack Form이, 보내는
 * 중·실패는 두 명령이 가진다(ADR 0023·0032 §8, #868).
 */
'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';

import {
  accountQueries,
  clearMyBusinessLocation,
  setMyBusinessLocation,
  type PrivateWorkspaceScope,
  type RegisteredBusiness
} from '@/api/account';
import { useAppForm } from '@/shared/ui/form';

export function useBusinessLocationForm(input: {
  readonly business: RegisteredBusiness;
  readonly scope: PrivateWorkspaceScope;
}) {
  const { business, scope } = input;
  const client = useQueryClient();
  const invalidate = () =>
    client.invalidateQueries({ queryKey: accountQueries.businesses(scope).queryKey });

  const save = useMutation({
    mutationFn: (addressText: string) =>
      setMyBusinessLocation({ businessId: business.businessId, addressText }),
    onSuccess: invalidate
  });
  const clear = useMutation({
    mutationFn: () => clearMyBusinessLocation({ businessId: business.businessId }),
    onSuccess: () => {
      form.setFieldValue('address', '');
      return invalidate();
    }
  });

  const form = useAppForm({
    defaultValues: { address: business.location?.addressText ?? '' },
    onSubmit: ({ value }) => {
      const trimmed = value.address.trim();
      // 비운 입력은 빈 문자열 저장이 아니라 미설정으로 되돌리는 별도 command다(ADR 0032 §8).
      if (trimmed === '') {
        if (business.location !== null) clear.mutate();
        return;
      }
      save.mutate(trimmed);
    }
  });

  return {
    form,
    /** 둘 중 하나라도 보내는 중이면 다음 제출은 막힌다(FormFrame `blocked`). */
    pending: save.isPending || clear.isPending,
    failed: save.isError || clear.isError,
    clear: () => clear.mutate()
  };
}
