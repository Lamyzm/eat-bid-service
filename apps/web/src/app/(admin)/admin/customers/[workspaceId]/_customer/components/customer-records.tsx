/** @module 책임: 고객 한 명 화면 아래쪽 기록 자리(이 고객, 연락 기록, 이용권과 칸 이력)를 놓는다. 새 고객과 켜진 고객 화면이 함께 쓴다(admin-area §6). */
import type { Temporal } from '@eatbid/domain';

import type {
  OperatorAccountPass,
  OperatorBusinessSlotChange,
  OperatorCustomerV1Response
} from '@/api/operator';
import { NoteBoard } from '@/app/(admin)/admin/_notes/components/note-board';

import { AccountHistory } from './account-history';
import { CustomerCard } from './customer-card';

export function CustomerRecords({
  customer,
  board,
  slotChanges,
  name,
  payerName,
  today
}: {
  readonly customer: OperatorCustomerV1Response;
  readonly board: OperatorAccountPass;
  readonly slotChanges: readonly OperatorBusinessSlotChange[];
  readonly name: string;
  readonly payerName: string | null;
  readonly today: Temporal.PlainDate;
}) {
  const { workspaceId } = customer;
  return (
    <div className='@container/records'>
      <div className='grid items-start gap-4 @min-[39rem]/records:grid-cols-2 @min-[68rem]/records:grid-cols-3'>
        {/* 두 칸일 때는 이 고객과 연락 기록을 왼쪽에 쌓고, 세 칸이 서는 폭에서는 묶음을 풀어 셋을 나란히 둔다. */}
        <div className='grid min-w-0 gap-4 @min-[68rem]/records:contents'>
          <CustomerCard customer={customer} name={name} payerName={payerName} today={today} />
          <NoteBoard target={{ kind: 'customer', workspaceId }} foldForm />
        </div>
        <AccountHistory
          workspaceId={workspaceId}
          board={board}
          slotChanges={slotChanges}
          businesses={customer.businesses}
        />
      </div>
    </div>
  );
}
