/** @module 책임: 업체 전화번호, 번호 출처, 기타일 때의 직접 적는 칸을 그린다(#1689). 저장과 지우기는 판이 한다. */
'use client';

import { useId, type ReactNode, type Ref } from 'react';

import { operatorFirmPhoneSourceTextMaxLength } from '@/api/operator';
import { FieldLabel } from '@/shared/ui/field';
import { FormFieldError, fieldMessages } from '@/shared/ui/form';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';

import { useFirmPhoneForm, type PhoneDraft, type PhoneToSave } from '../hooks/use-firm-phone-form';
import { firmPhoneError } from '../utils/firm-phone';
import { PHONE_SOURCES, phoneSourceOf, type PhoneSourceKind } from '../utils/phone-source';

const CHOOSE_SOURCE = '번호를 찾은 곳을 골라 주세요';
const WRITE_SOURCE = '번호를 찾은 곳을 적어 주세요';
const SOURCE_ITEMS = Object.fromEntries(PHONE_SOURCES.map(({ value, label }) => [value, label]));

interface PhoneFormProps {
  /** 고치는 번호다. 처음 적으면 null이다. */
  readonly phone: PhoneDraft | null;
  readonly numberRef: Ref<HTMLInputElement>;
  readonly saving: boolean;
  readonly blocked: boolean;
  readonly onSubmit: (phone: PhoneToSave) => void;
  /** `번호 저장` 옆에 서는 것이다. */
  readonly beside: ReactNode;
}

export function PhoneForm({ phone, numberRef, saving, blocked, onSubmit, beside }: PhoneFormProps) {
  const id = useId();
  const form = useFirmPhoneForm(phone, onSubmit);
  return (
    <form.AppForm>
      <form.FormFrame blocked={blocked} aria-label='업체 전화번호 저장' className='grid gap-3'>
        <form.AppField
          name='number'
          validators={{ onSubmit: ({ value }) => firmPhoneError(value) }}
        >
          {(field) => (
            <field.TextField
              ref={numberRef}
              label='업체 전화번호'
              fieldClassName='gap-1.5'
              labelClassName='text-label text-ink-2'
              inputMode='tel'
              autoComplete='off'
              className='h-11'
            />
          )}
        </form.AppField>
        <form.AppField
          name='source'
          validators={{
            onSubmit: ({ value }) => (value === null ? CHOOSE_SOURCE : undefined)
          }}
        >
          {(field) => {
            const invalid = field.state.meta.errors.length > 0;
            return (
              <div className='group/field grid gap-1.5' data-invalid={invalid || undefined}>
                <FieldLabel
                  id={`${id}-source`}
                  htmlFor={`${id}-source-pick`}
                  className='text-label text-ink-2 group-data-[invalid=true]/field:text-destructive'
                >
                  번호 출처
                </FieldLabel>
                <Select<PhoneSourceKind | null>
                  items={SOURCE_ITEMS}
                  value={field.state.value}
                  onValueChange={field.handleChange}
                >
                  <SelectTrigger
                    id={`${id}-source-pick`}
                    aria-labelledby={`${id}-source`}
                    aria-invalid={invalid || undefined}
                    aria-describedby={invalid ? `${id}-source-missing` : undefined}
                    className='w-full data-[size=default]:h-11'
                  >
                    <SelectValue placeholder='고르기' />
                  </SelectTrigger>
                  <SelectContent alignItemWithTrigger={false}>
                    {PHONE_SOURCES.map(({ value, label }) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormFieldError
                  id={`${id}-source-missing`}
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
                    phoneSourceOf('other', value) === null ? WRITE_SOURCE : undefined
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
        <div className='grid grid-cols-2 gap-2'>
          <form.SubmitButton loading={saving}>번호 저장</form.SubmitButton>
          {beside}
        </div>
      </form.FormFrame>
    </form.AppForm>
  );
}
