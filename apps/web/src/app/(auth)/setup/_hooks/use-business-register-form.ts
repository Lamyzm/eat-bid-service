/**
 * @module 책임: 설정 화면 등록 폼(사업자등록번호·선택 전화번호) 하나를 정의하고, `등록` 한 번에 사업장 등록과 전화번호 저장을 차례로
 * 보내는 명령에 잇는다 — 값과 칸 오류는 TanStack Form이, 보내는 중·실패는 명령이 가진다(ADR 0023, #401·#417·#868).
 */
'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import {
  accountQueries,
  putMyContactPhone,
  registerMyBusiness,
  type PrivateWorkspaceScope
} from '@/api/account';
import { useAppForm } from '@/shared/ui/form';

import {
  businessNumberFromHash,
  checkOptionalBusinessNumber,
  ContactPhoneSaveError
} from '../_utils/business-register';
import { contactPhoneChange, type ContactPhoneChange } from '../_utils/contact-phone-input';

interface Submission {
  readonly businessNumber: string | null;
  readonly phone: ContactPhoneChange;
}

export function useBusinessRegisterForm(input: {
  readonly scope: PrivateWorkspaceScope;
  /** 저장된 전화번호다. 조회가 오기 전과 저장된 번호가 없을 때는 null이다. */
  readonly savedPhone: string | null;
}) {
  const client = useQueryClient();
  const { scope, savedPhone } = input;

  const register = useMutation({
    mutationFn: async ({ businessNumber, phone }: Submission) => {
      if (businessNumber !== null) await registerMyBusiness({ businessNumber });
      if (phone.kind !== 'save') return;
      try {
        await putMyContactPhone({ phoneNumber: phone.phoneNumber });
      } catch (error) {
        throw new ContactPhoneSaveError('전화번호 저장 실패', { cause: error });
      }
    },
    onSuccess: () => form.reset(),
    onSettled: (_data, error) => {
      // 전화번호만 실패해도 사업장은 이미 등록됐을 수 있어 두 조회를 함께 새로 읽는다.
      if (error instanceof ContactPhoneSaveError) form.resetField('businessNumber');
      return Promise.all([
        client.invalidateQueries({ queryKey: accountQueries.businesses(scope).queryKey }),
        client.invalidateQueries({ queryKey: accountQueries.contactPhone(scope).queryKey })
      ]);
    }
  });

  // 검증은 칸 단위로 둔다. 폼 단위 오류는 어느 칸을 고쳐도 함께 지워져, 전화번호만 고쳤는데 번호 오류 글까지 사라진다.
  const form = useAppForm({
    // 전화번호 칸은 저장된 번호를 보인다. 조회가 늦게 와도 폼을 아무도 만지지 않았으면 TanStack Form이 새 처음 값으로 맞춘다.
    defaultValues: { businessNumber: '', phone: savedPhone ?? '' },
    onSubmit: ({ value }) => {
      const business = checkOptionalBusinessNumber(value.businessNumber);
      register.mutate({
        businessNumber: business?.ok ? business.businessNumber : null,
        phone: contactPhoneChange(value.phone, savedPhone)
      });
    }
  });

  // 사업자등록번호를 먼저 적은 뒤에 조회가 오면 폼이 이미 만져져 위의 맞춤이 돌지 않는다. 전화번호 칸을 고치지 않았다면 저장된 번호를
  // 그대로 보여야 한다 — 빈 칸으로 남으면 `등록`이 저장된 번호를 지우는 명령이 된다.
  useEffect(() => {
    if (form.getFieldMeta('phone')?.isDirty === true) return;
    form.setFieldValue('phone', savedPhone ?? '', {
      dontUpdateMeta: true,
      dontValidate: true,
      dontRunListeners: true
    });
  }, [form, savedPhone]);

  // 확장에서 넘어온 번호를 한 번 채우고 주소 조각을 지운다. 남겨 두면 등록 뒤 새로고침에 같은 번호가 다시 칸에 선다.
  useEffect(() => {
    const businessNumber = businessNumberFromHash(window.location.hash);
    if (businessNumber === null) return;
    form.setFieldValue('businessNumber', businessNumber);
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }, [form]);

  return { form, register };
}
