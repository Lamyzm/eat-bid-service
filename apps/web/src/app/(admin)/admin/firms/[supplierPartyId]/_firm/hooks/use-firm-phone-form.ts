/**
 * @module 책임: 업체 전화번호 칸의 값과 그 칸을 적기·비우기 요청에 잇는 일 — 정본 꼴로 맞춰 보내기, 저장·비운 뒤 칸 맞추기, 다른 탭이
 * 바꾼 번호 따라가기 — 을 소유한다(ADR 0023, #868). 칸과 단추 그리기는 `phone-panel.tsx`가 맡는다.
 */
'use client';

import { useEffect } from 'react';

import { phoneNumberInputSchema, type OperatorFirmPhone } from '@/api/operator';
import { useAppForm } from '@/shared/ui/form';

import { useClearPhone, useSetPhone } from './use-firm';

export function useFirmPhoneForm(supplierPartyId: string, phone: OperatorFirmPhone | null) {
  const save = useSetPhone(supplierPartyId);
  const clear = useClearPhone(supplierPartyId);
  const form = useAppForm({
    defaultValues: { number: phone?.phoneNumber ?? '' },
    onSubmit: ({ value, formApi }) => {
      // 칸의 꼴 규칙은 계약의 `phoneNumberInputSchema`가 정한다(칸 검증기가 먼저 막는다). 적은 표기를 정본 꼴로 맞춰 보낸다.
      const parsed = phoneNumberInputSchema.safeParse(value.number.trim());
      if (!parsed.success) return;
      clear.reset();
      save.mutate(parsed.data, {
        onSuccess: (firm) => formApi.reset({ number: firm.phone?.phoneNumber ?? '' })
      });
    }
  });
  // 판을 다시 읽어 번호가 바뀌면(다른 탭에서 적음) 칸도 그 번호로 맞춘다. 폼의 기본값 갱신은 손대지 않은 칸에만 닿아 직접 맞춘다.
  const current = phone?.phoneNumber ?? '';
  useEffect(() => {
    form.reset({ number: current });
  }, [form, current]);

  return {
    form,
    saving: save.isPending,
    clearing: clear.isPending,
    failed: save.isError || clear.isError,
    /** 번호를 비운다. 비운 뒤 칸을 비우고 `onCleared`를 부른다(초점 옮기기는 그리는 쪽 일이다). */
    clearNumber: (onCleared: () => void) => {
      save.reset();
      clear.mutate(undefined, {
        onSuccess: () => {
          form.reset({ number: '' });
          onCleared();
        }
      });
    }
  };
}
