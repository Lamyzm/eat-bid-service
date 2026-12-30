/** @module 책임: 고객 한 명의 `이 고객` 판을 그린다 — 이름(바꾸기), 로그인 메일, 입금자, 가입 시각, 마지막 연락과 다시 연락할 날(admin-area §6.1). */
import type { Temporal } from '@eatbid/domain';
import type { ReactNode } from 'react';

import type { OperatorCustomerV1Response } from '@/api/operator';
import { ContactSummary } from '@/app/(admin)/admin/_notes/components/contact-summary';
import { momentText } from '@/app/(admin)/admin/_utils/operator-text';

import { CustomerName } from './customer-name';

export function CustomerCard({
  customer,
  name,
  payerName,
  today
}: {
  readonly customer: OperatorCustomerV1Response;
  readonly name: string;
  readonly payerName: string | null;
  readonly today: Temporal.PlainDate;
}) {
  return (
    <section
      aria-labelledby='customer-card-title'
      className='grid content-start gap-3 rounded-panel bg-panel px-3.5 py-4'
    >
      <h2 id='customer-card-title' className='text-body font-bold'>
        이 고객
      </h2>
      <dl className='grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-4 gap-y-2 text-control'>
        <Row label='이름'>
          <CustomerName
            workspaceId={customer.workspaceId}
            shown={name}
            operatorName={customer.operatorName}
          />
        </Row>
        <Row label='로그인 메일'>
          {customer.members.length === 0 ? '없음' : null}
          {customer.members.map((member) => (
            <span key={member.email} className='block wrap-anywhere'>
              {member.email}
            </span>
          ))}
        </Row>
        <Row label='입금자'>{payerName ?? '없음'}</Row>
        {/* 켜기 전에는 같은 시각을 이 화면의 머리가 `신청`으로 부른다. */}
        <Row label={customer.pass.state === 'none' ? '신청' : '가입'}>
          {momentText(customer.createdAt, today)}
        </Row>
        <ContactSummary workspaceId={customer.workspaceId} />
      </dl>
    </section>
  );
}

function Row({ label, children }: { readonly label: string; readonly children: ReactNode }) {
  return (
    <>
      <dt className='text-ink-3'>{label}</dt>
      <dd className='text-right tabular-nums'>{children}</dd>
    </>
  );
}
