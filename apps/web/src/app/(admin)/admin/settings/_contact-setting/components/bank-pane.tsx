/** @module 책임: 고객에게 보일 입금 계좌 세 칸(은행·계좌번호·예금주)의 폼·칸별 판정 연결·저장 명령과 결과 글을 소유한다(ADR 0089 결정 7, #410). */
'use client';

import { useIsMutating, useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import {
  putOperatorContactSetting,
  type BankAccount,
  type OperatorContactSettingV1Response
} from '@/api/operator';
import { useAppForm } from '@/shared/ui/form';
import { Icons } from '@/shared/ui/icons';

import {
  BANK_FIELD_KEYS,
  bankDraft,
  bankFieldsOf,
  bankLineText,
  type BankFieldKey
} from '../utils/contact-form';
import { CONTACT_SETTING_MUTATION_KEY } from '../utils/contact-setting-mutation';
import { SettingPane, type PaneResult } from './setting-pane';

interface BankPaneProps {
  readonly saved: OperatorContactSettingV1Response;
  readonly onSaved: (next: OperatorContactSettingV1Response) => void;
}

interface FieldSpec {
  readonly label: string;
  readonly placeholder: string | undefined;
  readonly maxLength: number;
  readonly numeric: boolean;
}

/** maxLength는 계약 `bankAccountSchema`의 최대 길이와 같다. 넘게 적고 저장에서야 틀리지 않게 칸이 먼저 막는다. */
const FIELDS: Readonly<Record<BankFieldKey, FieldSpec>> = {
  bankName: { label: '은행', placeholder: undefined, maxLength: 20, numeric: false },
  accountNumber: {
    label: '계좌번호',
    placeholder: '000-0000-0000-00',
    maxLength: 30,
    numeric: true
  },
  accountHolder: { label: '예금주', placeholder: undefined, maxLength: 30, numeric: false }
};

export function BankPane({ saved, onSaved }: BankPaneProps) {
  const [result, setResult] = useState<PaneResult>(null);

  const save = useMutation({
    mutationKey: CONTACT_SETTING_MUTATION_KEY,
    mutationFn: (bankAccount: BankAccount | null) =>
      // 전화번호는 이 칸이 아니라 저장된 값을 그대로 보낸다. 다른 칸에 적다 만 글이 함께 저장되지 않게 한다.
      putOperatorContactSetting({ phoneNumber: saved.contact.phoneNumber, bankAccount }),
    onSuccess: (next) => {
      onSaved(next);
      // 서버가 다듬은 꼴(저장된 값)로 칸을 맞춘다.
      form.reset(bankFieldsOf(next.contact.bankAccount));
      setResult({
        kind: 'done',
        text: next.contact.bankAccount === null ? '입금 계좌를 지웠어요' : '저장했어요'
      });
    },
    onError: () => setResult({ kind: 'failed' })
  });
  const locked =
    useIsMutating({ mutationKey: CONTACT_SETTING_MUTATION_KEY }) > 0 && !save.isPending;

  const form = useAppForm({
    defaultValues: bankFieldsOf(saved.contact.bankAccount),
    validators: {
      onSubmit: ({ value }) => {
        const draft = bankDraft(value);
        return draft.kind === 'invalid' ? { fields: draft.errors } : undefined;
      }
    },
    // 고치면 앞 저장의 결과 글은 지금 칸과 맞지 않으므로 지운다.
    listeners: { onChange: () => setResult(null) },
    onSubmit: ({ value }) => {
      if (locked) return;
      setResult(null);
      const draft = bankDraft(value);
      save.mutate(draft.kind === 'valid' ? draft.value : null);
    }
  });

  const preview = (
    <form.Subscribe selector={(state) => state.values}>
      {(fields) => {
        const draft = bankDraft(fields);
        return draft.kind === 'valid' ? (
          <span className='inline-flex items-center gap-1.5'>
            <Icons.bank aria-hidden className='size-4 text-ink-3' />
            입금 계좌 <span className='tabular-nums'>{bankLineText(draft.value)}</span>
          </span>
        ) : null;
      }}
    </form.Subscribe>
  );

  return (
    <SettingPane
      form={form}
      title='입금 계좌'
      preview={preview}
      saving={save.isPending}
      locked={locked}
      result={result}
    >
      {BANK_FIELD_KEYS.map((key) => {
        const spec = FIELDS[key];
        return (
          <form.AppField key={key} name={key}>
            {(field) => (
              <field.TextField
                label={spec.label}
                autoComplete='off'
                spellCheck={false}
                maxLength={spec.maxLength}
                inputMode={spec.numeric ? 'numeric' : undefined}
                placeholder={spec.placeholder}
                className={spec.numeric ? 'max-w-80 tabular-nums' : 'max-w-80'}
              />
            )}
          </form.AppField>
        );
      })}
    </SettingPane>
  );
}
