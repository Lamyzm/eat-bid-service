/**
 * @module 책임: 다시 계산한 성적을 볼 개찰 달 범위를 직접 고르는 폼(시작 월·종료 월·조회하기, #1041)이다. 조회하기를 누르면 그 범위를 주소에 싣고
 * 서버 화면이 다시 그린다. 뒤집힌 범위는 막는다.
 */
'use client';

import { useRouter } from 'next/navigation';

import { FormFieldError, useAppForm, useFieldContext, useFieldWiring } from '@/shared/ui/form';

import { buildReviewRoute } from '@/app/(workspace)/review/_utils/review-search';

import type { CheckRangeView } from '../utils/check-range';

function MonthSelect({
  label,
  months
}: {
  readonly label: string;
  readonly months: CheckRangeView['months'];
}) {
  const field = useFieldContext<string>();
  const wiring = useFieldWiring(false);
  return (
    <div className='grid gap-1'>
      <label htmlFor={wiring.inputId} className='text-label font-semibold text-ink-2'>
        {label}
      </label>
      <select
        id={wiring.inputId}
        name={field.name}
        value={field.state.value}
        aria-invalid={wiring.invalid || undefined}
        aria-describedby={wiring.describedBy}
        onChange={(event) => field.handleChange(event.target.value)}
        onBlur={field.handleBlur}
        className='h-10 rounded-control border border-line-2 bg-card px-3 text-body text-ink-1 tabular-nums'
      >
        {months.map((month) => (
          <option key={month.value} value={month.value}>
            {month.label}
          </option>
        ))}
      </select>
      {wiring.invalid ? <FormFieldError id={wiring.errorId} errors={wiring.messages} /> : null}
    </div>
  );
}

export function CheckCustomRange({ range }: { readonly range: CheckRangeView }) {
  const router = useRouter();
  const form = useAppForm({
    defaultValues: { from: range.range.from, to: range.range.to },
    onSubmit: ({ value }) => {
      router.push(
        buildReviewRoute({
          months: range.trendMonths,
          business: null,
          firm: range.firmId,
          checkFrom: value.from,
          checkTo: value.to
        }),
        { scroll: false }
      );
    }
  });
  return (
    <form.AppForm>
      <form.FormFrame aria-label='기간 직접 고르기' className='mt-3 flex flex-wrap items-end gap-3'>
        <form.AppField name='from'>
          {() => <MonthSelect label='시작 월' months={range.months} />}
        </form.AppField>
        <form.AppField
          name='to'
          validators={{
            onSubmit: ({ value, fieldApi }) =>
              value < fieldApi.form.getFieldValue('from')
                ? '종료 월은 시작 월 이후로 골라 주세요.'
                : undefined
          }}
        >
          {() => <MonthSelect label='종료 월' months={range.months} />}
        </form.AppField>
        <form.SubmitButton size='sm'>조회하기</form.SubmitButton>
      </form.FormFrame>
    </form.AppForm>
  );
}
