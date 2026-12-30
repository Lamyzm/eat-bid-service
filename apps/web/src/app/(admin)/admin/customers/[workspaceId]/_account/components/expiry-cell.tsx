/**
 * @module 책임: 하늘색 띠의 `만료일` 칸을 그린다 — 만료일과 남은 날, 지난번 그대로 한 번에 연장하는 단추, 다른 기간으로 연장하는 펼침
 * (admin-area §6·§7).
 */
'use client';

import type { Temporal } from '@eatbid/domain';

import { extendAccountPass } from '@/api/operator';
import { ExtendButton } from '@/app/(admin)/admin/customers/_components/extend-button';
import { usePassCommand } from '@/app/(admin)/admin/customers/_hooks/use-pass-command';
import {
  extendActionOf,
  type ExtendTarget
} from '@/app/(admin)/admin/customers/_utils/extension-plan';
import {
  daysLeftOf,
  expiryNoteText,
  expiryText
} from '@/app/(admin)/admin/customers/_utils/present-customer';
import { cn } from '@/shared/lib/cn';

import type { PassFormCommand } from '@/app/(admin)/admin/customers/[workspaceId]/_utils/pass-form';
import { BandCell, BandValue, ON_BAND } from './band-cell';
import { ExtendPopover } from './extend-popover';

/** 이 날수부터는 연장을 챙길 때라 남은 날을 갈색으로 둔다. 목록의 `만료 7일 전`과 같은 기준이다. */
const SOON_DAYS = 7;

export function ExpiryCell({
  target,
  endsAt,
  name,
  headingId,
  now,
  today
}: {
  readonly target: ExtendTarget;
  readonly endsAt: string;
  readonly name: string;
  /** 연장을 취소한 뒤 단추가 사라지면 초점을 보낼 화면 제목이다. */
  readonly headingId: string;
  readonly now: Temporal.Instant;
  readonly today: Temporal.PlainDate;
}) {
  const extend = usePassCommand(
    (command: PassFormCommand) => extendAccountPass(target.workspaceId, command),
    { quiet: true }
  );
  const action = extendActionOf(target, today);
  const daysLeft = daysLeftOf(endsAt, today);
  const expired = target.pass.state === 'expired';
  const primary = expired && action?.kind === 'extend';
  return (
    <BandCell
      label='만료일'
      actions={
        <>
          {action === null ? null : (
            <div className='w-38'>
              <ExtendButton
                target={target}
                action={action}
                name={name}
                now={now}
                today={today}
                primary={primary}
                blocked={extend.isPending}
                fallbackFocusId={headingId}
                className={cn('h-11.5', !primary && ON_BAND)}
              />
            </div>
          )}
          <ExtendPopover
            label={action === null ? '연장' : '다른 기간'}
            lastMonths={target.pass.lastPass?.months ?? null}
            base={{ now, liveEndsAt: expired ? null : endsAt }}
            command={extend}
            today={today}
            className={`w-38 ${ON_BAND}`}
          />
        </>
      }
    >
      <BandValue>{expiryText(endsAt, today)}</BandValue>
      <span
        className={cn(
          'tabular-nums',
          daysLeft >= 0 && daysLeft <= SOON_DAYS && 'font-semibold text-caution'
        )}
      >
        {expiryNoteText(daysLeft)}
      </span>
    </BandCell>
  );
}
