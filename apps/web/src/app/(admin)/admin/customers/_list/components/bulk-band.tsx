/**
 * @module 책임: 고른 고객을 같은 기간·사유로 한 번에 연장하는 검은 띠와 그 결과 표를 그린다(admin-area §7.2). 지난번 기간이 다른 곳을
 * 누르기 전에 이름으로 보이고, 같은 요청 id로 다시 보내면 실패한 고객만 다시 한다.
 */
'use client';

import type { Temporal } from '@eatbid/domain';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import {
  bulkExtendAccountPasses,
  operatorQueryKeys,
  type AccountPassGrantReason,
  type BulkAccountPassExtensionResult,
  type OperatorCustomerSummary
} from '@/api/operator';
import { Button } from '@/shared/ui/button';
import { LoadingButton } from '@/shared/ui/loading-button';
import { notifyFailure } from '@/shared/ui/notify';

import { OptionSelect } from '@/app/(admin)/admin/customers/_components/option-select';
import { GRANT_REASON_TEXT } from '@/app/(admin)/admin/customers/_utils/present-customer';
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
  const client = useQueryClient();
  const router = useRouter();
  const [months, setMonths] = useState('3');
  // 사유는 기본값 없이 늘 고른다(admin-area §3).
  const [reason, setReason] = useState<AccountPassGrantReason | null>(null);
  // 같은 고른 묶음을 다시 보내면 같은 id다 — 서버가 이미 늘린 고객을 건너뛰고 실패한 고객만 다시 한다. 묶음이 바뀌면 새 id다.
  const [request, setRequest] = useState<{ readonly key: string; readonly id: string } | null>(
    null
  );
  // 결과 표의 이름은 보낸 순간의 고른 고객에서 읽는다. 결과 뒤 목록이 다시 읽혀도 이름이 남는다.
  const [sent, setSent] = useState<readonly OperatorCustomerSummary[]>([]);
  const bulk = useMutation({
    mutationFn: (command: {
      readonly requestId: string;
      readonly workspaceIds: readonly string[];
      readonly months: number;
      readonly reason: AccountPassGrantReason;
    }) => bulkExtendAccountPasses({ ...command, workspaceIds: [...command.workspaceIds] }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: operatorQueryKeys.customers() });
      router.refresh();
    },
    onError: () =>
      notifyFailure('연장하지 못했어요. 잠시 뒤 다시 눌러 주세요.', { id: 'operator-bulk-extend' })
  });
  const result: BulkAccountPassExtensionResult | undefined = bulk.data;

  if (result !== undefined) {
    return (
      <BulkResult result={result} customers={sent} nameOf={nameOf} today={today} onClose={onDone} />
    );
  }

  const differing = differingLastPeriods(selected, Number(months));
  const names = new Map(selected.map((customer) => [customer.workspaceId, nameOf(customer)]));
  return (
    <div
      role='region'
      aria-label='일괄 연장'
      data-slot='bulk-band'
      className='flex flex-wrap items-center gap-3 rounded-control bg-ink-1 px-3.5 py-2.5 text-body text-panel'
    >
      <span className='font-bold'>{selected.length}곳 선택</span>
      <span className='flex-1' />
      {/* 기간을 잘못 일괄 연장하지 않게 하는 유일한 안내라 말줄임하지 않고 띠 아래 줄에서 접어 내린다. */}
      {differing.length === 0 ? null : (
        <p className='order-last basis-full break-keep text-pretty opacity-85'>
          지난번 기간이 다른 곳 ·{' '}
          {differing
            .map(
              (item) =>
                `${names.get(item.workspaceId) ?? ''} ${item.months === null ? '직접' : `${item.months}달`}`
            )
            .join(' · ')}
        </p>
      )}
      <OptionSelect
        label='연장 기간'
        options={MONTH_OPTIONS}
        value={months}
        onValueChange={setMonths}
        className='text-ink-1'
      />
      <OptionSelect
        label='사유'
        placeholder='사유'
        options={REASON_OPTIONS}
        value={reason}
        onValueChange={setReason}
        className='text-ink-1'
      />
      <LoadingButton
        variant='secondary'
        size='sm'
        loading={bulk.isPending}
        disabled={reason === null}
        onClick={() => {
          if (reason === null) return;
          const workspaceIds = selected.map((customer) => customer.workspaceId);
          const key = workspaceIds.toSorted().join(',');
          const requestId = request?.key === key ? request.id : crypto.randomUUID();
          setRequest({ key, id: requestId });
          setSent(selected);
          bulk.mutate({ requestId, workspaceIds, months: Number(months), reason });
        }}
      >
        선택한 {selected.length}곳 연장
      </LoadingButton>
      <Button variant='ghost' size='sm' className='text-panel hover:text-ink-1' onClick={onDone}>
        선택 풀기
      </Button>
    </div>
  );
}
