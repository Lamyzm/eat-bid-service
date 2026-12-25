/** @module 책임: 등록한 사업장 표 — 이름(업체 상세 링크)·번호, 지난 1년 성적, 크롬 확장, 빼기 — 와 표 머리의 안내 한 줄을 그린다. */
'use client';

import type { KeyboardEvent } from 'react';

import { groupDigits } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';
import { TileSheet } from '@/shared/ui/expand-board/tile-full';
import { LoadingButton } from '@/shared/ui/loading-button';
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
import { takeLostFocus } from '../utils/lost-focus';
import { FirmLink } from './firm-link';

/** 좁은 판에서는 확장 연결을 이름 아래 줄로 옮긴다. */
const WIDE = 'hidden @[40rem]/tile:table-cell';

interface RevokeButton {
  readonly asking: boolean;
  readonly pending: boolean;
  readonly onPress: (at: number) => void;
  readonly onCancel: () => void;
}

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
  const note = (
    <SheetNote
      asking={revoke.askingId !== null}
      failed={change?.kind === 'remove-failed'}
      removedText={removedText}
      retryFigures={retryFigures}
      hasRecordLink={firmPages && rows.some((row) => row.supplierPartyId !== null)}
    />
  );
  if (rows.length === 0)
    return (
      <TileSheet title='등록한 사업장' description={removedText === null ? undefined : note}>
        <EmptyState title='아직 등록한 사업장이 없어요' />
      </TileSheet>
    );
  return (
    <TileSheet title={`등록한 사업장 ${rows.length}곳`} description={note}>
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
                <span className='sr-only'>빼기</span>
              </TableHead>
            ) : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <BusinessTableRow
              key={row.businessId}
              row={row}
              revoke={
                canWrite
                  ? {
                      asking: revoke.askingId === row.businessId,
                      pending: revoke.pendingId === row.businessId,
                      onPress: (at) => revoke.press(row, at),
                      onCancel: revoke.cancel
                    }
                  : null
              }
            />
          ))}
        </TableBody>
      </SheetTable>
    </TileSheet>
  );
}

/** 표 머리의 한 줄이다. 빼기 확인과 실패도 이 자리에서 말해 표가 밀리지 않는다. */
function SheetNote({
  asking,
  failed,
  removedText,
  retryFigures,
  hasRecordLink
}: {
  readonly asking: boolean;
  readonly failed: boolean;
  readonly removedText: string | null;
  readonly retryFigures: (() => void) | null;
  /** 업체 상세로 가는 이름이 하나라도 있다. */
  readonly hasRecordLink: boolean;
}) {
  // 이름은 누른 줄이 색으로, 단추가 이름표로 말한다. 여기 적으면 긴 이름에서 두 줄이 되어 표가 내려간다.
  if (asking) return <p role='status'>빼면 이 사업장의 값과 성적이 나오지 않아요</p>;
  if (failed)
    return (
      <p role='alert' className='text-danger'>
        빼지 못했어요. 다시 시도해 주세요.
      </p>
    );
  // 뺀 줄과 함께 초점이 사라지므로 이 글이 초점을 받아 읽힌다.
  if (removedText !== null)
    return (
      <p ref={takeLostFocus} role='status' tabIndex={-1} className='outline-none'>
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

/** 확인을 묻는 동안 Esc는 칸을 닫지 않고 확인만 거둔다. 누르고 있는 Enter는 누름을 되풀이하므로 처음 하나만 받는다. */
function onRevokeKey(event: KeyboardEvent, { asking, onCancel }: RevokeButton) {
  if (event.key === 'Enter' && event.repeat) event.preventDefault();
  if (event.key !== 'Escape' || !asking) return;
  event.preventDefault();
  onCancel();
}

function BusinessTableRow({
  row,
  revoke
}: {
  readonly row: BusinessRow;
  /** 관리자가 아니면 null이고 빼기 칸이 없다. */
  readonly revoke: RevokeButton | null;
}) {
  const asking = revoke?.asking === true;
  return (
    <TableRow>
      {/* 휴대폰에서 번호와 연결 글이 줄을 바꿔야 `빼기`가 창 안에 남는다. */}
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
      {revoke === null ? null : (
        <TableCell className='w-px'>
          <LoadingButton
            type='button'
            variant={asking ? 'destructive' : 'neutral'}
            size='sm'
            className='w-20 px-0 @[40rem]/tile:w-24'
            loading={revoke.pending}
            loadingLabel='빼는 중…'
            aria-label={`${row.name} ${asking ? '정말 빼기' : '빼기'}`}
            onClick={(event) => revoke.onPress(event.timeStamp)}
            onKeyDown={(event) => onRevokeKey(event, revoke)}
            onBlur={revoke.onCancel}
          >
            {asking ? '정말 빼기' : '빼기'}
          </LoadingButton>
        </TableCell>
      )}
    </TableRow>
  );
}
