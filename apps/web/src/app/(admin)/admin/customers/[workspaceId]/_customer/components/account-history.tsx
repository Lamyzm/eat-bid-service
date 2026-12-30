/**
 * @module 책임: `이용권과 칸 이력`을 그린다 — 언제, 무엇을, 처리자와 자세한 글, 가장 나중 기간에만 `취소`와 그 기한(admin-area §6.6·§7.1).
 * 최근 20줄을 먼저 보이고 `더 보기`로 나머지를 연다.
 */
'use client';

import { Temporal } from '@eatbid/domain';
import { customerStateCopy } from '@eatbid/state-words';
import { useState } from 'react';

import {
  cancelAccountPass,
  type OperatorAccountPass,
  type OperatorBusinessSlotChange,
  type OperatorCustomerBusiness
} from '@/api/operator';
import { kstDateOf } from '@/app/(admin)/admin/_utils/pass-dates';
import { useFocusHeadingAfterVanish } from '@/app/(admin)/admin/customers/_hooks/use-focus-heading-after-vanish';
import { usePassCommand } from '@/app/(admin)/admin/customers/_hooks/use-pass-command';
import { rejectedTextOf } from '@/app/(admin)/admin/customers/_utils/present-customer';
import { stateActionLabel } from '@/shared/lib/state-action';
import { Button } from '@/shared/ui/button';
import { LoadingButton } from '@/shared/ui/loading-button';
import { Skeleton } from '@/shared/ui/skeleton';

import { useAccountHistory } from '../hooks/use-account-history';
import type { HistoryEntry } from '../utils/present-history';

const HISTORY_HEADING_ID = 'history-title';
const FIRST_ROWS = 20;
// 실패 문장은 상태 사전에서 가져온다(apps/web AGENTS 화면 상태).
const READ_FAILED = customerStateCopy('cell.read-failed', { subject: '사업장·지역 기록' }).title;
const RETRY_LABEL = stateActionLabel('cell.read-failed', 'retry');

interface AccountHistoryProps {
  readonly workspaceId: string;
  readonly board: OperatorAccountPass;
  readonly slotChanges: readonly OperatorBusinessSlotChange[];
  readonly businesses: readonly OperatorCustomerBusiness[];
}

export function AccountHistory({
  workspaceId,
  board,
  slotChanges,
  businesses
}: AccountHistoryProps) {
  const today = kstDateOf(Temporal.Instant.from(board.asOf));
  const [all, setAll] = useState(false);
  const { reading, entries, retry } = useAccountHistory({
    workspaceId,
    board,
    slotChanges,
    businesses,
    today
  });
  const shown = all ? entries : entries.slice(0, FIRST_ROWS);
  return (
    <section
      aria-labelledby={HISTORY_HEADING_ID}
      className='grid content-start gap-2 rounded-panel bg-panel px-3.5 py-4'
    >
      <h2 id={HISTORY_HEADING_ID} className='text-body font-bold'>
        이용권과 칸 이력
      </h2>
      {reading ? (
        <Skeleton className='h-60' />
      ) : (
        <ul>
          {shown.map((entry) => (
            <HistoryRow key={entry.key} entry={entry} workspaceId={workspaceId} today={today} />
          ))}
        </ul>
      )}
      {retry === null ? null : (
        <p role='alert' className='flex items-center gap-2 text-label text-ink-3'>
          {READ_FAILED}
          <Button variant='outline' size='sm' onClick={retry}>
            {RETRY_LABEL}
          </Button>
        </p>
      )}
      {!reading && entries.length > FIRST_ROWS ? (
        // 펼친 뒤에도 같은 단추가 남아 초점이 화면 밖으로 떨어지지 않는다.
        <Button
          variant='outline'
          size='sm'
          className='justify-self-start'
          aria-expanded={all}
          onClick={() => setAll((shownAll) => !shownAll)}
        >
          {all ? '접기' : '더 보기'}
        </Button>
      ) : null}
    </section>
  );
}

/** 가운뎃점이 다음 줄 머리로 넘어가지 않게 앞말에 붙인다. */
function keepDots(text: string): string {
  return text.replaceAll(' · ', '\u00a0· ');
}

function HistoryRow({
  entry,
  workspaceId,
  today
}: {
  readonly entry: HistoryEntry;
  readonly workspaceId: string;
  readonly today: Temporal.PlainDate;
}) {
  return (
    <li className='grid grid-cols-[5.5rem_minmax(0,1fr)_auto] gap-x-3 py-2 text-label'>
      <span className='text-ink-3 tabular-nums'>{entry.at}</span>
      <b className='font-bold text-balance break-keep tabular-nums'>{keepDots(entry.title)}</b>
      <span className='text-ink-3'>{entry.actor}</span>
      {entry.detail === null ? null : (
        <span className='col-span-2 col-start-2 wrap-anywhere break-keep text-ink-2 tabular-nums'>
          {entry.detail}
        </span>
      )}
      {entry.cancel === null ? null : (
        <CancelPass
          workspaceId={workspaceId}
          title={entry.title}
          cancel={entry.cancel}
          today={today}
        />
      )}
    </li>
  );
}

function CancelPass({
  workspaceId,
  title,
  cancel,
  today
}: {
  readonly workspaceId: string;
  readonly title: string;
  readonly cancel: NonNullable<HistoryEntry['cancel']>;
  readonly today: Temporal.PlainDate;
}) {
  // 취소하면 이 단추가 사라진다. 켜기를 취소했을 때는 화면이 새 고객 화면으로 바뀌는데, 이 제목은 두 화면에 모두 있다.
  const markSucceeded = useFocusHeadingAfterVanish(HISTORY_HEADING_ID);
  const command = usePassCommand(
    () => cancelAccountPass(workspaceId, { accountPassId: cancel.accountPassId }),
    { onSaved: markSucceeded }
  );
  const rejected = rejectedTextOf(command.data, today);
  return (
    <div className='col-span-2 col-start-2'>
      <span className='flex items-center gap-2 text-ink-3'>
        <LoadingButton
          variant='link'
          size='sm'
          className='px-0'
          aria-label={`취소, ${title}`}
          loading={command.isPending}
          onClick={() => command.mutate()}
        >
          취소
        </LoadingButton>
        {cancel.deadline}
      </span>
      {rejected === null ? null : (
        <p role='alert' className='text-label font-semibold text-danger'>
          {rejected}
        </p>
      )}
    </div>
  );
}
