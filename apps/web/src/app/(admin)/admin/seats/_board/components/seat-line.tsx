/**
 * @module 책임: 지역 하나를 표의 한 줄로 그린다 — 시도와 시도의 공통 공고 수, 지역 이름과 최근 1년 공고 수, 품목마다 한 칸(#1600). 좁은
 * 폭에서는 시도 칸을 접어 그 수를 지역 이름 아래로 옮기고, 고른 품목 한 칸만 남긴다.
 */
import { memo } from 'react';

import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { TableCell, TableHead, TableRow } from '@/shared/ui/table';

import type { SeatCell, SeatRow } from '../utils/present-seats';
import { SeatCellButton } from './seat-cell-button';

interface SeatLineProps {
  readonly row: SeatRow;
  /** 이어지는 같은 시도 줄의 수다. 첫 줄의 시도 칸이 그만큼 아래까지 차지하고, 나머지 줄은 0이라 시도 칸이 없다. */
  readonly sidoSpan: number;
  /** 좁은 폭에서 보이는 품목 하나다. */
  readonly narrowItem: SeatCell['item'];
  readonly pickedId: string | null;
  readonly onOpen: (areaCodeValueId: string, item: SeatCell['item']) => void;
}

const COUNT = 'block text-table leading-4 font-normal text-ink-3 tabular-nums';

/** 표에는 단추가 천 개 넘게 설 수 있다. 창을 열거나 글자를 적을 때 바뀌지 않은 줄은 다시 그리지 않는다. */
export const SeatLine = memo(function SeatLine({
  row,
  sidoSpan,
  narrowItem,
  pickedId,
  onOpen
}: SeatLineProps) {
  return (
    <TableRow className='border-0 hover:bg-transparent has-aria-expanded:bg-transparent'>
      {sidoSpan === 0 ? null : (
        <TableHead
          scope='row'
          rowSpan={sidoSpan}
          className='hidden h-auto border-b border-line p-0 ps-4 align-top whitespace-normal @4xl/seats:table-cell'
        >
          {/* 한 시도가 서른 줄이 넘기도 한다. 내려가는 동안 어느 시도인지 품목 제목 바로 아래에 남는다. */}
          <span
            className={cn(
              'sticky top-27 flex flex-col',
              // 여러 줄이면 시도 이름을 첫 지역 이름과 같은 높이에 둔다.
              sidoSpan === 1 ? 'min-h-15 justify-center' : 'pt-3'
            )}
          >
            <span className='text-label leading-5 font-bold text-ink-1'>{row.sido}</span>
            {/* 줄마다 적으면 같은 수가 서른 번 넘게 되풀이된다. 그 시도의 모든 지역에 열리는 공고라 시도에 한 번만 적는다. */}
            {row.wholeSido === null ? null : (
              <span className={COUNT}>
                {/* 바로 위의 시도와 같아도 이름을 적는다. `공통 공고`만 적으면 무엇에 공통인지 알 수 없고, 광주에는 전남광주의 것이 온다. */}
                {row.wholeSido.sido} 공통 공고 {formatCount(row.wholeSido.auctionCount)}
              </span>
            )}
          </span>
        </TableHead>
      )}
      <TableHead
        scope='row'
        className='h-16 border-b border-line py-0.5 ps-4 whitespace-normal @4xl/seats:h-15 @4xl/seats:ps-2'
      >
        <span className='flex flex-wrap items-baseline gap-x-1.5 leading-5'>
          <span className='text-control font-bold text-ink-1'>
            {/* 넓은 폭에서는 앞의 시도 칸이 말한다. */}
            <span className='@4xl/seats:hidden'>{row.sido} </span>
            {row.name}
          </span>
          {row.pastBidBusinessCount === 0 ? null : (
            <span className='text-table font-medium text-ink-2 tabular-nums'>
              사업장 {formatCount(row.pastBidBusinessCount, '곳')}
            </span>
          )}
        </span>
        {row.auctionCount === null ? null : (
          <span className={COUNT}>공고 {formatCount(row.auctionCount)}</span>
        )}
        {row.wholeSido === null ? null : (
          <span className={cn(COUNT, '@4xl/seats:hidden')}>
            {row.wholeSido.sido} 공통 공고 {formatCount(row.wholeSido.auctionCount)}
          </span>
        )}
      </TableHead>
      {row.cells.map((cell) => (
        <TableCell
          key={cell.item}
          className={cn(
            'border-b border-line px-1 py-1.5 last:pe-3',
            cell.item === narrowItem ? 'pe-3 @4xl/seats:pe-1' : 'hidden @4xl/seats:table-cell'
          )}
        >
          <SeatCellButton row={row} cell={cell} pickedId={pickedId} onOpen={onOpen} />
        </TableCell>
      ))}
    </TableRow>
  );
});
