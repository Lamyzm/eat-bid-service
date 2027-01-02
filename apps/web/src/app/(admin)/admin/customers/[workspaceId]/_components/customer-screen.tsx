/**
 * @module 책임: 이용권을 받은 적이 있는 고객 한 명의 화면을 조립한다 — 머리, 계정·만료일·사업장 칸 띠, 맡은 지역, 사업장 칸과 고른 사업장, 이 고객과
 * 연락 기록, 이용권과 칸 이력(admin-area §6).
 */
import { Temporal } from '@eatbid/domain';

import type {
  OperatorAccountPass,
  OperatorAccountSeatsV1Response,
  OperatorBusinessSlotsV1Response,
  OperatorCustomerContact,
  OperatorCustomerV1Response
} from '@/api/operator';
import { kstDateOf } from '@/app/(admin)/admin/_utils/pass-dates';
import { customerNameText } from '@/app/(admin)/admin/customers/_utils/present-customer';
import { PageFrame } from '@/shared/ui/page-frame';

import { AccountBand } from '../_account/components/account-band';
import { lastPayerNameOf } from '../_account/utils/present-account';
import { BusinessBoard } from '../_businesses/components/business-board';
import { CustomerRecords } from '../_customer/components/customer-records';
import { AreaBoard } from '../_seats/components/area-board';
import { TrialBusinessForm } from '../_trial-account/components/trial-business-form';
import { CUSTOMER_HEADING_ID, CustomerHead } from './customer-head';

export interface CustomerScreenProps {
  readonly customer: OperatorCustomerV1Response;
  readonly board: OperatorAccountPass;
  readonly contact: OperatorCustomerContact;
  readonly slots: OperatorBusinessSlotsV1Response;
  readonly seats: OperatorAccountSeatsV1Response | null;
}

export function CustomerScreen({
  customer,
  board,
  contact,
  slots,
  seats,
  isTrial
}: CustomerScreenProps & {
  /** 고객과 같은 화면을 점검하는 체험 계정인지다(ADR 0159). 운영자가 사업자번호를 넣는 칸은 이 계정에만 있다. */
  readonly isTrial: boolean;
}) {
  const today = kstDateOf(Temporal.Instant.from(customer.asOf));
  const { workspaceId } = customer;
  const name = customerNameText(customer.name, customer.createdAt, today);
  const payerName = lastPayerNameOf(board.passes);
  return (
    <PageFrame
      width='panels'
      labelledBy={CUSTOMER_HEADING_ID}
      slot='admin-customer'
      className='gap-5 pt-5 lg:pt-6'
    >
      <CustomerHead
        name={name}
        note={isTrial ? `체험 계정 · 고객 번호 ${workspaceId}` : `고객 ${workspaceId}`}
        contact={contact}
      />
      <AccountBand
        customer={customer}
        board={board}
        slots={slots}
        name={name}
        payerName={payerName}
        headingId={CUSTOMER_HEADING_ID}
      />
      <AreaBoard
        workspaceId={workspaceId}
        inUse={customer.pass.state === 'active' || customer.pass.state === 'ending'}
        initial={seats}
      />
      <BusinessBoard
        workspaceId={workspaceId}
        businesses={customer.businesses}
        slots={slots.slots}
        asOf={customer.asOf}
        adding={isTrial ? <TrialBusinessForm workspaceId={workspaceId} /> : null}
      >
        <CustomerRecords
          customer={customer}
          board={board}
          slotChanges={slots.changes}
          name={name}
          payerName={payerName}
          today={today}
        />
      </BusinessBoard>
    </PageFrame>
  );
}
