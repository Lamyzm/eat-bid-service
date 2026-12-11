/**
 * @module 책임: 고객 화면 오른쪽 칸 아래의 새 고객 줄을 그린다 — 새 고객이면 `새 고객에서 빼기`, 뺐으면 `확인함 · 날짜`, 아니면 그리지 않는다
 * (admin-area §5·§6.1, #689). 판정은 서버의 변경 기록 읽기가 낸 값 그대로다.
 */
'use client';

import type { Temporal } from '@eatbid/domain';

import { DismissNewCustomer } from '@/app/(admin)/admin/customers/_components/dismiss-new-customer';
import { useCustomerChanges } from '../hooks/use-customer-changes';

export function NewCustomerRow({
  workspaceId,
  customerName,
  today
}: {
  readonly workspaceId: string;
  readonly customerName: string;
  readonly today: Temporal.PlainDate;
}) {
  const read = useCustomerChanges(workspaceId);
  if (read.kind !== 'ready') return null;
  const state = read.changes.newCustomer;
  if (state.state === 'none') return null;
  return (
    <div className='mt-3 flex items-center justify-between gap-3 border-t border-line pt-3'>
      <span className='text-ink-3'>새 고객</span>
      <DismissNewCustomer
        workspaceId={workspaceId}
        customerName={customerName}
        dismissedAt={state.state === 'dismissed' ? state.dismissedAt : null}
        today={today}
      />
    </div>
  );
}
