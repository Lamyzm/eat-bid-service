/**
 * @module 책임: 고른 고객을 같은 기간·사유로 한 번에 연장하는 줄을 도구 줄 자리에 그린다(admin-area §7.2). 지난번 기간이 다른 곳을 누르기 전에
 * 이름으로 보이고, 보낸 뒤에는 같은 자리에 몇 곳을 연장했는지 남긴다. 기간·사유와 보내기는 폼 틀이 갖는다(#884).
 */
'use client';

import type { Temporal } from '@eatbid/domain';

import type { AccountPassGrantReason, OperatorCustomerSummary } from '@/api/operator';
import { OptionSelect } from '@/app/(admin)/admin/customers/_components/option-select';
import { differingLastPeriods } from '@/app/(admin)/admin/customers/_utils/extension-plan';
import { GRANT_REASON_TEXT } from '@/app/(admin)/admin/customers/_utils/present-customer';
import { Button } from '@/shared/ui/button';

import { useBulkExtendForm } from '../hooks/use-bulk-extend-form';
import { BulkResult } from './bulk-result';

const MONTH_OPTIONS = [1, 3, 6, 12].map((months) => ({
  value: String(months),
  label: `${months}달`
}));
const REASON_OPTIONS = (Object.keys(GRANT_REASON_TEXT) as AccountPassGrantReason[]).map(
  (reason) => ({ value: reason, label: GRANT_REASON_TEXT[reason] })
);

interface BulkBarProps {
  readonly selected: readonly OperatorCustomerSummary[];
  readonly nameOf: (customer: OperatorCustomerSummary) => string;
  readonly today: Temporal.PlainDate;
  /** 저장된 바로 뒤, 목록을 다시 읽기 전에 부른다. */
  readonly onExtended: (workspaceIds: readonly string[]) => void;
  readonly onClose: () => void;
}

export function BulkBar({ selected, nameOf, today, onExtended, onClose }: BulkBarProps) {
  const { form, bulk, sent } = useBulkExtendForm({ selected, onExtended });

  if (bulk.data !== undefined) {
    return (
      <BulkResult
        result={bulk.data}
        customers={sent}
        nameOf={nameOf}
        today={today}
        onClose={onClose}
      />
    );
  }

  const names = new Map(selected.map((customer) => [customer.workspaceId, nameOf(customer)]));
  return (
    <div
      role='region'
      aria-label='일괄 연장'
      data-slot='bulk-bar'
      className='flex min-h-11 flex-wrap items-center gap-x-2.5 gap-y-2'
    >
      <form.AppForm>
        {/* 폼은 자리를 차지하지 않는다(contents) — 도구 줄의 한 줄 배치와 간격이 칸마다 그대로 걸린다. */}
        <form.FormFrame blocked={bulk.isPending} className='contents'>
          <span className='text-control font-bold'>{selected.length}곳 선택</span>
          <form.Subscribe selector={(state) => state.values.months}>
            {(months) => (
              // 기간을 잘못 일괄 연장하지 않게 하는 유일한 안내다. 두 줄까지 줄 높이 안에서 보이고, 더 길면 아래로 늘어난다.
              <p className='min-w-48 flex-1 text-table leading-snug break-keep text-ink-2'>
                {differingText(selected, Number(months), names)}
              </p>
            )}
          </form.Subscribe>
          <form.AppField name='months'>
            {(field) => (
              <OptionSelect
                label='연장 기간'
                size='default'
                options={MONTH_OPTIONS}
                value={field.state.value}
                onValueChange={field.handleChange}
                className='data-[size=default]:h-11'
              />
            )}
          </form.AppField>
          <form.AppField name='reason'>
            {(field) => (
              <OptionSelect
                label='사유'
                size='default'
                placeholder='사유'
                options={REASON_OPTIONS}
                value={field.state.value}
                onValueChange={field.handleChange}
                className='data-[size=default]:h-11'
              />
            )}
          </form.AppField>
          <form.Subscribe selector={(state) => state.values.reason}>
            {(reason) => (
              <form.SubmitButton
                className='h-11'
                loading={bulk.isPending}
                disabled={reason === null}
              >
                연장<span className='sr-only'> 선택한 {selected.length}곳</span>
              </form.SubmitButton>
            )}
          </form.Subscribe>
          <Button type='button' variant='outline' className='h-11' onClick={onClose}>
            취소
          </Button>
        </form.FormFrame>
      </form.AppForm>
    </div>
  );
}

function differingText(
  selected: readonly OperatorCustomerSummary[],
  months: number,
  names: ReadonlyMap<string, string>
): string {
  const differing = differingLastPeriods(selected, months);
  if (differing.length === 0) return '';
  const each = differing.map(
    (item) =>
      `${names.get(item.workspaceId) ?? ''} ${item.months === null ? '직접' : `${item.months}달`}`
  );
  return `지난번 기간이 다른 곳 · ${each.join(', ')}`;
}
