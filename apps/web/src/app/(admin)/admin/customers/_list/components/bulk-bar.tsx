/**
 * @module 책임: 고른 고객을 같은 기간·사유로 한 번에 연장하는 줄을 그린다(admin-area §7.2). 지난번 기간이 다른 고객을 누르기 전에 이름으로 보인다.
 * 기간과 사유는 폼 틀이 갖는다(#884).
 */
'use client';

import { useEffect, useRef } from 'react';

import type { AccountPassGrantReason, OperatorCustomerSummary } from '@/api/operator';
import { GRANT_REASON_TEXT } from '@/app/(admin)/admin/customers/_utils/present-customer';
import { Button } from '@/shared/ui/button';

import { useBulkExtendForm } from '../hooks/use-bulk-extend-form';
import type { BulkTerm } from '../hooks/use-bulk-extension';
import { differingPeriodText } from '../utils/last-period';
import { OptionSelect } from './option-select';

const MONTH_OPTIONS = [1, 3, 6, 12].map((months) => ({
  value: String(months),
  label: `${months}달`
}));
const REASON_OPTIONS = (Object.keys(GRANT_REASON_TEXT) as AccountPassGrantReason[]).map(
  (reason) => ({ value: reason, label: GRANT_REASON_TEXT[reason] })
);

interface BulkBarProps {
  readonly customers: readonly OperatorCustomerSummary[];
  /** 고르기 칸으로는 보이지 않는 고객이다. 다시 보내기 전에 이름으로 말한다. */
  readonly unseen: readonly OperatorCustomerSummary[];
  readonly nameOf: (customer: OperatorCustomerSummary) => string;
  readonly pending: boolean;
  /** 보내지 못했다. 이 줄이 그대로 남아 다시 보낸다. */
  readonly failed: boolean;
  readonly takeFocus: boolean;
  readonly onSend: (term: BulkTerm) => void;
  readonly onCancel: () => void;
}

export function BulkBar({
  customers,
  unseen,
  nameOf,
  pending,
  failed,
  takeFocus,
  onSend,
  onCancel
}: BulkBarProps) {
  const form = useBulkExtendForm(onSend);
  const unseenNames = unseen.map(nameOf).join(', ');
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (takeFocus) bar.current?.focus();
  }, [takeFocus]);

  return (
    <div
      ref={bar}
      tabIndex={-1}
      role='region'
      aria-label='일괄 연장'
      data-slot='bulk-bar'
      className='flex min-h-11 flex-wrap items-center gap-x-2.5 gap-y-2 rounded-control outline-none focus-visible:ring-2 focus-visible:ring-ring'
    >
      <form.AppForm>
        {/* 폼은 자리를 차지하지 않는다(contents) — 도구 줄의 한 줄 배치와 간격이 칸마다 그대로 걸린다. */}
        <form.FormFrame blocked={pending} className='contents'>
          <span className='text-control font-bold'>고객 {customers.length}명 선택</span>
          <form.Subscribe selector={(state) => state.values.months}>
            {(months) => (
              // 기간을 잘못 일괄 연장하지 않게 하는 유일한 안내다. 두 줄까지 줄 높이 안에서 보이고, 더 길면 아래로 늘어난다.
              <p className='min-w-48 flex-1 text-table leading-snug break-keep text-ink-2'>
                {failed ? (
                  <span role='alert' className='me-2 font-semibold text-danger'>
                    {unseenNames === ''
                      ? '연장하지 못했어요'
                      : `연장하지 못했어요 · ${unseenNames}`}
                  </span>
                ) : null}
                {differingPeriodText(customers, Number(months), nameOf)}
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
              <form.SubmitButton className='h-11' loading={pending} disabled={reason === null}>
                {failed ? '다시 시도' : '연장'}
                <span className='sr-only'> 선택한 고객 {customers.length}명</span>
              </form.SubmitButton>
            )}
          </form.Subscribe>
          <Button
            type='button'
            variant='outline'
            className='h-11'
            disabled={pending}
            onClick={onCancel}
          >
            취소
          </Button>
        </form.FormFrame>
      </form.AppForm>
    </div>
  );
}
