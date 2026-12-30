/**
 * @module 책임: 계정 켜기 폼 아래의 새 고객 자리를 그린다 — 새 고객이면 `새 고객에서 빼기`, 뺐으면 `확인함 · 날짜`, 아니면 비운다(admin-area §5,
 * #689). 판정은 서버의 변경 기록 읽기가 낸 값 그대로다.
 */
'use client';

import { Temporal } from '@eatbid/domain';

import { kstDateOf } from '@/app/(admin)/admin/_utils/pass-dates';
import { useCustomerChanges } from '@/app/(admin)/admin/customers/[workspaceId]/_hooks/use-customer-changes';
import { DismissNewCustomer } from '@/app/(admin)/admin/customers/_components/dismiss-new-customer';

export function NewCustomerExit({
  workspaceId,
  customerName
}: {
  readonly workspaceId: string;
  readonly customerName: string;
}) {
  const read = useCustomerChanges(workspaceId);
  const state = read.kind === 'ready' ? read.changes.newCustomer : null;
  return (
    // 늦게 오는 단추 자리를 먼저 잡는다. 비어 있어도 아래 내용이 밀리지 않는다.
    <div className='flex min-h-10 justify-center'>
      {read.kind !== 'ready' || state === null || state.state === 'none' ? null : (
        <DismissNewCustomer
          workspaceId={workspaceId}
          customerName={customerName}
          align='center'
          dismissedAt={state.state === 'dismissed' ? state.dismissedAt : null}
          // 오늘은 그 읽기의 기준 시각에서 정한다. 서버 화면이 Temporal 값을 client로 넘기면 직렬화되지 않는다.
          today={kstDateOf(Temporal.Instant.from(read.changes.asOf))}
        />
      )}
    </div>
  );
}
