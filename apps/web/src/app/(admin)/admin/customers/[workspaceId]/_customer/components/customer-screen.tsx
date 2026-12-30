/**
 * @module 책임: 고객 한 명 화면을 조립한다 — 머리(이름·고객 번호·가입 시각·로그인 메일), 왼쪽은 이용권 판·사업장·넣을 지역·연락 기록·변경 이력,
 * 오른쪽은 이 고객 요약(마지막 연락·다시 연락할 날 포함)과 새 고객 줄(admin-area §5·§6, #695). 좁은 폭에서는 왼쪽 순서대로 한 칸에 쌓는다.
 */
import { Temporal } from '@eatbid/domain';
import Link from 'next/link';

import type {
  OperatorAccountPass,
  OperatorCustomerContact,
  OperatorCustomerV1Response
} from '@/api/operator';
import { Icons } from '@/shared/ui/icons';
import { PageFrame } from '@/shared/ui/page-frame';

import { ContactSummary } from '@/app/(admin)/admin/_notes/components/contact-summary';
import { NoteBoard } from '@/app/(admin)/admin/_notes/components/note-board';
import { BusinessAreaPanel } from '@/app/(admin)/admin/customers/[workspaceId]/_business-area/components/business-area-panel';
import { kstDateOf } from '@/app/(admin)/admin/_utils/pass-dates';
import { customerNameText } from '@/app/(admin)/admin/customers/_utils/present-customer';
import { momentText } from '@/app/(admin)/admin/_utils/operator-text';
import { BusinessTable } from './business-table';
import { CustomerName } from './customer-name';
import { HistoryTable } from './history-table';
import { NewCustomerRow } from './new-customer-row';
import { PassBoard } from './pass-board';

interface CustomerScreenProps {
  readonly customer: OperatorCustomerV1Response;
  readonly board: OperatorAccountPass;
  readonly contact: OperatorCustomerContact;
}

export function CustomerScreen({ customer, board, contact }: CustomerScreenProps) {
  const now = Temporal.Instant.from(customer.asOf);
  const today = kstDateOf(now);
  const name = customerNameText(customer.name, customer.createdAt, today);
  const counted = board.passes.filter((pass) => pass.canceledAt === null).length;
  const payer =
    board.passes.findLast((pass) => pass.canceledAt === null && pass.payerName !== null)
      ?.payerName ?? null;

  return (
    <PageFrame
      width='flow'
      labelledBy='customer-title'
      slot='admin-customer'
      className='gap-4 pt-5'
    >
      <div data-slot='customer-head' className='grid gap-1'>
        <div className='flex flex-wrap items-center gap-2'>
          <Link
            href='/admin/customers'
            aria-label='고객 목록'
            className='pressable grid size-10 place-items-center rounded-control text-ink-3 hover:bg-press focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none'
          >
            <Icons.chevronLeft aria-hidden className='size-5' />
          </Link>
          <CustomerName
            workspaceId={customer.workspaceId}
            shown={name}
            operatorName={customer.operatorName}
          />
        </div>
        <p className='ps-12 text-label text-ink-3 tabular-nums'>
          고객 {customer.workspaceId} · {momentText(customer.createdAt, today)} 가입
          {customer.members.length === 0
            ? null
            : ` · 로그인 ${customer.members.map((member) => member.email).join(', ')}`}
        </p>
      </div>
      {/* 오른쪽 `이 고객` 칸은 23rem이다. 1366 폭에서 사업장 표가 왼쪽 칸 안에 다 들어와 가장 오른쪽 `성적 보기`가 가로 스크롤 뒤로 잘리지
          않게 한다(#1176). 스켈레톤(`customer-screen-skeleton.tsx`)도 같은 값이다. */}
      <div className='grid gap-4 lg:grid-cols-[minmax(0,1fr)_23rem]'>
        {/* 열을 minmax(0,1fr) 하나로 못 박는다(grid-cols-1). 기본 auto 열은 가장 넓은 표의 최소 폭만큼 커져 판들이 이 고객 칸
            밑으로 깔리고 이용권 판의 해지 단추가 가려졌다(#885). */}
        <div className='grid min-w-0 grid-cols-1 content-start gap-4'>
          <PassBoard customer={customer} board={board} name={name} contact={contact} />
          <BusinessTable
            workspaceId={customer.workspaceId}
            businesses={customer.businesses}
            today={today}
          />
          <BusinessAreaPanel workspaceId={customer.workspaceId} businesses={customer.businesses} />
          <NoteBoard target={{ kind: 'customer', workspaceId: customer.workspaceId }} />
          <HistoryTable workspaceId={customer.workspaceId} board={board} />
        </div>
        <aside
          aria-labelledby='customer-aside-title'
          className='grid content-start gap-1 self-start rounded-panel bg-panel px-5 py-4.5 text-body'
        >
          <h2 id='customer-aside-title' className='mb-1.5 font-bold'>
            이 고객
          </h2>
          <dl className='grid grid-cols-[auto_1fr] gap-x-4 gap-y-2'>
            <dt className='text-ink-3'>입금자</dt>
            <dd className='text-right'>{payer ?? '–'}</dd>
            <dt className='text-ink-3'>이용권 이력</dt>
            <dd className='text-right tabular-nums'>{counted === 0 ? '없음' : `${counted}줄`}</dd>
            <dt className='text-ink-3'>사업장</dt>
            <dd className='text-right tabular-nums'>{customer.businesses.length}</dd>
            <ContactSummary workspaceId={customer.workspaceId} />
          </dl>
          {customer.members.length === 0 ? null : (
            <>
              <h3 className='mt-3 text-label text-ink-3'>로그인 계정</h3>
              <ul className='grid gap-1'>
                {customer.members.map((member) => (
                  <li key={member.email} className='flex justify-between gap-3'>
                    <span className='min-w-0 truncate'>{member.email}</span>
                    <span className='text-label text-ink-3 tabular-nums'>
                      {momentText(member.joinedAt, today)}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
          <NewCustomerRow workspaceId={customer.workspaceId} customerName={name} />
        </aside>
      </div>
    </PageFrame>
  );
}
