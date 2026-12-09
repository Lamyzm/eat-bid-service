/**
 * @module 책임: 고객 한 명의 이용권 변경 이력을 표로 그리고, 가장 나중 줄에만 `취소`와 그 기한을 그 자리에 둔다(admin-area §6.6·§7.1).
 * 최근 20줄을 먼저 보이고 `더 보기`로 나머지를 연다.
 */
'use client';

import { Temporal } from '@eatbid/domain';
import { useState } from 'react';

import { cancelAccountPass, type OperatorAccountPass } from '@/api/operator';
import { Button } from '@/shared/ui/button';
import { LoadingButton } from '@/shared/ui/loading-button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import { usePassCommand } from '@/app/(admin)/admin/customers/_hooks/use-pass-command';
import { kstDateOf } from '@/app/(admin)/admin/customers/_utils/pass-dates';
import { momentText, rejectionText } from '@/app/(admin)/admin/customers/_utils/present-customer';
import { cancelDeadlineText, eventReasonText, eventText } from '../utils/present-pass';

const FIRST_ROWS = 20;
const HEAD = 'px-3 text-label font-medium text-ink-3';

export function HistoryTable({
  workspaceId,
  board
}: {
  readonly workspaceId: string;
  readonly board: OperatorAccountPass;
}) {
  const today = kstDateOf(Temporal.Instant.from(board.asOf));
  const [all, setAll] = useState(false);
  const cancel = usePassCommand((accountPassId: string) =>
    cancelAccountPass(workspaceId, { accountPassId })
  );
  // 서버가 취소 기한을 붙여 준 줄이 가장 나중 줄이다. 그 줄을 만든 사건(발급·연장) 한 줄에만 취소를 둔다.
  const cancelable = board.passes.find((pass) => pass.cancelableUntil !== null) ?? null;
  const cancelEventIndex =
    cancelable === null
      ? -1
      : board.events.findIndex(
          (event) =>
            event.accountPassId === cancelable.accountPassId &&
            (event.kind === 'granted' || event.kind === 'extended')
        );
  const events = all ? board.events : board.events.slice(0, FIRST_ROWS);
  const rejected =
    cancel.data?.kind === 'rejected' ? rejectionText(cancel.data.rejection, today) : null;

  return (
    <section aria-labelledby='history-title' className='rounded-panel bg-panel'>
      <h2 id='history-title' className='px-3.5 pt-4 pb-1.5 text-body font-bold'>
        변경 이력
      </h2>
      {board.events.length === 0 ? (
        <p className='px-3.5 pb-4 text-body text-ink-3'>아직 없어요</p>
      ) : (
        <Table className='text-body'>
          <TableHeader>
            <TableRow className='hover:bg-transparent'>
              <TableHead scope='col' className={HEAD}>
                언제
              </TableHead>
              <TableHead scope='col' className={HEAD}>
                처리자
              </TableHead>
              <TableHead scope='col' className={HEAD}>
                무엇을
              </TableHead>
              <TableHead scope='col' className={HEAD}>
                사유
              </TableHead>
              <TableHead scope='col' className={HEAD}>
                입금자
              </TableHead>
              <TableHead scope='col' className={HEAD}>
                메모
              </TableHead>
              <TableHead scope='col' className={HEAD}>
                <span className='sr-only'>취소</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {events.map((event, index) => (
              <TableRow
                key={`${event.kind}-${event.accountPassId}-${event.occurredAt}`}
                className='h-12 border-line'
              >
                <TableCell className='px-3 text-ink-3 tabular-nums'>
                  {momentText(event.occurredAt, today)}
                </TableCell>
                <TableCell className='px-3'>
                  {event.actorPrincipalId === null ? '옮기기' : '운영자'}
                </TableCell>
                <TableCell className='px-3 tabular-nums'>{eventText(event, today)}</TableCell>
                <TableCell className='px-3'>{eventReasonText(event)}</TableCell>
                <TableCell className='px-3'>{event.payerName ?? '–'}</TableCell>
                <TableCell className='max-w-64 truncate px-3 text-ink-3'>
                  {event.memo ?? '–'}
                </TableCell>
                <TableCell className='px-3'>
                  {index === cancelEventIndex && cancelable !== null ? (
                    <span className='inline-flex items-center gap-1.5'>
                      <LoadingButton
                        variant='ghost'
                        size='sm'
                        className='text-brand-strong'
                        loading={cancel.isPending}
                        onClick={() => cancel.mutate(cancelable.accountPassId)}
                      >
                        취소
                      </LoadingButton>
                      <span className='text-label text-ink-3'>
                        {cancelDeadlineText(cancelable)}
                      </span>
                    </span>
                  ) : null}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {rejected === null ? null : (
        <p role='status' className='px-3.5 pb-3 text-label text-danger'>
          {rejected}
        </p>
      )}
      {!all && board.events.length > FIRST_ROWS ? (
        <div className='px-3.5 pb-3'>
          <Button variant='outline' size='sm' onClick={() => setAll(true)}>
            더 보기
          </Button>
        </div>
      ) : null}
    </section>
  );
}
