/**
 * @module 책임: 고른 고객을 같은 기간·사유로 한 번에 연장하는 검은 띠와 그 결과 표를 그린다(admin-area §7.2). 지난번 기간이 다른 곳을
 * 누르기 전에 이름으로 보이고, 같은 요청 id로 다시 보내면 실패한 고객만 다시 한다. 기간·사유와 보내기는 폼 틀이 갖는다(#884).
 */
'use client';

import type { Temporal } from '@eatbid/domain';

import type { AccountPassGrantReason, OperatorCustomerSummary } from '@/api/operator';
import { Button } from '@/shared/ui/button';

import { OptionSelect } from '@/app/(admin)/admin/customers/_components/option-select';
import { GRANT_REASON_TEXT } from '@/app/(admin)/admin/customers/_utils/present-customer';
import { useBulkExtendForm } from '../hooks/use-bulk-extend-form';
import { differingLastPeriods } from '../utils/extension-plan';
import { BulkResult } from './bulk-result';

const MONTH_OPTIONS = [1, 3, 6, 12].map((months) => ({
  value: String(months),
  label: `${months}달`
}));
const REASON_OPTIONS = (Object.keys(GRANT_REASON_TEXT) as AccountPassGrantReason[]).map(
  (reason) => ({
    value: reason,
    label: GRANT_REASON_TEXT[reason]
  })
);

interface BulkBandProps {
  readonly selected: readonly OperatorCustomerSummary[];
  readonly nameOf: (customer: OperatorCustomerSummary) => string;
  readonly today: Temporal.PlainDate;
  readonly onDone: () => void;
}

export function BulkBand({ selected, nameOf, today, onDone }: BulkBandProps) {
  const { form, bulk, sent } = useBulkExtendForm({ selected });

  if (bulk.data !== undefined) {
    return (
      <BulkResult
        result={bulk.data}
        customers={sent}
        nameOf={nameOf}
        today={today}
        onClose={onDone}
      />
    );
  }

  const names = new Map(selected.map((customer) => [customer.workspaceId, nameOf(customer)]));
  return (
    <div
      role='region'
      aria-label='일괄 연장'
      data-slot='bulk-band'
      className='flex flex-wrap items-center gap-3 rounded-control bg-ink-1 px-3.5 py-2.5 text-body text-panel'
    >
      <form.AppForm>
        {/* 폼은 자리를 차지하지 않는다(contents) — 띠의 한 줄 배치와 간격이 칸마다 그대로 걸린다. */}
        <form.FormFrame blocked={bulk.isPending} className='contents'>
          <span className='font-bold'>{selected.length}곳 선택</span>
          <span className='flex-1' />
          <form.Subscribe selector={(state) => state.values.months}>
            {(months) => {
              const differing = differingLastPeriods(selected, Number(months));
              // 기간을 잘못 일괄 연장하지 않게 하는 유일한 안내라 말줄임하지 않고 띠 아래 줄에서 접어 내린다.
              return differing.length === 0 ? null : (
                <p className='order-last basis-full break-keep text-pretty opacity-85'>
                  지난번 기간이 다른 곳 ·{' '}
                  {differing
                    .map(
                      (item) =>
                        `${names.get(item.workspaceId) ?? ''} ${item.months === null ? '직접' : `${item.months}달`}`
                    )
                    .join(' · ')}
                </p>
              );
            }}
          </form.Subscribe>
          <form.AppField name='months'>
            {(field) => (
              <OptionSelect
                label='연장 기간'
                options={MONTH_OPTIONS}
                value={field.state.value}
                onValueChange={field.handleChange}
                className='text-ink-1'
              />
            )}
          </form.AppField>
          <form.AppField name='reason'>
            {(field) => (
              <OptionSelect
                label='사유'
                placeholder='사유'
                options={REASON_OPTIONS}
                value={field.state.value}
                onValueChange={field.handleChange}
                className='text-ink-1'
              />
            )}
          </form.AppField>
          <form.Subscribe selector={(state) => state.values.reason}>
            {(reason) => (
              <form.SubmitButton
                variant='secondary'
                size='sm'
                loading={bulk.isPending}
                disabled={reason === null}
              >
                선택한 {selected.length}곳 연장
              </form.SubmitButton>
            )}
          </form.Subscribe>
          <Button
            variant='ghost'
            size='sm'
            className='text-panel hover:text-ink-1'
            onClick={onDone}
          >
            선택 풀기
          </Button>
        </form.FormFrame>
      </form.AppForm>
    </div>
  );
}
