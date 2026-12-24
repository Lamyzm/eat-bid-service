/** @module 책임: 고른 달의 확정 리포트가 있을 때만 그 리포트로 가는 링크를 그린다. */
'use client';

import Link from 'next/link';

import { buildMonthlyReportRoute } from '@/routing/monthly-report';
import { cn } from '@/shared/lib/cn';
import { Icons } from '@/shared/ui/icons';

import { QUIET_LINK } from '@/app/(workspace)/results/_components/notice-link';
import { usePeriod } from '@/app/(workspace)/results/_hooks/use-period';
import { monthNumber } from '@/app/(workspace)/results/_utils/kst-text';

export function ReportLink({ reported }: { readonly reported: ReadonlySet<string> | null }) {
  const { period } = usePeriod();
  if (period.kind !== 'month' || reported === null || !reported.has(period.month)) return null;
  return (
    <Link
      href={buildMonthlyReportRoute(period.month)}
      className={cn(QUIET_LINK, 'text-control text-brand-strong')}
    >
      {monthNumber(period.month)}월 리포트
      <Icons.chevronRight aria-hidden className='size-4' />
    </Link>
  );
}
