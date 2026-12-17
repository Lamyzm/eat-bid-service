/**
 * @module 책임: 고객 한 명의 변경 이력(이용권 기록과 계정 쪽 기록 — 사업장 등록·빼기, 넣을 지역 변경, 새 고객에서 빼기)을 시각순 한 표로 그리고,
 * 이용권 가장 나중 줄에만 `취소`와 그 기한을 그 자리에 둔다(admin-area §6.6·§7.1, ADR 0094 결정 4). 최근 20줄을 먼저 보이고 `더 보기`로
 * 나머지를 연다. 계정 쪽 기록을 못 읽으면 이용권 기록만 그리고 그 사실을 판 아래 한 줄로 말한다.
 */
'use client';

import { Temporal } from '@eatbid/domain';
import { customerStateCopy } from '@eatbid/state-words';
import { useState } from 'react';

import {
  cancelAccountPass,
  type AccountPassEvent,
  type OperatorAccountPass,
  type OperatorCustomerChange
} from '@/api/operator';
import { stateActionLabel } from '@/shared/lib/state-action';
import { Button } from '@/shared/ui/button';
import { LoadingButton } from '@/shared/ui/loading-button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import { usePassCommand } from '@/app/(admin)/admin/customers/_hooks/use-pass-command';
import { kstDateOf } from '@/app/(admin)/admin/_utils/pass-dates';
import { rejectionText } from '@/app/(admin)/admin/customers/_utils/present-customer';
import { momentText } from '@/app/(admin)/admin/_utils/operator-text';
import { useAreaCatalog } from '@/app/(admin)/admin/customers/[workspaceId]/_business-area/hooks/use-area-catalog';
import { qualifiedAreaName } from '@/app/(admin)/admin/customers/[workspaceId]/_business-area/utils/present-area';
import { useCustomerChanges } from '../hooks/use-customer-changes';
import { changeActorText, changeWhatText, type AreaNameOf } from '../utils/present-change';
import { cancelDeadlineText, eventReasonText, eventText } from '../utils/present-pass';

const FIRST_ROWS = 20;
// 실패 문장은 상태 사전에서 가져온다(apps/web AGENTS 화면 상태).
const readFailure = customerStateCopy('cell.read-failed', { subject: '사업장·지역 기록' });
const RETRY_LABEL = stateActionLabel('cell.read-failed', 'retry');
const HEAD = 'px-3 text-label font-medium text-ink-3';
const WHAT = 'min-w-40 px-3 tabular-nums break-keep whitespace-normal';

/** 숫자 사이 하이픈(날짜·사업자번호)에서 줄이 바뀌면 값 하나가 두 줄로 갈려 읽힌다. 접힌 무엇을 칸에서 그 토막만 한 줄로 묶는다(#885). */
function WhatText({ text }: { readonly text: string }) {
  return text.split(/(\S*\d-\d\S*)/).map((part, index) =>
    index % 2 === 1 ? (
      <span key={index} className='whitespace-nowrap'>
        {part}
      </span>
    ) : (
      part
    )
  );
}

type HistoryRow =
  | { readonly kind: 'pass'; readonly event: AccountPassEvent; readonly index: number }
  | { readonly kind: 'account'; readonly change: OperatorCustomerChange };

function occurredAt(row: HistoryRow): Temporal.Instant {
  return Temporal.Instant.from(row.kind === 'pass' ? row.event.occurredAt : row.change.occurredAt);
}

/** 두 기록을 최근 순 한 줄로 합친다. 같은 시각이면 이용권 기록이 위다(정렬은 안정적이라 각 기록 안 차례는 그대로다). */
function mergedRows(
  events: readonly AccountPassEvent[],
  changes: readonly OperatorCustomerChange[]
): HistoryRow[] {
  const rows: HistoryRow[] = [
    ...events.map((event, index): HistoryRow => ({ kind: 'pass', event, index })),
    ...changes.map((change): HistoryRow => ({ kind: 'account', change }))
  ];
  return rows.toSorted((left, right) =>
    Temporal.Instant.compare(occurredAt(right), occurredAt(left))
  );
}

function rowKey(row: HistoryRow): string {
  if (row.kind === 'pass') {
    return `pass-${row.event.kind}-${row.event.accountPassId}-${row.event.occurredAt}`;
  }
  const change = row.change;
  return change.kind === 'new-customer-dismissed'
    ? `dismissed-${change.occurredAt}`
    : `${change.kind}-${change.registeredBusinessId}-${change.occurredAt}`;
}

