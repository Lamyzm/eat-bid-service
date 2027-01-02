/**
 * @module 책임: 함께 넣은 상대의 이름을 그 고객 화면으로 가는 링크로 그린다. 한 사업자번호를 고객 여럿이 등록했으면 이름을 눌러 고객을 고르게 한다(#1709).
 */
'use client';

import Link from 'next/link';

import type { OperatorSharedUncountable } from '@/api/operator';
import { buildCustomerRoute } from '@/routing/admin';
import { cn } from '@/shared/lib/cn';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLinkItem,
  DropdownMenuTrigger
} from '@/shared/ui/dropdown-menu';
import { Icons } from '@/shared/ui/icons';

import { accountText, type CounterpartFirm } from '../utils/counterpart-firms';

interface CounterpartLinkProps {
  readonly firm: CounterpartFirm<Pick<OperatorSharedUncountable, 'customer'>>;
  /** 온 이름이다. */
  readonly name: string;
  /** 좁은 칸에 보일 이름이다. */
  readonly shown?: string;
  readonly className?: string;
}

export function CounterpartLink({ firm, name, shown = name, className }: CounterpartLinkProps) {
  const [{ customer }, ...others] = firm;
  if (others.length === 0) {
    return (
      <Link
        href={buildCustomerRoute(customer.workspaceId)}
        title={name}
        aria-label={name}
        className={className}
      >
        {shown}
      </Link>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        title={name}
        aria-label={`${name}, 고객 ${firm.length}명 중 선택`}
        className={cn('inline-flex min-w-0 cursor-pointer items-center gap-0.5', className)}
      >
        <span className='truncate'>{shown}</span>
        <Icons.chevronDown aria-hidden className='size-4 shrink-0' />
      </DropdownMenuTrigger>
      <DropdownMenuContent className='w-auto min-w-44' align='start'>
        {firm.map(({ customer: account }) => (
          <DropdownMenuLinkItem
            key={account.workspaceId}
            closeOnClick
            className='min-h-11 text-control'
            render={<Link href={buildCustomerRoute(account.workspaceId)} />}
          >
            {accountText(account)}
          </DropdownMenuLinkItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
