/**
 * @module 책임: 운영자 전화번호 칸의 폼 하나를 정의하고 설정 저장 명령에 잇는다 — 값과 칸 오류는 TanStack Form이, 저장 중·결과 글은
 * 명령이 가지며, 꼴 판정은 `phoneDraft` 하나가 정한다(ADR 0089 결정 7, #868).
 */
'use client';

import { useIsMutating, useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import { putOperatorContactSetting, type OperatorContactSettingV1Response } from '@/api/operator';
import { useAppForm } from '@/shared/ui/form';

import type { PaneResult } from '../components/setting-pane';
import { phoneDraft } from '../utils/contact-form';
import { CONTACT_SETTING_MUTATION_KEY } from '../utils/contact-setting-mutation';

const INVALID_TEXT = '전화번호를 010-1234-5678처럼 적어 주세요.';

export function usePhoneSettingForm(input: {
  readonly saved: OperatorContactSettingV1Response;
  readonly onSaved: (next: OperatorContactSettingV1Response) => void;
}) {
  const [result, setResult] = useState<PaneResult>(null);

  const save = useMutation({
    mutationKey: CONTACT_SETTING_MUTATION_KEY,
    mutationFn: (phoneNumber: string | null) =>
      // 계좌는 이 칸이 아니라 저장된 값을 그대로 보낸다. 다른 칸에 적다 만 글이 함께 저장되지 않게 한다.
      putOperatorContactSetting({ phoneNumber, bankAccount: input.saved.contact.bankAccount }),
    onSuccess: (next) => {
      input.onSaved(next);
      // 서버가 다듬은 꼴(저장된 값)로 칸을 맞춘다.
      form.reset({ phoneNumber: next.contact.phoneNumber ?? '' });
      setResult({
        kind: 'done',
        text: next.contact.phoneNumber === null ? '전화번호를 지웠어요' : '저장했어요'
      });
    },
    onError: () => setResult({ kind: 'failed' })
  });
  // 두 칸은 같은 설정을 통째로 바꾼다. 다른 칸이 저장 중이면 이 칸의 제출은 검증 전에 막힌다(FormFrame `blocked`).
  const locked =
    useIsMutating({ mutationKey: CONTACT_SETTING_MUTATION_KEY }) > 0 && !save.isPending;

  const form = useAppForm({
    defaultValues: { phoneNumber: input.saved.contact.phoneNumber ?? '' },
    validators: {
      onSubmit: ({ value }) =>
        phoneDraft(value.phoneNumber).kind === 'invalid'
          ? { fields: { phoneNumber: INVALID_TEXT } }
          : undefined
    },
    // 고치면 앞 저장의 결과 글은 지금 칸과 맞지 않으므로 지운다.
    listeners: { onChange: () => setResult(null) },
    onSubmit: ({ value }) => {
      setResult(null);
      const draft = phoneDraft(value.phoneNumber);
      save.mutate(draft.kind === 'valid' ? draft.value : null);
    }
  });

  return { form, saving: save.isPending, locked, result };
}
