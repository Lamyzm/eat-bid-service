/**
 * @module 책임: 번호 출처가 비어 있는 업체와 통화하기 전에, 번호를 어디에서 찾았는지 고르게 한다. 상대가 물으면 답할 말이라 대본보다 먼저 보인다(#1693).
 */
'use client';

import { useId } from 'react';

import { operatorFirmPhoneSourceTextMaxLength } from '@/api/operator';
import {
  PHONE_SOURCES,
  phoneSourceOf
} from '@/app/(admin)/admin/firms/[supplierPartyId]/_firm/utils/phone-source';
import { ChoiceChips } from '@/shared/ui/choice-chips';
import { FormFieldError, fieldMessages } from '@/shared/ui/form';

import { usePhoneSource } from '../hooks/use-phone-source';

interface PhoneSourceFormProps {
  readonly supplierPartyId: string;
  readonly phone: { readonly phoneNumber: string; readonly updatedAt: string };
}

export function PhoneSourceForm({ supplierPartyId, phone }: PhoneSourceFormProps) {
  const id = useId();
  const { form, saving } = usePhoneSource(supplierPartyId, phone);
  return (
    <form.AppForm>
      <form.FormFrame
        blocked={saving}
        aria-label='번호 출처 저장'
        className='grid content-start gap-3 p-4.5'
      >
        <h2
          id={`${id}-title`}
          tabIndex={-1}
          className='text-section font-extrabold tracking-tight outline-none'
        >
          번호 출처 고르기
        </h2>
        <p className='text-control text-ink-2'>
          {phone.phoneNumber}의 출처를 아직 고르지 않았어요. 출처를 고르면 통화 대본이 나와요.
        </p>
        <form.AppField
          name='source'
          validators={{
            onSubmit: ({ value }) => (value === null ? '번호 출처를 골라 주세요' : undefined)
          }}
        >
          {(field) => {
            const invalid = field.state.meta.errors.length > 0;
            return (
              <div className='grid gap-1.5'>
                <ChoiceChips
                  labelledBy={`${id}-title`}
                  choices={PHONE_SOURCES}
                  value={field.state.value}
                  onValueChange={field.handleChange}
                  invalid={invalid}
                  describedBy={invalid ? `${id}-missing` : undefined}
                />
                <FormFieldError
                  id={`${id}-missing`}
                  errors={fieldMessages(field.state.meta.errors)}
                />
              </div>
            );
          }}
        </form.AppField>
        <form.Subscribe selector={(state) => state.values.source === 'other'}>
          {(other) =>
            other ? (
              <form.AppField
                name='sourceText'
                validators={{
                  onSubmit: ({ value }) =>
                    phoneSourceOf('other', value) === null
                      ? '번호를 찾은 곳을 적어 주세요'
                      : undefined
                }}
              >
                {(field) => (
                  <field.TextField
                    label='번호를 찾은 곳'
                    fieldClassName='gap-1.5'
                    labelClassName='text-label text-ink-2'
                    maxLength={operatorFirmPhoneSourceTextMaxLength}
                    autoComplete='off'
                    className='h-11'
                  />
                )}
              </form.AppField>
            ) : null
          }
        </form.Subscribe>
        <form.SubmitButton loading={saving}>출처 저장</form.SubmitButton>
      </form.FormFrame>
    </form.AppForm>
  );
}
