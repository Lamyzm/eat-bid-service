/** @module 책임: 고객에게 보일 입금 계좌 세 칸(은행·계좌번호·예금주)의 입력·판정·저장 명령과 결과 글을 소유한다(ADR 0089 결정 7, #410). */
'use client';

import { useMutation } from '@tanstack/react-query';
import { useId, useState } from 'react';

import {
  putOperatorContactSetting,
  type BankAccount,
  type OperatorContactSettingV1Response
} from '@/api/operator';
import { Icons } from '@/shared/ui/icons';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';

import { bankDraft, bankFieldsOf, bankLineText, type BankFields } from '../utils/contact-form';
import { SettingPane, type PaneMessage } from './setting-pane';

interface BankPaneProps {
  readonly saved: OperatorContactSettingV1Response;
  readonly onSaved: (next: OperatorContactSettingV1Response) => void;
}

const FIELDS: readonly {
  readonly key: keyof BankFields;
  readonly label: string;
  readonly placeholder: string | undefined;
  readonly numeric: boolean;
}[] = [
  { key: 'bankName', label: '은행', placeholder: undefined, numeric: false },
  { key: 'accountNumber', label: '계좌번호', placeholder: '000-0000-0000-00', numeric: true },
  { key: 'accountHolder', label: '예금주', placeholder: undefined, numeric: false }
];

const INVALID_TEXT = {
  partial: '은행·계좌번호·예금주를 모두 적거나 모두 비워 주세요.',
  invalid: '계좌번호는 숫자와 -만 적어 주세요.'
} as const;

export function BankPane({ saved, onSaved }: BankPaneProps) {
  const id = useId();
  const [fields, setFields] = useState<BankFields>(() => bankFieldsOf(saved.contact.bankAccount));
  const [message, setMessage] = useState<PaneMessage>(null);
  const draft = bankDraft(fields);
  const showInvalid =
    (draft.kind === 'partial' || draft.kind === 'invalid') && message?.tone === 'error';

  const save = useMutation({
    mutationFn: (bankAccount: BankAccount | null) =>
      // 전화번호는 이 칸이 아니라 저장된 값을 그대로 보낸다. 다른 칸에 적다 만 글이 함께 저장되지 않게 한다.
      putOperatorContactSetting({ phoneNumber: saved.contact.phoneNumber, bankAccount }),
    onSuccess: (next) => {
      onSaved(next);
      setFields(bankFieldsOf(next.contact.bankAccount));
      setMessage({
        tone: 'done',
        text: next.contact.bankAccount === null ? '입금 계좌를 지웠어요.' : '저장했어요.'
      });
    },
    onError: () =>
      setMessage({ tone: 'error', text: '저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.' })
  });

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
      message={message}
      onSubmit={() => {
        if (draft.kind === 'partial' || draft.kind === 'invalid') {
          setMessage({ tone: 'error', text: INVALID_TEXT[draft.kind] });
          return;
        }
        setMessage(null);
        save.mutate(draft.kind === 'valid' ? draft.value : null);
      }}
    >
      {FIELDS.map((field) => (
        <div key={field.key} className='grid gap-1.5'>
          <Label htmlFor={`${id}-${field.key}`}>{field.label}</Label>
          <Input
            id={`${id}-${field.key}`}
            name={field.key}
            autoComplete='off'
            spellCheck={false}
            inputMode={field.numeric ? 'numeric' : undefined}
            placeholder={field.placeholder}
            className={field.numeric ? 'max-w-80 tabular-nums' : 'max-w-80'}
            value={fields[field.key]}
            aria-invalid={showInvalid || undefined}
            onChange={(event) => {
              const value = event.target.value;
              setFields((current) => ({ ...current, [field.key]: value }));
              if (message !== null) setMessage(null);
            }}
          />
        </div>
      ))}
    </SettingPane>
  );
}
