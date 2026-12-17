/** @module 책임: 고객에게 보일 입금 계좌 세 칸(은행·계좌번호·예금주)과 그 미리보기 줄을 설정 칸 틀 안에 그린다(ADR 0089 결정 7, #410). */
'use client';

import type { OperatorContactSettingV1Response } from '@/api/operator';
import { Icons } from '@/shared/ui/icons';

import { useBankSettingForm } from '../hooks/use-bank-setting-form';
import { BANK_FIELD_KEYS, bankDraft, bankLineText, type BankFieldKey } from '../utils/contact-form';
import { SettingPane } from './setting-pane';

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
  const { form, saving, locked, result } = useBankSettingForm({ saved, onSaved });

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
      saving={saving}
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
                fieldClassName='gap-1.5'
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
