/**
 * @module 책임: 네 칸에 없는 곳에서 찾은 번호와 그곳을 적는 폼의 값, 검증, 저장할 명령으로 바꾸기를 소유한다(ADR 0023, #868, #1685). 저장 요청은 판이 보낸다. 저장하면 이
 * 폼이 사라지므로 요청이 폼보다 오래 산다.
 */
'use client';

import { useAppForm } from '@/shared/ui/form';

import { phoneNumberOf } from '../utils/phone-number';
import { otherSourceOf, type OtherSourceKind, type WrittenSource } from '../utils/phone-source';

export interface OtherPhone {
  readonly phoneNumber: string;
  readonly source: WrittenSource;
}

export function useOtherPhoneForm(onSubmit: (phone: OtherPhone) => void) {
  return useAppForm({
    defaultValues: { number: '', source: null as OtherSourceKind | null, sourceText: '' },
    onSubmit: ({ value }) => {
      // 칸 검증기와 같은 판정이다. 검증기가 먼저 막으므로 여기서 null은 오지 않는다.
      const phoneNumber = phoneNumberOf(value.number);
      const source = otherSourceOf(value.source, value.sourceText);
      if (phoneNumber !== null && source !== null) onSubmit({ phoneNumber, source });
    }
  });
}
