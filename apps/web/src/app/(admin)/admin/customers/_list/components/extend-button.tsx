/**
 * @module 책임: 목록 한 줄의 연장 단추를 그린다 — 지난번 기간·사유 그대로 한 번 누름 연장, 오늘 연장한 줄은 같은 자리에서 취소, 고를 것이
 * 있거나 아직 켜지 않은 계정은 고객 화면으로 가는 링크다(admin-area §7). 표와 좁은 화면 카드가 같은 단추를 쓴다.
 */
'use client';

import type { Temporal } from '@eatbid/domain';
import Link from 'next/link';
import type { MouseEvent } from 'react';

import {
  cancelAccountPass,
  extendAccountPass,
  type OperatorAccountPass,
  type OperatorCustomerSummary
} from '@/api/operator';
import { usePassCommand } from '@/app/(admin)/admin/customers/_hooks/use-pass-command';
import {
  GRANT_REASON_TEXT,
  rejectionText
} from '@/app/(admin)/admin/customers/_utils/present-customer';
import { dateText } from '@/app/(admin)/admin/_utils/operator-text';
import { previewExpiry } from '@/app/(admin)/admin/_utils/pass-dates';
import { buildCustomerRoute } from '@/routing/admin';
import { cn } from '@/shared/lib/cn';
import { buttonVariants } from '@/shared/ui/button';
import { LoadingButton } from '@/shared/ui/loading-button';

import {
  oneClickPlan,
  todayExtensionOf,
  type ExtensionPlan,
  type TodayExtension
} from '../utils/extension-plan';

const SHAPE = 'h-12 w-full px-1.5 text-control';

/** 첫 줄은 할 일, 둘째 줄은 누르면 될 결과나 지난번 사유다. */
function TwoLines({ first, second }: { readonly first: string; readonly second: string }) {
  return (
    <span className='grid justify-items-center leading-tight'>
      <span>{first}</span>
      <span className='text-table font-medium text-ink-2 tabular-nums'>{second}</span>
    </span>
  );
}

interface ExtendButtonProps {
  readonly customer: OperatorCustomerSummary;
  readonly name: string;
  readonly today: Temporal.PlainDate;
  readonly now: Temporal.Instant;
  /** 연장이 저장된 바로 뒤, 목록을 다시 읽기 전에 부른다. 부르는 쪽이 이 줄의 자리를 지킨다. */
  readonly onExtended: (accountPass: OperatorAccountPass) => void;
}

export function ExtendButton(props: ExtendButtonProps) {
  const { customer, today } = props;
  const extended = todayExtensionOf(customer, today);
  const plan = oneClickPlan(customer);
  if (extended === null && plan === null) return <CustomerLink {...props} />;
  return <PassButton {...props} extended={extended} plan={plan} />;
}

/** 켤 계정이거나, 지난번이 `직접`·시범·무료라 기간과 사유를 골라야 하는 고객이다. */
function CustomerLink({ customer, name }: ExtendButtonProps) {
  const off = customer.isNew || customer.pass.state === 'none';
  const last = customer.pass.lastPass;
  const lastText = last === null || last.months === null ? '직접' : GRANT_REASON_TEXT[last.reason];
  return (
    <Link
      href={buildCustomerRoute(customer.workspaceId)}
      // 접근 가능한 이름은 보이는 글로 시작해야 음성 명령으로 누를 수 있다(label-in-name).
      aria-label={off ? `계정 켜기 ${name}` : `연장 지난번 ${lastText} ${name}`}
      className={cn(buttonVariants({ variant: off ? 'default' : 'outline' }), SHAPE)}
    >
      {off ? '계정 켜기' : <TwoLines first='연장' second={`지난번 ${lastText}`} />}
    </Link>
  );
}

/** 연장과 취소가 한 단추다. 연장한 뒤에도 같은 단추가 남아 초점이 화면 밖으로 떨어지지 않는다. */
function PassButton({
  customer,
  name,
  today,
  now,
  onExtended,
  extended,
  plan
}: ExtendButtonProps & {
  readonly extended: TodayExtension | null;
  readonly plan: ExtensionPlan | null;
}) {
  const extend = usePassCommand(
    (input: ExtensionPlan) =>
      extendAccountPass(customer.workspaceId, {
        length: { kind: 'months', months: input.months },
        reason: input.reason,
        // 입금자는 입금 사유일 때만 잇는다. 정정 연장에 지난 입금자를 붙이면 그 사람이 또 낸 것처럼 읽힌다.
        ...(input.payerName !== null && input.reason === 'payment'
          ? { payerName: input.payerName }
          : {})
      }),
    { onSaved: onExtended }
  );
  const cancel = usePassCommand((accountPassId: string) =>
    cancelAccountPass(customer.workspaceId, { accountPassId })
  );
  const command = extended === null ? extend : cancel;
  const rejected =
    command.data?.kind === 'rejected' ? rejectionText(command.data.rejection, today) : null;

  const press = (event: MouseEvent) => {
    if (extended === null) {
      if (plan !== null) extend.mutate(plan);
      return;
    }
    // 연장을 두 번 눌러도 둘째 누름이 취소가 되지 않게 한다. 저장이 빠르면 두 누름 사이에 단추가 취소로 바뀐다.
    if (event.detail > 1) return;
    cancel.mutate(extended.accountPassId);
  };
  const shown =
    extended === null
      ? planText(customer, plan, today, now)
      : // 새 만료일은 바로 옆 칸이 말한다.
        { first: extended.kind === 'granted' ? '오늘 켰어요' : '연장했어요', second: '취소' };
  return (
    <span className='grid gap-0.5'>
      <LoadingButton
        variant={extended === null ? 'outline' : 'secondary'}
        className={SHAPE}
        loading={extend.isPending || cancel.isPending}
        onClick={press}
        aria-label={`${shown.first}, ${shown.second}, ${name}`}
      >
        <TwoLines {...shown} />
      </LoadingButton>
      {rejected === null ? null : (
        <span role='alert' className='text-table font-semibold break-keep text-danger'>
          {rejected}
        </span>
      )}
    </span>
  );
}

function planText(
  customer: OperatorCustomerSummary,
  plan: ExtensionPlan | null,
  today: Temporal.PlainDate,
  now: Temporal.Instant
): { readonly first: string; readonly second: string } {
  if (plan === null) return { first: '연장', second: '' };
  const next = previewExpiry({ now, liveEndsAt: customer.pass.endsAt, months: plan.months });
  return {
    first: `${plan.months}달 연장 · ${GRANT_REASON_TEXT[plan.reason]}`,
    second: `만료일 ${dateText(next, today)}`
  };
}
