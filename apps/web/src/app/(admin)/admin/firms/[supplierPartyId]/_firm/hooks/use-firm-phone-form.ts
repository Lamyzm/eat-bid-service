/**
 * @module 책임: 업체 전화번호와 번호 출처를 적는 폼의 값, 검증, 저장할 명령으로 바꾸기를 소유한다(ADR 0023, #868, #1689). 저장 요청은 판이 보낸다. 저장하면
 * 이 폼이 사라지므로 요청이 폼보다 오래 산다.
 */
'use client';

import type { OperatorFirmPhoneSource } from '@/api/operator';
import { useAppForm } from '@/shared/ui/form';

import { firmPhoneNumber } from '../utils/firm-phone';
import { phoneSourceOf, type PhoneSourceKind } from '../utils/phone-source';

export interface PhoneDraft {
  readonly phoneNumber: string;
  readonly source: OperatorFirmPhoneSource | null;
}

export interface PhoneToSave {
  readonly phoneNumber: string;
  readonly source: OperatorFirmPhoneSource;
}

interface PhoneFormEvents {
  /** 한 칸이라도 고쳤다. */
  readonly onEdit: () => void;
  readonly onSubmit: (phone: PhoneToSave) => void;
}

export function useFirmPhoneForm(phone: PhoneDraft | null, { onEdit, onSubmit }: PhoneFormEvents) {
  const source = phone?.source ?? null;
  return useAppForm({
    defaultValues: {
      number: phone?.phoneNumber ?? '',
      source: (source?.kind ?? null) as PhoneSourceKind | null,
      sourceText: source?.kind === 'other' ? source.text : ''
    },
    listeners: { onChange: onEdit },
    onSubmit: ({ value }) => {
      // 칸 검증기와 같은 판정이다. 검증기가 먼저 막으므로 여기서 null은 오지 않는다.
      const phoneNumber = firmPhoneNumber(value.number);
      const found = phoneSourceOf(value.source, value.sourceText);
      if (phoneNumber !== null && found !== null) onSubmit({ phoneNumber, source: found });
    }
  });
}
