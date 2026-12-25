/** @module 책임: 등록한 사업장 표 — 이름(업체 상세 링크)·번호, 지난 1년 성적, 크롬 확장, 빼기 — 와 표 머리의 안내 한 줄을 그린다. */
'use client';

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
import { FirmLink } from './firm-link';

/** 좁은 판에서는 확장 연결을 이름 아래 줄로 옮긴다. */
const WIDE = 'hidden @[40rem]/tile:table-cell';

type Revoke = ReturnType<typeof useRevoke>;

export function BusinessSheet({ board }: { readonly board: BusinessBoard }) {
  const { rows, retryFigures } = board;
  const { canWrite } = useAccountScope();
  const revoke = useRevoke();
  if (rows.length === 0)
    return (
      <TileSheet title='등록한 사업장'>
        <EmptyState title='아직 등록한 사업장이 없어요' />
      </TileSheet>
    );
  return (
    <TileSheet
      title={`등록한 사업장 ${rows.length}곳`}
      description={
        <SheetNote
          asking={revoke.askingId !== null}
          failed={revoke.failed}
          retryFigures={retryFigures}
        />
      }
    >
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
            <BusinessTableRow key={row.businessId} row={row} revoke={canWrite ? revoke : null} />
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
  retryFigures
}: {
  readonly asking: boolean;
  readonly failed: boolean;
  readonly retryFigures: (() => void) | null;
}) {
  // 이름은 누른 줄이 색으로, 단추가 이름표로 말한다. 여기 적으면 긴 이름에서 두 줄이 되어 표가 내려간다.
  if (asking) return <p role='status'>빼면 이 사업장의 값과 성적이 나오지 않아요</p>;
  if (failed)
    return (
      <p role='alert' className='text-danger'>
        빼지 못했어요. 잠시 뒤 다시 시도해 주세요.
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
  return <p>지난 1년 성적이에요. 이름을 누르면 자세한 기록이 나와요</p>;
}

function BusinessTableRow({
  row,
  revoke
}: {
  readonly row: BusinessRow;
  /** 관리자가 아니면 null이고 빼기 칸이 없다. */
  readonly revoke: Revoke | null;
}) {
  const asking = revoke?.askingId === row.businessId;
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
            loading={revoke.pendingId === row.businessId}
            loadingLabel='빼는 중…'
            aria-label={`${row.name} ${asking ? '정말 빼기' : '빼기'}`}
            onClick={() => revoke.press(row.businessId)}
            onBlur={revoke.cancel}
          >
            {asking ? '정말 빼기' : '빼기'}
          </LoadingButton>
        </TableCell>
      )}
    </TableRow>
  );
}
