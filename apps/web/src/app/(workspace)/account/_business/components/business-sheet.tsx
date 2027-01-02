/** @module 책임: 등록한 사업장 표 — 이름(업체 상세 링크)·번호, 지난 1년 성적, 크롬 확장, 삭제 — 와 표 머리의 안내 한 줄을 그리고 삭제 확인 창을 잇는다. */
'use client';

import type { MouseEvent, Ref } from 'react';

import { BusinessDeleteConfirm } from '@/entities/business/components/business-delete-confirm';
import { groupDigits } from '@/shared/lib/number-format';
import { dropHeldEnter } from '@/shared/lib/use-click-guard';
import { Button } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';
import { TileSheet } from '@/shared/ui/expand-board/tile-full';
import {
  TableBody,
  TableCell,
  TableCellSub,
  TableHead,
  TableHeader,
  TableRow
} from '@/shared/ui/table';

import { SheetTable } from '@/shared/ui/expand-board/sheet-table';
import { useAccountScope } from '@/app/(workspace)/account/_hooks/use-account-scope';
import type { BusinessBoard } from '../hooks/use-business-rows';
import { useRevoke } from '../hooks/use-revoke';
import type { BusinessRow } from '../utils/business-rows';
import { doneText, type AnnounceChange, type BusinessChange } from '../utils/business-change';
import { FirmLink } from './firm-link';

/** 좁은 판에서는 확장 연결을 이름 아래 줄로 옮긴다. */
const WIDE = 'hidden @[40rem]/tile:table-cell';

export function BusinessSheet({
  board,
  change,
  announce
}: {
  readonly board: BusinessBoard;
  readonly change: BusinessChange | null;
  readonly announce: AnnounceChange;
}) {
  const { rows, retryFigures } = board;
  const { canWrite, firmPages } = useAccountScope();
  const revoke = useRevoke(announce);
  const removedText = change?.kind === 'removed' ? doneText(change) : null;
  const isEmpty = rows.length === 0;
  return (
    <TileSheet
      title={isEmpty ? '등록한 사업장' : `등록한 사업장 ${rows.length}곳`}
      description={
        isEmpty && removedText === null ? undefined : (
          <SheetNote
            removedText={removedText}
            removedRef={revoke.doneRef}
            retryFigures={retryFigures}
            hasRecordLink={firmPages && rows.some((row) => row.supplierPartyId !== null)}
          />
        )
      }
    >
      {isEmpty ? (
        <EmptyState title='아직 등록한 사업장이 없어요' />
      ) : (
        <SheetTable aria-label='등록한 사업장'>
          <TableHeader>
            <TableRow>
              <TableHead scope='col'>사업장</TableHead>
              <TableHead scope='col'>넣은 공고</TableHead>
              <TableHead scope='col'>낙찰</TableHead>
              <TableHead scope='col' className={WIDE}>
                크롬 확장
              </TableHead>
              {canWrite ? (
                <TableHead scope='col'>
                  <span className='sr-only'>삭제</span>
                </TableHead>
              ) : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <BusinessTableRow
                key={row.businessId}
                row={row}
                onDelete={canWrite ? (event) => revoke.ask(row, event) : null}
              />
            ))}
          </TableBody>
        </SheetTable>
      )}
      <BusinessDeleteConfirm
        open={revoke.isAsking}
        name={revoke.target?.name ?? ''}
        number={revoke.target?.number ?? ''}
        pending={revoke.isPending}
        failed={revoke.isFailed}
        onDelete={revoke.confirm}
        onClose={revoke.cancel}
      />
    </TileSheet>
  );
}

/** 표 머리의 한 줄이다. 삭제한 결과도 이 자리에서 말해 표가 밀리지 않는다. */
function SheetNote({
  removedText,
  removedRef,
  retryFigures,
  hasRecordLink
}: {
  readonly removedText: string | null;
  /** 삭제한 줄과 함께 초점이 사라지므로 이 글이 초점을 받아 읽힌다. */
  readonly removedRef: Ref<HTMLParagraphElement>;
  readonly retryFigures: (() => void) | null;
  /** 업체 상세로 가는 이름이 하나라도 있다. */
  readonly hasRecordLink: boolean;
}) {
  if (removedText !== null)
    return (
      <p ref={removedRef} role='status' tabIndex={-1} className='outline-none'>
        {removedText}
      </p>
    );
  if (retryFigures !== null)
    return (
      <p role='alert'>
        성적을 불러오지 못했어요.{' '}
        <Button variant='link' className='h-auto p-0 text-label' onClick={retryFigures}>
          다시 시도
        </Button>
      </p>
    );
  return (
    <p>
      {hasRecordLink
        ? '지난 1년 성적이에요. 이름을 누르면 자세한 기록이 나와요'
        : '지난 1년 성적이에요'}
    </p>
  );
}

function BusinessTableRow({
  row,
  onDelete
}: {
  readonly row: BusinessRow;
  /** 관리자가 아니면 null이고 삭제 칸이 없다. */
  readonly onDelete: ((event: MouseEvent) => void) | null;
}) {
  return (
    <TableRow>
      {/* 휴대폰에서 번호와 연결 글이 줄을 바꿔야 `삭제`가 화면 안에 남는다. */}
      <TableHead scope='row' className='py-2 whitespace-normal'>
        <FirmLink supplierPartyId={row.supplierPartyId} name={row.name} />
        <TableCellSub>
          <span className='whitespace-nowrap'>{row.number}</span>
          {row.status === null ? null : (
            <>
              {' · '}
              <span className='whitespace-nowrap'>{row.status}</span>
            </>
          )}
          <span className='block whitespace-nowrap @[40rem]/tile:hidden'>
            확장 {row.connection}
          </span>
        </TableCellSub>
      </TableHead>
      <TableCell>{row.figures === null ? '–' : groupDigits(row.figures.entered)}</TableCell>
      <TableCell className='text-section font-extrabold'>
        {row.figures === null ? '–' : groupDigits(row.figures.won)}
      </TableCell>
      <TableCell className={`${WIDE} ${row.isConnected ? '' : 'text-brand-strong'}`}>
        {row.connection}
      </TableCell>
      {onDelete === null ? null : (
        <TableCell className='w-px'>
          <Button
            type='button'
            variant='neutral'
            size='sm'
            aria-label={`${row.name} 삭제`}
            aria-haspopup='dialog'
            onClick={onDelete}
            onKeyDown={dropHeldEnter}
          >
            삭제
          </Button>
        </TableCell>
      )}
    </TableRow>
  );
}
