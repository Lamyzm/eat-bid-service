/** @module 책임: 고객을 고르고 들어온 자리 화면의 위쪽 띠와 그 뼈대를 그린다 — 누구를 넣는 중인지와, 그 고객 화면으로 돌아가는 링크다(#1600). */
import Link from 'next/link';
import type { ReactNode } from 'react';

import { seatCustomerNoun } from '@/app/(admin)/admin/_utils/seat-names';
import type { PickedCustomer } from '@/app/(admin)/admin/seats/_utils/picked-customer';
import { buildCustomerRoute } from '@/routing/admin';
import { cn } from '@/shared/lib/cn';
import { buttonVariants } from '@/shared/ui/button';

const linkClass = cn(buttonVariants({ variant: 'link', size: 'sm' }), 'px-0');

export function PickedBand({ customer }: { readonly customer: PickedCustomer }) {
  return (
    <Band>
      <p className='text-subhead font-bold wrap-anywhere'>
        {seatCustomerNoun(customer.name)}을 넣을 지역과 품목을 고르세요
      </p>
      <Link href={buildCustomerRoute(customer.workspaceId)} className={linkClass}>
        고객 화면으로
      </Link>
    </Band>
  );
}

/** 같은 글을 숨겨 두어 폭마다 같은 자리에서 줄이 바뀐다. 그래야 띠가 채워질 때 아래 표가 밀리지 않는다. */
export function PickedBandSkeleton() {
  return (
    <Band hidden>
      <p className='text-subhead font-bold'>홍길동 고객을 넣을 지역과 품목을 고르세요</p>
      <span className={linkClass}>고객 화면으로</span>
    </Band>
  );
}

function Band({
  hidden = false,
  children
}: {
  readonly hidden?: boolean;
  readonly children: ReactNode;
}) {
  return (
    <div
      aria-hidden={hidden || undefined}
      className={cn(
        'flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-summary bg-brand-weak px-5 py-3.5',
        hidden && '*:invisible'
      )}
    >
      {children}
    </div>
  );
}
