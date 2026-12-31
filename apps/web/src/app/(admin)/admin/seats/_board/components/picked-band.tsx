/** @module 책임: 고객을 고르고 들어온 자리 화면의 위쪽 띠를 그린다 — 누구의 지역을 정하는 중인지와, 그 고객 화면으로 돌아가는 링크다(#1600). */
import Link from 'next/link';

import { seatCustomerNoun } from '@/app/(admin)/admin/_utils/seat-names';
import type { PickedCustomer } from '@/app/(admin)/admin/seats/_utils/picked-customer';
import { buildCustomerRoute } from '@/routing/admin';
import { withJosa } from '@/shared/lib/josa';
import { buttonVariants } from '@/shared/ui/button';
import { cn } from '@/shared/lib/cn';

export function PickedBand({ customer }: { readonly customer: PickedCustomer }) {
  return (
    <div className='flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-summary bg-brand-weak px-5 py-3.5'>
      <p className='text-subhead font-bold wrap-anywhere'>
        {withJosa(seatCustomerNoun(customer.name), '이/가')} 맡을 지역과 품목을 고르세요
      </p>
      <Link
        href={buildCustomerRoute(customer.workspaceId)}
        className={cn(buttonVariants({ variant: 'link', size: 'sm' }), 'px-0')}
      >
        고객 화면으로
      </Link>
    </div>
  );
}
