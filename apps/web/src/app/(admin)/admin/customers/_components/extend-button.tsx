/**
 * @module 책임: 이용권을 지난번 기간·사유 그대로 한 번 누름으로 연장하고, 오늘 연장한 것은 같은 자리에서 취소하는 두 줄 단추를 그린다
 * (admin-area §7). 목록 줄과 고객 한 명 화면의 만료일 칸이 같은 단추를 쓴다. 지금 할 일은 `extendActionOf`가 정한다.
 */
'use client';

import type { Temporal } from '@eatbid/domain';
import type { MouseEvent } from 'react';

import { cancelAccountPass, extendAccountPass, type OperatorAccountPass } from '@/api/operator';
import { dateText } from '@/app/(admin)/admin/_utils/operator-text';
import { previewExpiry } from '@/app/(admin)/admin/_utils/pass-dates';
import { cn } from '@/shared/lib/cn';
import { LoadingButton } from '@/shared/ui/loading-button';

import { useFocusHeadingAfterVanish } from '../_hooks/use-focus-heading-after-vanish';
import { usePassCommand } from '../_hooks/use-pass-command';
import type { ExtendAction, ExtendTarget, ExtensionPlan } from '../_utils/extension-plan';
import { GRANT_REASON_TEXT, rejectionText } from '../_utils/present-customer';

/** 첫 줄은 할 일, 둘째 줄은 누르면 될 결과나 지난번 사유다. */
export function TwoLines({
  first,
  second,
  onBrand = false
}: {
  readonly first: string;
  readonly second: string;
  /** 파란 단추 위에서는 둘째 줄도 단추 글 색을 따른다. */
  readonly onBrand?: boolean;
}) {
  return (
    <span className='grid justify-items-center leading-tight'>
      <span>{first}</span>
      <span className={cn('text-table font-medium tabular-nums', !onBrand && 'text-ink-2')}>
        {second}
      </span>
    </span>
  );
}

interface ExtendButtonProps {
  readonly target: ExtendTarget;
  readonly action: ExtendAction;
  readonly name: string;
  readonly today: Temporal.PlainDate;
  readonly now: Temporal.Instant;
  /** 만료된 계정처럼 연장이 이 자리의 첫 할 일이면 파란 단추로 그린다. */
  readonly primary?: boolean;
  /** 곁의 `다른 기간`으로 연장하는 중이다. 그동안 옛 만료일을 든 이 단추가 한 번 더 연장하지 않게 막는다. */
  readonly blocked?: boolean;
  readonly className?: string;
  /** 연장이 저장된 바로 뒤, 화면을 다시 읽기 전에 부른다. 목록은 이때 이 줄의 자리를 지킨다. */
  readonly onExtended?: (accountPass: OperatorAccountPass) => void;
  /** 취소한 뒤 이 단추가 사라지면(지난번 기간을 이을 수 없는 계정) 초점을 보낼 제목의 id다. */
  readonly fallbackFocusId?: string;
}

/** 연장과 취소가 한 단추다. 연장한 뒤에도 같은 단추가 남아 초점이 화면 밖으로 떨어지지 않는다. */
export function ExtendButton({
  target,
  action,
  name,
  today,
  now,
  primary = false,
  blocked = false,
  className,
  onExtended,
  fallbackFocusId
}: ExtendButtonProps) {
  const markSucceeded = useFocusHeadingAfterVanish(fallbackFocusId);
  const extend = usePassCommand(
    (input: ExtensionPlan) =>
      extendAccountPass(target.workspaceId, {
        length: { kind: 'months', months: input.months },
        reason: input.reason,
        // 입금자는 입금 사유일 때만 잇는다. 정정 연장에 지난 입금자를 붙이면 그 사람이 또 낸 것처럼 읽힌다.
        ...(input.payerName !== null && input.reason === 'payment'
          ? { payerName: input.payerName }
          : {})
      }),
    { onSaved: onExtended }
  );
  const cancel = usePassCommand(
    (accountPassId: string) => cancelAccountPass(target.workspaceId, { accountPassId }),
    { onSaved: markSucceeded }
  );
  const command = action.kind === 'extend' ? extend : cancel;
  const rejected =
    command.data?.kind === 'rejected' ? rejectionText(command.data.rejection, today) : null;

  const press = (event: MouseEvent) => {
    if (action.kind === 'extend') {
      extend.mutate(action.plan);
      return;
    }
    // 연장을 두 번 눌러도 둘째 누름이 취소가 되지 않게 한다. 저장이 빠르면 두 누름 사이에 단추가 취소로 바뀐다.
    if (event.detail > 1) return;
    cancel.mutate(action.extension.accountPassId);
  };
  const shown = textOf(target, action, today, now);
  const extendVariant = primary ? 'default' : 'outline';
  return (
    <span className='grid gap-0.5'>
      <LoadingButton
        variant={action.kind === 'extend' ? extendVariant : 'secondary'}
        className={cn('h-12 w-full px-1.5 text-control', className)}
        loading={extend.isPending || cancel.isPending}
        disabled={blocked}
        focusableWhenDisabled
        onClick={press}
        aria-label={`${shown.first}, ${shown.second}, ${name}`}
      >
        <TwoLines {...shown} onBrand={primary && action.kind === 'extend'} />
      </LoadingButton>
      {rejected === null ? null : (
        <span role='alert' className='text-table font-semibold break-keep text-danger'>
          {rejected}
        </span>
      )}
    </span>
  );
}

function textOf(
  target: ExtendTarget,
  action: ExtendAction,
  today: Temporal.PlainDate,
  now: Temporal.Instant
): { readonly first: string; readonly second: string } {
  if (action.kind === 'cancel') {
    // 새 만료일은 바로 옆이 말한다.
    return {
      first: action.extension.kind === 'granted' ? '오늘 켰어요' : '연장했어요',
      second: '취소'
    };
  }
  const { months, reason } = action.plan;
  const next = previewExpiry({ now, liveEndsAt: target.pass.endsAt, months });
  return {
    first: `${months}달 연장 · ${GRANT_REASON_TEXT[reason]}`,
    second: `만료일 ${dateText(next, today)}`
  };
}
