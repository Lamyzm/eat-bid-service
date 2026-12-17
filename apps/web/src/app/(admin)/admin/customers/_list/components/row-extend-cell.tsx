/**
 * @module 책임: 목록 한 줄의 연장 칸을 그린다 — 지난번 기간·사유 그대로 한 번 누름 연장, 고를 것이 있으면 고객 화면으로, 오늘 연장한
 * 줄은 새 만료일과 지난 만료일을 남긴다(admin-area §7).
 */
'use client';

import type { Temporal } from '@eatbid/domain';
import Link from 'next/link';

import { extendAccountPass, type OperatorCustomerSummary } from '@/api/operator';
import { buildCustomerRoute } from '@/routing/admin';
import { buttonVariants } from '@/shared/ui/button';
import { LoadingButton } from '@/shared/ui/loading-button';

import { usePassCommand } from '@/app/(admin)/admin/customers/_hooks/use-pass-command';
import { previewExpiry } from '@/app/(admin)/admin/_utils/pass-dates';
import {
  GRANT_REASON_TEXT,
  expiryText,
  rejectionText
} from '@/app/(admin)/admin/customers/_utils/present-customer';
import { dateText } from '@/app/(admin)/admin/_utils/operator-text';
import { oneClickPlan, type ExtensionPlan, type TodayExtension } from '../utils/extension-plan';

interface RowExtendCellProps {
  readonly customer: OperatorCustomerSummary;
  readonly label: string;
  readonly today: Temporal.PlainDate;
  readonly now: Temporal.Instant;
  readonly extended: TodayExtension | null;
}

export function RowExtendCell({ customer, label, today, now, extended }: RowExtendCellProps) {
  const plan = oneClickPlan(customer);
  const command = usePassCommand((input: ExtensionPlan) =>
    extendAccountPass(customer.workspaceId, {
      length: { kind: 'months', months: input.months },
      reason: input.reason,
      // 입금자는 입금 사유일 때만 잇는다. 정정 연장에 지난 입금자를 붙이면 그 사람이 또 낸 것처럼 읽힌다.
      ...(input.payerName !== null && input.reason === 'payment'
        ? { payerName: input.payerName }
        : {})
    })
  );

  if (extended !== null) {
    return (
      <span className='text-label text-ink-3 tabular-nums'>
        {extended.previousEndsAt === null
          ? null
          : `지난 만료일 ${expiryText(extended.previousEndsAt, today)} · `}
        방금 연장
      </span>
    );
  }

  if (plan === null) {
    const href = buildCustomerRoute(customer.workspaceId);
    const shown = customer.pass.state === 'none' ? '이용권 발급…' : '연장…';
    return (
      <Link
        href={href}
        // 접근 가능한 이름은 보이는 글로 시작해야 음성 명령으로 누를 수 있다(label-in-name).
        aria-label={`${shown} ${label}`}
        className={buttonVariants({ variant: 'outline', size: 'sm' })}
      >
        {shown}
      </Link>
    );
  }

  const nextExpiry = previewExpiry({ now, liveEndsAt: customer.pass.endsAt, months: plan.months });
  const rejected =
    command.data?.kind === 'rejected' ? rejectionText(command.data.rejection, today) : null;
  return (
    <span className='inline-flex items-center gap-2'>
      <LoadingButton
        variant='secondary'
        size='sm'
        loading={command.isPending}
        onClick={() => command.mutate(plan)}
        aria-label={`${label} ${plan.months}달 ${GRANT_REASON_TEXT[plan.reason]} 연장, 새 만료일 ${dateText(nextExpiry, today)}`}
      >
        연장 · {plan.months}달 · {GRANT_REASON_TEXT[plan.reason]}
        <span className='font-medium tabular-nums'>· 만료일 {dateText(nextExpiry, today)}</span>
      </LoadingButton>
      {rejected === null ? null : (
        <span role='alert' className='text-label text-danger'>
          {rejected}
        </span>
      )}
    </span>
  );
}
