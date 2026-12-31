/** @module 책임: 결과가 달라진 공고를 표로 그린다 — 개찰일, 학교, 고른 방식의 값, 낙찰값, 내 값. 줄을 고르면 옆 카드가 그 공고의 값을 모두 보인다. */
'use client';

import type { ResultAuctionRowWire, ValueMethod } from '@eatbid/contracts/api/v1/me';

import { cn } from '@/shared/lib/cn';
import { formatBidValuePercent, formatCount, formatValuePercent } from '@/shared/lib/number-format';
import { TableBody, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import {
  BoardTable,
  PairCell,
  PickRow,
  RowNotice
} from '@/app/(workspace)/results/_components/board-table';
import { useBoardScope } from '@/app/(workspace)/results/_hooks/use-board-scope';
import { useMethod } from '@/app/(workspace)/results/_hooks/use-method';
import { useOtherYears } from '@/app/(workspace)/results/_hooks/use-other-years';
import { useRowKeys } from '@/app/(workspace)/results/_hooks/use-row-keys';
import { firmNameOf } from '@/app/(workspace)/results/_utils/firm-name';
import { openingDay, shortDay } from '@/app/(workspace)/results/_utils/kst-text';
import { RESULT_NAME } from '@/app/(workspace)/results/_utils/results';
import { aboveFloorText } from '@/app/(workspace)/results/_utils/value-note';

export function ComparedTable({
  rows,
  pickedId,
  onPick
}: {
  readonly rows: readonly ResultAuctionRowWire[];
  readonly pickedId: string | null;
  readonly onPick: (auctionId: string) => void;
}) {
  const { thisMonth } = useBoardScope();
  const { method } = useMethod();
  const otherYears = useOtherYears(rows);
  const onKeyDown = useRowKeys(onPick);
  return (
    <BoardTable>
      <TableHeader>
        <TableRow>
          <TableHead
            scope='col'
            className={cn('@max-md/table:hidden', otherYears ? 'w-20' : 'w-14')}
          >
            개찰일
          </TableHead>
          <TableHead scope='col' className='text-left'>
            학교
          </TableHead>
          <TableHead scope='col' className='w-22 @3xl/table:w-30'>
            eatbid
          </TableHead>
          <TableHead scope='col' className='w-22 @max-md/table:w-18 @3xl/table:w-30'>
            낙찰
          </TableHead>
          <TableHead scope='col' className='w-18 @3xl/table:w-30'>
            내 값
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody onKeyDown={onKeyDown}>
        {rows.map((row) => {
          const { auctionId, organization, bidderCount, floor, winning, winner, mine } = row;
          const replayed = row.methods[method];
          const own = mine[0];
          const day = shortDay(openingDay(row.openedAt), thisMonth);
          const bidders = bidderCount === null ? '명단 없음' : formatCount(bidderCount, '곳');
          return (
            <PickRow key={auctionId} picked={auctionId === pickedId}>
              <TableHead
                scope='row'
                className='text-label text-ink-1 tabular-nums @max-md/table:hidden'
              >
                {day}
              </TableHead>
              <PairCell
                className='text-left'
                value={
                  <RowNotice
                    auctionId={auctionId}
                    name={organization.label ?? '이름 없는 기관'}
                    picked={auctionId === pickedId}
                    onPick={onPick}
                  />
                }
                sub={
                  <>
                    <span className='mr-1.5 hidden @max-md/table:inline'>{day}</span>
                    {bidders}
                  </>
                }
              />
              <PairCell
                className='text-eatbid'
                value={replayed === null ? '–' : formatBidValuePercent(replayed.value.rate.value)}
                sub={replayNote(replayed, floor?.rate.value ?? null)}
              />
              <PairCell
                className='text-caution'
                value={winning === null ? '–' : formatValuePercent(winning.rate.value)}
                sub={winner === null ? undefined : firmNameOf(winner.name)}
              />
              <PairCell
                className='text-brand-strong'
                value={
                  own === undefined || own.value === null
                    ? '–'
                    : formatValuePercent(own.value.rate.value)
                }
                sub={own === undefined ? undefined : RESULT_NAME[own.result]}
              />
            </PickRow>
          );
        })}
      </TableBody>
    </BoardTable>
  );
}

/** 고른 방식의 값 아래 글이다. 하한미달은 서버의 판정을 따르고, 하한을 모르면 비운다. */
function replayNote(
  replayed: ResultAuctionRowWire['methods'][ValueMethod],
  floor: string | null
): string | null {
  if (replayed === null) return null;
  if (replayed.belowFloor === true) return RESULT_NAME['below-floor'];
  return aboveFloorText(replayed.value.rate.value, floor);
}
