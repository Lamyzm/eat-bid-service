/**
 * @module 책임: 통화가 끝난 뒤 남길 결과, 어려워하는 점, 다시 연락할 날, 메모를 적는 칸을 그린다. 적은 값은 화면이 넘긴 폼이 갖고, 저장과 이동은
 * 화면이 한다(#1693).
 */
'use client';

import { useEffect, useId, useRef } from 'react';

import { maxOperatorNoteBodyLength } from '@/api/operator';
import { CALL_RESULT_TEXT } from '@/app/(admin)/admin/firms/_call-list/utils/contact-text';
import { ChoiceChips } from '@/shared/ui/choice-chips';
import { FormFieldError, fieldMessages } from '@/shared/ui/form';

import type { AfterSave, ResultForm } from '../hooks/use-result-form';
import { RESULTS, resultEffect } from '../utils/result-draft';
import { ContactDayField } from './contact-day-field';
import { DifficultyField } from './difficulty-field';

const LABEL = 'text-control font-bold';
const RESULT_CHOICES = RESULTS.map((value) => ({ value, label: CALL_RESULT_TEXT[value] }));

interface ResultPanelProps {
  readonly draft: ResultForm;
  readonly today: string;
  /** 이어서 전화할 업체다. 없으면 목록으로만 간다. */
  readonly next: { readonly name: string; readonly placeText: string } | null;
  readonly saving: boolean;
  readonly blocked: boolean;
}

export function ResultPanel({ draft, today, next, saving, blocked }: ResultPanelProps) {
  const id = useId();
  const { form, pickResult } = draft;
  const title = useRef<HTMLHeadingElement>(null);
  // 누른 단추가 대본과 함께 사라진다. 초점을 새 칸의 처음으로 옮겨 이어서 읽히게 한다.
  useEffect(() => title.current?.focus(), []);
  const save = (to: AfterSave, label: string, primary: boolean) => (
    <form.Subscribe selector={({ values }) => values.to}>
      {(chosen) => (
        <form.SubmitButton
          variant={primary ? 'default' : 'outline'}
          loading={saving && chosen === to}
          disabled={blocked || saving}
          onClick={() => form.setFieldValue('to', to)}
          className='w-full min-w-0 px-2'
        >
          {label}
        </form.SubmitButton>
      )}
    </form.Subscribe>
  );
  return (
    <form.AppForm>
      <form.FormFrame
        blocked={blocked || saving}
        aria-label='통화 결과 저장'
        className='flex min-h-full flex-col gap-3.5 p-4.5'
      >
        <form.AppField
          name='result'
          validators={{
            onSubmit: ({ value }) => (value === null ? '통화 결과를 골라 주세요' : undefined)
          }}
        >
          {(field) => {
            const { value, meta } = field.state;
            const invalid = meta.errors.length > 0;
            return (
              <div className='grid gap-2'>
                <h2
                  ref={title}
                  id={`${id}-result`}
                  tabIndex={-1}
                  className={`${LABEL} outline-none`}
                >
                  통화 결과
                </h2>
                <ChoiceChips
                  labelledBy={`${id}-result`}
                  choices={RESULT_CHOICES}
                  value={value}
                  onValueChange={pickResult}
                  invalid={invalid}
                  describedBy={invalid ? `${id}-missing` : `${id}-effect`}
                />
                {/* 한 줄을 늘 비워 둔다. 결과를 바꿔도 아래 칸이 움직이지 않는다. */}
                <div className='min-h-5'>
                  {invalid ? (
                    <FormFieldError id={`${id}-missing`} errors={fieldMessages(meta.errors)} />
                  ) : (
                    <p id={`${id}-effect`} aria-live='polite' className='text-label text-ink-2'>
                      {resultEffect(value)}
                    </p>
                  )}
                </div>
              </div>
            );
          }}
        </form.AppField>
        <div className='grid gap-2'>
          <h3 id={`${id}-difficulties`} className={LABEL}>
            어려워하는 점
          </h3>
          <form.AppField name='difficulties'>
            {(field) => (
              <DifficultyField
                labelledBy={`${id}-difficulties`}
                value={field.state.value}
                onChange={field.handleChange}
              />
            )}
          </form.AppField>
        </div>
        <div className='grid gap-2'>
          <h3 id={`${id}-day`} className={LABEL}>
            다시 연락할 날
          </h3>
          <form.Subscribe selector={({ values }) => values.result === 'refused'}>
            {(refused) => (
              <form.AppField name='day'>
                {(field) => (
                  <ContactDayField
                    labelledBy={`${id}-day`}
                    on={field.state.value.on}
                    today={today}
                    disabled={refused}
                    onPick={(on) => field.handleChange({ on, picked: true })}
                  />
                )}
              </form.AppField>
            )}
          </form.Subscribe>
        </div>
        <form.AppField name='memo'>
          {(field) => (
            <field.TextField
              label='한 줄 메모'
              fieldClassName='gap-2'
              labelClassName={LABEL}
              maxLength={maxOperatorNoteBodyLength}
              autoComplete='off'
              className='h-11'
            />
          )}
        </form.AppField>
        <div className='mt-auto grid gap-3'>
          {next === null ? null : (
            <p className='text-control break-keep wrap-anywhere text-ink-2'>
              다음 업체{' '}
              <span className='font-bold text-ink-1'>
                {next.name} · {next.placeText}
              </span>
            </p>
          )}
          {next === null ? (
            save('list', '저장하고 목록으로', true)
          ) : (
            <div className='grid grid-cols-2 gap-2'>
              {save('next-call', '저장하고 다음 업체로', true)}
              {save('list', '저장하고 목록으로', false)}
            </div>
          )}
        </div>
      </form.FormFrame>
    </form.AppForm>
  );
}
