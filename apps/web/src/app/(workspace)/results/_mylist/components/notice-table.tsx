/** @module 책임: 넣은 공고를 개찰일로 묶어 표로 그린다 — 시각, 학교, 하한, 고른 방식의 값, 낙찰값, 내 값, 결과. 좁은 판에서는 하한 열을 접어 학교 이름의 자리를
 * 넓히고, 더 좁으면 결과 열도 접어 내 값 아래에 적고, 그보다 좁으면 낙찰값을 접고 시각을 학교 아래로 옮긴다. 접은 값은 고른 공고의 카드에 있다.
 * 줄은 목록 끝이 가까워질 때 나눠 붙이고, 다 붙인 뒤에 다음 쪽을 읽는다. */
'use client';

import type { ResultAuctionRowWire, ValueMethod } from '@eatbid/contracts/api/v1/me';
import { Fragment, type RefCallback } from 'react';

import { formatBidValuePercent, formatCount, formatValuePercent } from '@/shared/lib/number-format';
import { TableBody, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import {
  BoardTable,
  DayRow,
  PairCell,
  PickRow,
  RowNotice
} from '@/app/(workspace)/results/_components/board-table';
import { MoreRows } from '@/app/(workspace)/results/_components/more-rows';
import { ResultTag } from '@/app/(workspace)/results/_components/result-tag';
import { SubjectLine } from '@/app/(workspace)/results/_components/subject-line';
import { useBoardScope } from '@/app/(workspace)/results/_hooks/use-board-scope';
import { useGrowingRows } from '@/app/(workspace)/results/_hooks/use-growing-rows';
import type { ListedAuctions } from '@/app/(workspace)/results/_hooks/use-result-auctions';
import { useRowKeys } from '@/app/(workspace)/results/_hooks/use-row-keys';
import { firmNameOf } from '@/app/(workspace)/results/_utils/firm-name';
import { dayInYear, openingDay, timeText } from '@/app/(workspace)/results/_utils/kst-text';
import { METHOD_NAME } from '@/app/(workspace)/results/_utils/methods';
import { noticeSubject } from '@/app/(workspace)/results/_utils/notice-subject';
import { floorRateText } from '@/app/(workspace)/results/_utils/rate-text';
import { RESULT_NAME } from '@/app/(workspace)/results/_utils/results';
import { MineValues } from './mine-values';

const RESULT_COLUMN = '@max-xl/table:hidden';
/** 학교 열은 남는 폭만 쓴다. 하한까지 두면 창 폭 1280에서 이름이 두 글자만 보여 결과보다 먼저 접는다. */
const FLOOR_COLUMN = '@max-2xl/table:hidden';
/** 가장 좁은 표에도 남는 열 수다. 날짜 줄이 이보다 많은 열을 걸치면 숨긴 열이 빈자리로 되살아난다. */
const COLUMNS = 3;

export function NoticeTable({
  listed: { rows, days, more },
  method,
  pickedId,
  firstId,
  bodyRef,
  onPick
}: {
  readonly listed: Pick<ListedAuctions, 'rows' | 'days' | 'more'>;
  readonly method: ValueMethod;
  readonly pickedId: string | null;
  /** 접은 칸에서 눌러 온 공고다. 처음부터 그 줄까지 붙인다. */
  readonly firstId: string | null;
  readonly bodyRef: RefCallback<HTMLElement>;
  readonly onPick: (auctionId: string) => void;
}) {
  const { thisMonth } = useBoardScope();
  const onKeyDown = useRowKeys(onPick);
  const firstAt = rows.findIndex(({ auctionId }) => auctionId === firstId);
  const { drawn, end } = useGrowingRows(rows, more, firstAt + 1);
  return (
    <>
      <BoardTable>
        <TableHeader>
          <TableRow>
            <TableHead scope='col' className='w-14 @max-sm/table:hidden'>
              시각
            </TableHead>
            <TableHead scope='col' className='text-left'>
              학교
            </TableHead>
            <TableHead scope='col' className={`w-21 ${FLOOR_COLUMN}`}>
              하한
            </TableHead>
            <TableHead scope='col' className='w-20'>
              {METHOD_NAME[method]}
            </TableHead>
            <TableHead scope='col' className='w-24 @max-md/table:hidden'>
              실제 낙찰
            </TableHead>
            <TableHead scope='col' className='w-37 @3xl/table:w-48 @max-xl/table:w-24'>
              내 값
            </TableHead>
            <TableHead scope='col' className={`w-27 ${RESULT_COLUMN}`}>
              결과
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody ref={bodyRef} onKeyDown={onKeyDown}>
          {drawn.map((row, index) => {
            const day = openingDay(row.openedAt);
            const before = drawn[index - 1];
            const first = before === undefined || openingDay(before.openedAt) !== day;
            const counted = days.get(day);
            return (
              <Fragment key={row.auctionId}>
                {first ? (
                  <DayRow columns={COLUMNS}>
                    {dayInYear(day, thisMonth)}
                    {counted === undefined ? null : (
                      <span className='ml-2.5 font-medium text-ink-3'>
                        {formatCount(counted.auctions)}
                        {counted.won === 0 ? '' : `, 낙찰 ${formatCount(counted.won)}`}
                      </span>
                    )}
                  </DayRow>
                ) : null}
                <NoticeRow
                  row={row}
                  method={method}
                  picked={row.auctionId === pickedId}
                  onPick={onPick}
                />
              </Fragment>
            );
          })}
        </TableBody>
      </BoardTable>
      <MoreRows {...end} />
    </>
  );
}

function NoticeRow({
  row,
  method,
  picked,
  onPick
}: {
  readonly row: ResultAuctionRowWire;
  readonly method: ValueMethod;
  readonly picked: boolean;
  readonly onPick: (auctionId: string) => void;
}) {
  const { auctionId, organization, bidderCount, floor, floorRate, winning, winner } = row;
  const replayed = row.methods[method];
  const subject = noticeSubject(row).text;
  return (
    <PickRow picked={picked}>
      <TableHead scope='row' className='text-label tabular-nums @max-sm/table:hidden'>
        {timeText(row.openedAt)}
      </TableHead>
      <PairCell
        className='text-left'
        value={
          <RowNotice
            auctionId={auctionId}
            name={organization.label ?? '이름 없는 기관'}
            picked={picked}
            onPick={onPick}
          />
        }
        sub={
          <SubjectLine text={subject} bidderCount={bidderCount}>
            <span className='mr-1.5 hidden tabular-nums @max-sm/table:inline'>
              {timeText(row.openedAt)}
            </span>
          </SubjectLine>
        }
      />
      <PairCell
        className={FLOOR_COLUMN}
        value={floor === null ? '–' : formatValuePercent(floor.rate.value)}
        sub={floorRate === null ? undefined : floorRateText(floorRate.value)}
      />
      <PairCell
        className='text-eatbid'
        value={replayed === null ? '–' : formatBidValuePercent(replayed.value.rate.value)}
        sub={replayed === null ? undefined : replayText(replayed)}
      />
      <PairCell
        className='text-caution @max-md/table:hidden'
        value={winning === null ? '–' : formatValuePercent(winning.rate.value)}
        sub={winner === null ? undefined : firmNameOf(winner.name)}
      />
      <PairCell
        value={<MineValues mine={row.mine} />}
        sub={<span className='@xl/table:hidden'>{RESULT_NAME[row.result]}</span>}
      />
      <PairCell className={RESULT_COLUMN} value={<ResultTag result={row.result} />} />
    </PickRow>
  );
}

function replayText({
  won,
  belowFloor
}: NonNullable<ResultAuctionRowWire['methods'][ValueMethod]>): string | undefined {
  if (won) return RESULT_NAME.won;
  if (belowFloor === null) return undefined;
  return RESULT_NAME[belowFloor ? 'below-floor' : 'above-floor'];
}
