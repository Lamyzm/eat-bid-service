/**
 * @module 책임: 고객 화면 사업장 줄 아래에 그 사업장과 같은 공고에 함께 넣은 다른 고객을 상대마다 한 줄로 그린다(admin-ia README §5.2, #707).
 * 상대 쪽 비율을 앞에 두고, 이 사업장이 셀 수 없으면 0건이 아니라 지역을 정하라고 쓴다.
 */
'use client';

import { Temporal } from '@eatbid/domain';

import type { OperatorSharedBusiness } from '@/api/operator';
import { Skeleton } from '@/shared/ui/skeleton';
import { TableCell, TableRow } from '@/shared/ui/table';

import {
  counterpartLine,
  UNCOUNTABLE_TARGET_TEXT,
  windowText
} from '@/app/(admin)/admin/_shared-customers/utils/present-shared';
import { useSharedCustomers } from '../hooks/use-shared-customers';
import { SharedAttemptsDialog } from './shared-attempts-dialog';

interface SharedCustomerRowProps {
  readonly workspaceId: string;
  readonly registeredBusinessId: string;
  readonly businessName: string;
  readonly columnCount: number;
  /** KST 오늘(`2026-12-11`)이다. 사업장 표는 서버가 그리므로 Temporal 값 대신 글로 건넌다 — client 경계는 평범한 값만 넘긴다. */
  readonly today: string;
}

function Lines({
  workspaceId,
  business,
  businessName,
  today
}: {
  readonly workspaceId: string;
  readonly business: OperatorSharedBusiness;
  readonly businessName: string;
  readonly today: Temporal.PlainDate;
}) {
  if (business.basis === null) return <p className='text-ink-3'>{UNCOUNTABLE_TARGET_TEXT}</p>;
  const hidden = business.counterpartCount - business.counterparts.length;
  const tail = [
    hidden > 0 ? `외 ${hidden}곳` : null,
    business.uncountableCount > 0 ? `셀 수 없음 ${business.uncountableCount}곳` : null
  ].filter((part): part is string => part !== null);
  if (business.counterparts.length === 0) {
    return <p className='text-ink-3'>{['함께 넣은 고객 없음', ...tail].join(' · ')}</p>;
  }
  // 상대 이름·상태·함께 수·나머지를 칸으로 맞춘다. 줄마다 길이가 달라도 함께 수와 비율이 같은 자리에 서서 위아래로 견줄 수 있다.
  return (
    <>
      <ul className='grid grid-cols-[max-content_max-content_max-content_minmax(0,1fr)] items-center gap-x-3'>
        {business.counterparts.map((counterpart) => {
          const line = counterpartLine(counterpart, today.year);
          return (
            <li key={counterpart.registeredBusinessId} className='contents'>
              <b className='font-semibold'>{line.name}</b>
              <span className='text-ink-3'>{line.standing}</span>
              <SharedAttemptsDialog
                workspaceId={workspaceId}
                registeredBusinessId={business.registeredBusinessId}
                counterpartWorkspaceId={counterpart.customer.workspaceId}
                businessName={businessName}
                counterpartName={line.name}
                trigger={line.shared}
                today={today}
              />
              <span className='text-ink-2 tabular-nums'>{line.detail}</span>
            </li>
          );
        })}
      </ul>
      {tail.length === 0 ? null : <p className='text-ink-3 tabular-nums'>{tail.join(' · ')}</p>}
    </>
  );
}

export function SharedCustomerRow({
  workspaceId,
  registeredBusinessId,
  businessName,
  columnCount,
  today
}: SharedCustomerRowProps) {
  const read = useSharedCustomers(workspaceId);
  const day = Temporal.PlainDate.from(today);
  const business =
    read.kind === 'ready'
      ? read.board.businesses.find((entry) => entry.registeredBusinessId === registeredBusinessId)
      : undefined;
  return (
    <TableRow className='border-line hover:bg-transparent'>
      <TableCell colSpan={columnCount} className='px-3 pt-0 pb-3 text-label whitespace-normal'>
        <div className='grid gap-1 rounded-control bg-press px-3 py-2'>
          <p className='font-semibold text-ink-2 tabular-nums'>
            함께 넣은 고객
            {read.kind === 'ready' ? (
              <span className='font-normal text-ink-3'> · {windowText(read.board.window)}</span>
            ) : null}
          </p>
          {read.kind === 'reading' ? (
            <Skeleton className='h-5 w-2/3' />
          ) : read.kind === 'failed' ? (
            <p className='text-ink-3'>
              함께 넣은 고객을 불러오지 못했어요{' '}
              <button
                type='button'
                onClick={read.retry}
                className='font-semibold text-brand-strong hover:underline'
              >
                다시 불러오기
              </button>
            </p>
          ) : business === undefined ? (
            <p className='text-ink-3'>{UNCOUNTABLE_TARGET_TEXT}</p>
          ) : (
            <Lines
              workspaceId={workspaceId}
              business={business}
              businessName={businessName}
              today={day}
            />
          )}
        </div>
      </TableCell>
    </TableRow>
  );
}
