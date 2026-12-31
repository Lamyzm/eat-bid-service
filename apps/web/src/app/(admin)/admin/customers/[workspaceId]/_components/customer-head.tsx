/** @module 책임: 고객 한 명 화면의 머리를 그린다 — 고객 목록으로 가는 길, 이름과 고객 번호, 가입 때 남긴 이름과 전화번호(admin-area §6.1). */
import Link from 'next/link';
import type { ReactNode } from 'react';

import type { OperatorCustomerContact } from '@/api/operator';
import { cn } from '@/shared/lib/cn';
import { buttonVariants } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';

/** 화면이 바뀌어 누른 단추가 사라지면 초점이 이 제목으로 온다. */
export const CUSTOMER_HEADING_ID = 'customer-title';

export function CustomerHead({
  name,
  note,
  contact
}: {
  readonly name: string;
  /** 이름 곁의 작은 글이다. */
  readonly note: ReactNode;
  readonly contact: OperatorCustomerContact;
}) {
  return (
    <div data-slot='customer-head' className='grid gap-1'>
      <Link
        href='/admin/customers'
        aria-label='고객 목록'
        className='-ms-1 inline-flex h-8 items-center gap-0.5 justify-self-start rounded-control pe-2 text-label text-ink-2 hover:text-ink-1 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none'
      >
        <Icons.chevronLeft aria-hidden className='size-4' />
        고객
      </Link>
      <div className='flex flex-wrap items-center justify-between gap-x-6 gap-y-3'>
        <div className='flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1'>
          <h1
            id={CUSTOMER_HEADING_ID}
            tabIndex={-1}
            className='text-title font-extrabold tracking-tight wrap-anywhere outline-none'
          >
            {name}
          </h1>
          <span className='flex flex-wrap items-center gap-x-2 text-label text-ink-3 tabular-nums'>
            {note}
          </span>
        </div>
        <ContactPhone contact={contact} />
      </div>
    </div>
  );
}

function ContactPhone({ contact }: { readonly contact: OperatorCustomerContact }) {
  const { name, phoneNumber } = contact;
  if (phoneNumber === null) {
    return <span className='text-label text-ink-3'>연락받을 번호 없음</span>;
  }
  return (
    // 전화 앱으로 가는 이동이라 단추 모양만 입힌 링크다.
    <a
      href={`tel:${phoneNumber}`}
      aria-label={`${name === null ? '' : `${name} `}${phoneNumber} 전화 걸기`}
      className={cn(buttonVariants({ variant: 'outline' }), 'bg-panel tabular-nums hover:bg-press')}
    >
      <Icons.phone aria-hidden />
      {name === null ? null : <span className='font-medium'>{name}</span>}
      {phoneNumber}
    </a>
  );
}
