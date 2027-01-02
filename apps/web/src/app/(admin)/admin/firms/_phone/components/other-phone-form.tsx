/** @module 책임: 네 칸에 없는 곳에서 찾은 번호, 찾은 곳, 기타일 때의 직접 적는 칸을 그린다(#1689·#1685). 저장은 판이 한다. */
'use client';

import { customerStateCopy } from '@eatbid/state-words';
import { useId, type Ref } from 'react';

import { operatorFirmPhoneSourceTextMaxLength } from '@/api/operator';
import { FieldLabel } from '@/shared/ui/field';
import { FormFieldError, fieldMessages } from '@/shared/ui/form';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';

import { useOtherPhoneForm, type OtherPhone } from '../hooks/use-other-phone-form';
import { phoneNumberError } from '../utils/phone-number';
import { otherSourceOf, type OtherSourceKind } from '../utils/phone-source';

const CHOOSE_SOURCE = '번호 출처를 골라 주세요';
const WRITE_SOURCE = '번호를 찾은 곳을 적어 주세요';
const LABEL = 'text-label text-ink-2';

interface OtherPhoneFormProps {
  readonly sources: readonly { readonly value: OtherSourceKind; readonly label: string }[];
  readonly numberRef: Ref<HTMLInputElement>;
  readonly saving: boolean;
  readonly blocked: boolean;
  readonly failed: boolean;
  readonly onSubmit: (phone: OtherPhone) => void;
}

export function OtherPhoneForm({
  sources,
  numberRef,
  saving,
  blocked,
  failed,
  onSubmit
}: OtherPhoneFormProps) {
  const id = useId();
  const form = useOtherPhoneForm(onSubmit);
  return (
    <form.AppForm>
      <form.FormFrame
        blocked={blocked}
        aria-label='다른 곳에서 찾은 번호 저장'
        className='grid gap-3 border-t border-line p-4 @xl/phones:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] @xl/phones:items-start'
      >
        <form.AppField
          name='number'
          validators={{ onSubmit: ({ value }) => phoneNumberError(value) }}
        >
          {(field) => (
            <field.TextField
              ref={numberRef}
              label='전화번호'
              fieldClassName='gap-1.5'
              labelClassName={LABEL}
              readOnly={saving}
              inputMode='tel'
              autoComplete='off'
              className='h-11'
            />
          )}
        </form.AppField>
        <div className='grid gap-3'>
          <form.AppField
            name='source'
            validators={{ onSubmit: ({ value }) => (value === null ? CHOOSE_SOURCE : undefined) }}
          >
            {(field) => {
              const invalid = field.state.meta.errors.length > 0;
              return (
                <div className='group/field grid gap-1.5' data-invalid={invalid || undefined}>
                  <FieldLabel
                    id={`${id}-source`}
                    htmlFor={`${id}-source-pick`}
                    className={`${LABEL} group-data-[invalid=true]/field:text-destructive`}
                  >
                    번호 출처
                  </FieldLabel>
                  <Select<OtherSourceKind | null>
                    items={Object.fromEntries(sources.map(({ value, label }) => [value, label]))}
                    value={field.state.value}
                    onValueChange={field.handleChange}
                    disabled={saving}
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
                      {sources.map(({ value, label }) => (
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
                      otherSourceOf('other', value) === null ? WRITE_SOURCE : undefined
                  }}
                >
                  {(field) => (
                    <field.TextField
                      label='번호를 찾은 곳'
                      fieldClassName='gap-1.5'
                      labelClassName={LABEL}
                      maxLength={operatorFirmPhoneSourceTextMaxLength}
                      readOnly={saving}
                      autoComplete='off'
                      className='h-11'
                    />
                  )}
                </form.AppField>
              ) : null
            }
          </form.Subscribe>
        </div>
        {/* 넓으면 이름표 한 줄만큼 내려 입력과 나란히 선다. */}
        <form.SubmitButton variant='outline' loading={saving} className='h-11 @xl/phones:mt-6.5'>
          저장
        </form.SubmitButton>
        {failed ? (
          <p role='alert' className='text-label text-danger @xl/phones:col-span-full'>
            {customerStateCopy('cell.save-failed').title}
          </p>
        ) : null}
      </form.FormFrame>
    </form.AppForm>
  );
}
