/** @module 책임: 고객에게 보일 운영자 전화번호 칸의 폼·꼴 판정 연결·저장 명령과 결과 글을 소유한다(ADR 0089 결정 7, 사용자 결정 D). */
'use client';

import { useIsMutating, useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import { putOperatorContactSetting, type OperatorContactSettingV1Response } from '@/api/operator';
import { useAppForm } from '@/shared/ui/form';
import { Icons } from '@/shared/ui/icons';

import { phoneDraft } from '../utils/contact-form';
import { CONTACT_SETTING_MUTATION_KEY } from '../utils/contact-setting-mutation';
import { SettingPane, type PaneResult } from './setting-pane';

interface PhonePaneProps {
  readonly saved: OperatorContactSettingV1Response;
  readonly onSaved: (next: OperatorContactSettingV1Response) => void;
}

const INVALID_TEXT = '전화번호를 010-1234-5678처럼 적어 주세요.';

export function PhonePane({ saved, onSaved }: PhonePaneProps) {
  const [result, setResult] = useState<PaneResult>(null);

  const save = useMutation({
    mutationKey: CONTACT_SETTING_MUTATION_KEY,
    mutationFn: (phoneNumber: string | null) =>
      // 계좌는 이 칸이 아니라 저장된 값을 그대로 보낸다. 다른 칸에 적다 만 글이 함께 저장되지 않게 한다.
      putOperatorContactSetting({ phoneNumber, bankAccount: saved.contact.bankAccount }),
    onSuccess: (next) => {
      onSaved(next);
      // 서버가 다듬은 꼴(저장된 값)로 칸을 맞춘다.
      form.reset({ phoneNumber: next.contact.phoneNumber ?? '' });
      setResult({
        kind: 'done',
        text: next.contact.phoneNumber === null ? '전화번호를 지웠어요' : '저장했어요'
      });
    },
    onError: () => setResult({ kind: 'failed' })
  });
  const locked =
    useIsMutating({ mutationKey: CONTACT_SETTING_MUTATION_KEY }) > 0 && !save.isPending;

  const form = useAppForm({
    defaultValues: { phoneNumber: saved.contact.phoneNumber ?? '' },
    validators: {
      onSubmit: ({ value }) =>
        phoneDraft(value.phoneNumber).kind === 'invalid'
          ? { fields: { phoneNumber: INVALID_TEXT } }
          : undefined
    },
    // 고치면 앞 저장의 결과 글은 지금 칸과 맞지 않으므로 지운다.
    listeners: { onChange: () => setResult(null) },
    onSubmit: ({ value }) => {
      if (locked) return;
      setResult(null);
      const draft = phoneDraft(value.phoneNumber);
      save.mutate(draft.kind === 'valid' ? draft.value : null);
    }
  });

  const preview = (
    <form.Subscribe selector={(state) => state.values.phoneNumber}>
      {(text) => {
        const draft = phoneDraft(text);
        return draft.kind === 'valid' ? (
          <span className='inline-flex items-center gap-1.5'>
            <Icons.phone aria-hidden className='size-4 text-ink-3' />
            문의 <span className='tabular-nums'>{draft.value}</span>
          </span>
        ) : null;
      }}
    </form.Subscribe>
  );

  return (
    <SettingPane
      form={form}
      title='고객에게 보이는 연락처'
      preview={preview}
      saving={save.isPending}
      locked={locked}
      result={result}
    >
      <form.AppField name='phoneNumber'>
        {(field) => (
          <field.TextField
            label='전화번호'
            type='tel'
            inputMode='tel'
            autoComplete='off'
            spellCheck={false}
            maxLength={24}
            placeholder='010-0000-0000'
            className='max-w-80 tabular-nums'
          />
        )}
      </form.AppField>
    </SettingPane>
  );
}
