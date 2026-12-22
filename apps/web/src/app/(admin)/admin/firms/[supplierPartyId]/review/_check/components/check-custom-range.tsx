/**
 * @module 책임: 다시 계산한 성적을 볼 개찰 달 범위를 직접 고르는 폼(시작 월·종료 월·조회하기, #1041)이다. 조회하기를 누르면 그 범위를 주소에 싣고
 * 서버 화면이 다시 그린다. 뒤집힌 범위는 막는다. 달 목록은 shadcn Select로 그린다(옛 성적 화면의 브라우저 기본 select를 옮기며 바꿨다, #1176).
 */
'use client';

import { useRouter } from 'next/navigation';

import { FormFieldError, useAppForm, useFieldContext, useFieldWiring } from '@/shared/ui/form';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';

import { buildReviewRoute } from '@/app/(admin)/admin/firms/[supplierPartyId]/review/_utils/review-search';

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
  const items = Object.fromEntries(months.map((month) => [month.value, month.label]));
  return (
    <div className='grid gap-1'>
      <label htmlFor={wiring.inputId} className='text-label font-semibold text-ink-2'>
        {label}
      </label>
      <Select<string>
        items={items}
        name={field.name}
        value={field.state.value}
        onValueChange={(next) => {
          if (next !== null) field.handleChange(next);
        }}
      >
        <SelectTrigger
          id={wiring.inputId}
          size='sm'
          aria-invalid={wiring.invalid || undefined}
          aria-describedby={wiring.describedBy}
          onBlur={field.handleBlur}
          className='min-w-36 tabular-nums'
        >
          <SelectValue />
        </SelectTrigger>
        {/* 달이 스물 몇 개라 고른 달을 트리거 위에 겹쳐 세우면(기본) 목록이 위 머리까지 덮고 고른 달이 화살표에 가린다 — 아래로 펼친다.
            높이를 먼저 묶지 않으면 Base UI가 높이 제한 전의 긴 목록으로 위·아래 여유를 따져 공간이 더 넓은 위로 뒤집는다. */}
        <SelectContent alignItemWithTrigger={false} className='max-h-56'>
          {months.map((month) => (
            <SelectItem key={month.value} value={month.value} className='tabular-nums'>
              {month.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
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
          firmId: range.firmId,
          months: range.trendMonths,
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
