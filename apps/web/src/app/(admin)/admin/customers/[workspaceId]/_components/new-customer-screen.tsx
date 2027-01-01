/**
 * @module 책임: 계정을 켜기 전 고객의 화면을 조립한다 — 머리, 사업장 표, 맡은 지역, 계정 켜기 폼, 그 아래 이 고객과 연락 기록·이력(admin-area §5). 계정을 켜면
 * 같은 주소가 고객 한 명 화면이 된다.
 */
import { Temporal } from '@eatbid/domain';

import { kstDateOf } from '@/app/(admin)/admin/_utils/pass-dates';
import { momentText } from '@/app/(admin)/admin/_utils/operator-text';
import { customerNameText } from '@/app/(admin)/admin/customers/_utils/present-customer';
import { PageFrame } from '@/shared/ui/page-frame';

import { BusinessTable } from '../_businesses/components/business-table';
import { CustomerRecords } from '../_customer/components/customer-records';
import { EnableForm } from '../_enable/components/enable-form';
import { NewCustomerExit } from '../_enable/components/new-customer-exit';
import { NewCustomerTag } from '../_enable/components/new-customer-tag';
import { AreaBoard } from '../_seats/components/area-board';
import { CUSTOMER_HEADING_ID, CustomerHead } from './customer-head';
import type { CustomerScreenProps } from './customer-screen';

export function NewCustomerScreen({ customer, board, contact, slots, seats }: CustomerScreenProps) {
  const today = kstDateOf(Temporal.Instant.from(customer.asOf));
  const { workspaceId, businesses, asOf, createdAt } = customer;
  const name = customerNameText(customer.name, createdAt, today);
  return (
    <PageFrame
      width='panels'
      labelledBy={CUSTOMER_HEADING_ID}
      slot='admin-customer'
      className='gap-5 pt-5 lg:pt-6'
    >
      <CustomerHead
        name={name}
        note={
          <>
            <NewCustomerTag workspaceId={workspaceId} />
            <span>
              고객 {workspaceId} · 신청 {momentText(createdAt, today)}
            </span>
          </>
        }
        contact={contact}
      />
      <div className='grid gap-x-7 gap-y-6 lg:grid-cols-[minmax(0,1fr)_23.25rem] lg:grid-rows-[auto_1fr] 2xl:grid-cols-[minmax(0,1fr)_27.5rem]'>
        <div className='grid min-w-0 content-start gap-6'>
          <BusinessTable workspaceId={workspaceId} businesses={businesses} asOf={asOf} />
          <AreaBoard workspaceId={workspaceId} inUse={false} initial={seats} />
        </div>
        {/* 사업장이 많으면 표를 훑어 내리며 켤지 정한다. 넓은 폭에서는 폼이 따라 내려온다. */}
        <div className='grid gap-3 self-start rounded-summary bg-panel p-5.5 pb-4 lg:sticky lg:top-20 lg:col-start-2 lg:row-span-2 lg:row-start-1'>
          <EnableForm
            workspaceId={workspaceId}
            used={businesses.length}
            slots={slots.slots}
            headingId={CUSTOMER_HEADING_ID}
            asOf={asOf}
          />
          <NewCustomerExit workspaceId={workspaceId} customerName={name} />
        </div>
        <div className='min-w-0 lg:col-start-1'>
          <CustomerRecords
            customer={customer}
            board={board}
            slotChanges={slots.changes}
            name={name}
            payerName={null}
            today={today}
          />
        </div>
      </div>
    </PageFrame>
  );
}
