/**
 * @module 책임: 고객 화면 오른쪽 칸 아래의 새 고객 줄을 그린다 — 새 고객이면 `새 고객에서 빼기`, 뺐으면 `확인함 · 날짜`, 아니면 그리지 않는다
 * (admin-area §5·§6.1, #689). 판정은 서버의 변경 기록 읽기가 낸 값 그대로다.
 */
'use client';

import { Temporal } from '@eatbid/domain';

import { DismissNewCustomer } from '@/app/(admin)/admin/customers/_components/dismiss-new-customer';
import { kstDateOf } from '@/app/(admin)/admin/customers/_utils/pass-dates';
import { useCustomerChanges } from '../hooks/use-customer-changes';

export function NewCustomerRow({
  workspaceId,
  customerName
}: {
  readonly workspaceId: string;
  readonly customerName: string;
}) {
  const read = useCustomerChanges(workspaceId);
  if (read.kind !== 'ready') return null;
  const state = read.changes.newCustomer;
  if (state.state === 'none') return null;
  // 오늘은 그 읽기의 기준 시각에서 정한다. 서버 화면이 Temporal 값을 client로 넘기면 직렬화되지 않는다.
  const today = kstDateOf(Temporal.Instant.from(read.changes.asOf));
  return (
    <div className='mt-3 flex items-start justify-between gap-3 border-t border-line pt-3'>
      <span className='text-ink-3'>새 고객</span>
      <DismissNewCustomer
        workspaceId={workspaceId}
        customerName={customerName}
        align='end'
        dismissedAt={state.state === 'dismissed' ? state.dismissedAt : null}
        today={today}
      />
    </div>
  );
}