export function HistoryTable({
  workspaceId,
  board
}: {
  readonly workspaceId: string;
  readonly board: OperatorAccountPass;
}) {
  const today = kstDateOf(Temporal.Instant.from(board.asOf));
  const [all, setAll] = useState(false);
  const read = useCustomerChanges(workspaceId);
  const changes = read.kind === 'ready' ? read.changes.items : [];
  const catalog = useAreaCatalog(changes.some((change) => change.kind === 'area-changed'));
  const areaNameOf: AreaNameOf = (codeValueId) => {
    if (catalog.kind !== 'ready') return null;
    for (const group of catalog.groups) {
      for (const area of [group.all, ...group.parts]) {
        if (area.codeValueId === codeValueId) return qualifiedAreaName(area, catalog.index);
      }
    }
    return null;
  };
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
  const merged = mergedRows(board.events, changes);
  const rows = all ? merged : merged.slice(0, FIRST_ROWS);
  const rejected =
    cancel.data?.kind === 'rejected' ? rejectionText(cancel.data.rejection, today) : null;

  return (
    <section aria-labelledby='history-title' className='rounded-panel bg-panel'>
      <h2 id='history-title' className='px-3.5 pt-4 pb-1.5 text-body font-bold'>
        변경 이력
      </h2>
      {merged.length === 0 ? (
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
            {rows.map((row) =>
              row.kind === 'pass' ? (
                <TableRow key={rowKey(row)} className='h-12 border-line'>
                  <TableCell className='px-3 text-ink-3 tabular-nums'>
                    {momentText(row.event.occurredAt, today)}
                  </TableCell>
                  <TableCell className='px-3'>
                    {row.event.actorPrincipalId === null ? '옮기기' : '운영자'}
                  </TableCell>
                  {/* 무엇을은 이력마다 길이가 달라 접을 수 있게 둔다. 접지 않으면 표 최소 폭이 왼쪽 칸(1366 폭에서 630px)을 넘어 가로로 밀린다(#885). */}
                  <TableCell className={WHAT}>
                    <WhatText text={eventText(row.event, today)} />
                  </TableCell>
                  <TableCell className='px-3'>{eventReasonText(row.event)}</TableCell>
                  <TableCell className='px-3'>{row.event.payerName ?? '–'}</TableCell>
                  {/* 메모는 칸 폭을 묶고 줄을 접는다 — 메모가 보이는 곳은 이 표뿐이라 자르지 않고, 넓게 두면 긴 메모가 표를 왼쪽 칸보다
                      넓혀 끝의 취소가 가로로 밀린다(#885). 메모가 있을 때만 최소 폭을 줘 어절마다 한 줄로 짓눌리지 않게 한다. */}
                  <TableCell
                    className={`max-w-40 px-3 wrap-anywhere break-keep whitespace-normal text-ink-3 ${row.event.memo === null ? '' : 'min-w-32'}`}
                  >
                    {row.event.memo ?? '–'}
                  </TableCell>
                  <TableCell className='px-3'>
                    {row.index === cancelEventIndex && cancelable !== null ? (
                      // 취소와 그 기한을 위아래로 쌓아 칸 폭을 줄인다 — 나란히 두면 표가 왼쪽 칸보다 넓어진다(#885).
                      <span className='inline-flex flex-col items-start'>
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
              ) : (
                <TableRow key={rowKey(row)} className='h-12 border-line'>
                  <TableCell className='px-3 text-ink-3 tabular-nums'>
                    {momentText(row.change.occurredAt, today)}
                  </TableCell>
                  <TableCell className='px-3'>{changeActorText(row.change)}</TableCell>
                  <TableCell className={WHAT}>
                    <WhatText text={changeWhatText(row.change, areaNameOf)} />
                  </TableCell>
                  <TableCell className='px-3'>–</TableCell>
                  <TableCell className='px-3'>–</TableCell>
                  <TableCell className='px-3 text-ink-3'>–</TableCell>
                  <TableCell className='px-3' />
                </TableRow>
              )
            )}
          </TableBody>
        </Table>
      )}
      {rejected === null ? null : (
        <p role='alert' className='px-3.5 pb-3 text-label text-danger'>
          {rejected}
        </p>
      )}
      {read.kind === 'failed' ? (
        <p role='alert' className='flex items-center gap-2 px-3.5 pb-3 text-label text-ink-3'>
          {readFailure.title}
          <Button variant='outline' size='sm' onClick={read.retry}>
            {RETRY_LABEL}
          </Button>
        </p>
      ) : null}
      {!all && merged.length > FIRST_ROWS ? (
        <div className='px-3.5 pb-3'>
          <Button variant='outline' size='sm' onClick={() => setAll(true)}>
            더 보기
          </Button>
        </div>
      ) : null}
    </section>
  );
}
