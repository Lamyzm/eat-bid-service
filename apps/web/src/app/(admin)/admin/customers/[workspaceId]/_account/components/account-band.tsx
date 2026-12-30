/**
 * @module 책임: 고객 한 명 화면 머리 아래 하늘색 띠를 조립한다 — 계정 상태와 끄기, 만료일과 연장, 사업장 칸(admin-area §6, PDR-0044).
 * 이용권을 받은 적이 있는 고객만 이 띠를 본다.
 */
'use client';

import { Temporal } from '@eatbid/domain';

import type {
  OperatorAccountPass,
  OperatorBusinessSlotsV1Response,
  OperatorCustomerV1Response
} from '@/api/operator';
import { kstDateOf } from '@/app/(admin)/admin/_utils/pass-dates';

import { accountStateOf, valueBusinessCount } from '../utils/present-account';
import { BandCell, BandValue, ON_BAND } from './band-cell';
import { ExpiryCell } from './expiry-cell';
import { SlotsCell } from './slots-cell';
import { TerminateDialog } from './terminate-dialog';

interface AccountBandProps {
  readonly customer: OperatorCustomerV1Response;
  readonly board: OperatorAccountPass;
  readonly slots: OperatorBusinessSlotsV1Response;
  readonly name: string;
  /** 비어 있지 않은 마지막 입금자다. 한 번에 연장할 때 이 이름을 잇는다. */
  readonly payerName: string | null;
  readonly headingId: string;
}

export function AccountBand({
  customer,
  board,
  slots,
  name,
  payerName,
  headingId
}: AccountBandProps) {
  // 화면의 지금은 서버가 답한 시각이다. 컴포넌트 안에서 시계를 읽지 않는다.
  const now = Temporal.Instant.from(customer.asOf);
  const today = kstDateOf(now);
  const { workspaceId, pass, businesses } = customer;
  const account = accountStateOf(pass, board.passes, today);
  return (
    <section
      aria-label='계정과 사업장 칸'
      className='grid rounded-summary bg-brand-weak lg:grid-cols-[minmax(0,0.93fr)_minmax(0,1.6fr)_minmax(0,1.5fr)]'
    >
      <BandCell
        label='계정'
        actions={
          account.running ? (
            <TerminateDialog
              workspaceId={workspaceId}
              name={name}
              valueBusinesses={valueBusinessCount(businesses)}
              headingId={headingId}
              today={today}
              className={ON_BAND}
            />
          ) : null
        }
      >
        <BandValue>{account.text}</BandValue>
        <span className='tabular-nums'>{account.note}</span>
      </BandCell>
      {pass.endsAt === null ? null : (
        <ExpiryCell
          target={{ workspaceId, pass, payerName }}
          endsAt={pass.endsAt}
          name={name}
          headingId={headingId}
          now={now}
          today={today}
        />
      )}
      <SlotsCell read={slots} businesses={businesses} today={today} />
    </section>
  );
}
