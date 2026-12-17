/** @module 책임: 고객에게 보일 운영자 전화번호 칸과 그 미리보기 줄을 설정 칸 틀 안에 그린다(ADR 0089 결정 7, 사용자 결정 D). */
'use client';

import type { OperatorContactSettingV1Response } from '@/api/operator';
import { Icons } from '@/shared/ui/icons';

import { usePhoneSettingForm } from '../hooks/use-phone-setting-form';
import { phoneDraft } from '../utils/contact-form';
import { SettingPane } from './setting-pane';

interface PhonePaneProps {
  readonly saved: OperatorContactSettingV1Response;
  readonly onSaved: (next: OperatorContactSettingV1Response) => void;
}

export function PhonePane({ saved, onSaved }: PhonePaneProps) {
  const { form, saving, locked, result } = usePhoneSettingForm({ saved, onSaved });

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
      saving={saving}
      locked={locked}
      result={result}
    >
      <form.AppField name='phoneNumber'>
        {(field) => (
          <field.TextField
            label='전화번호'
            fieldClassName='gap-1.5'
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
