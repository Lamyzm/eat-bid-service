/** @module 책임: 고객에게 보일 입금 계좌 세 칸(은행·계좌번호·예금주)의 입력·칸별 판정·저장 명령과 결과 글을 소유한다(ADR 0089 결정 7, #410). */
'use client';

import { useIsMutating, useMutation } from '@tanstack/react-query';
import { useId, useState } from 'react';

import {
  putOperatorContactSetting,
  type BankAccount,
  type OperatorContactSettingV1Response
} from '@/api/operator';
import { Icons } from '@/shared/ui/icons';

import {
  BANK_FIELD_KEYS,
  bankDraft,
  bankFieldsOf,
  bankLineText,
  type BankErrors,
  type BankFieldKey,
  type BankFields
} from '../utils/contact-form';
import { CONTACT_SETTING_MUTATION_KEY } from '../utils/contact-setting-mutation';
import { SettingField } from './setting-field';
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
  const id = useId();
  const [fields, setFields] = useState<BankFields>(() => bankFieldsOf(saved.contact.bankAccount));
  const [errors, setErrors] = useState<BankErrors>({});
  const [result, setResult] = useState<PaneResult>(null);
  const draft = bankDraft(fields);

  const save = useMutation({
    mutationKey: CONTACT_SETTING_MUTATION_KEY,
    mutationFn: (bankAccount: BankAccount | null) =>
      // 전화번호는 이 칸이 아니라 저장된 값을 그대로 보낸다. 다른 칸에 적다 만 글이 함께 저장되지 않게 한다.
      putOperatorContactSetting({ phoneNumber: saved.contact.phoneNumber, bankAccount }),
    onSuccess: (next) => {
      onSaved(next);
      setFields(bankFieldsOf(next.contact.bankAccount));
      setResult({
        kind: 'done',
        text: next.contact.bankAccount === null ? '입금 계좌를 지웠어요' : '저장했어요'
      });
    },
    onError: () => setResult({ kind: 'failed' })
  });
  const locked =
    useIsMutating({ mutationKey: CONTACT_SETTING_MUTATION_KEY }) > 0 && !save.isPending;

  const preview =
    draft.kind === 'valid' ? (
      <span className='inline-flex items-center gap-1.5'>
        <Icons.bank aria-hidden className='size-4 text-ink-3' />
        입금 계좌 <span className='tabular-nums'>{bankLineText(draft.value)}</span>
      </span>
    ) : (
      <span className='text-ink-3'>보이지 않음</span>
    );

  return (
    <SettingPane
      title='입금 계좌'
      places='입금 확인 전 · 이용권 만료 · 만료일 칩(연장 문의)'
      preview={preview}
      saving={save.isPending}
      locked={locked}
      result={result}
      onSubmit={() => {
        setResult(null);
        if (draft.kind === 'invalid') {
          setErrors(draft.errors);
          const first = BANK_FIELD_KEYS.find((key) => draft.errors[key] !== undefined);
          if (first !== undefined) document.getElementById(`${id}-${first}`)?.focus();
          return;
        }
        setErrors({});
        save.mutate(draft.kind === 'valid' ? draft.value : null);
      }}
    >
      {BANK_FIELD_KEYS.map((key) => {
        const field = FIELDS[key];
        return (
          <SettingField
            key={key}
            id={`${id}-${key}`}
            label={field.label}
            error={errors[key]}
            name={key}
            autoComplete='off'
            spellCheck={false}
            maxLength={field.maxLength}
            inputMode={field.numeric ? 'numeric' : undefined}
            placeholder={field.placeholder}
            className={field.numeric ? 'max-w-80 tabular-nums' : 'max-w-80'}
            value={fields[key]}
            onChange={(event) => {
              const value = event.target.value;
              setFields((current) => ({ ...current, [key]: value }));
              setErrors((current) => ({ ...current, [key]: undefined }));
              setResult(null);
            }}
          />
        );
      })}
    </SettingPane>
  );
}
