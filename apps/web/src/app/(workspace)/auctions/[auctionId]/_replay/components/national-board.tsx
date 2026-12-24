/** @module 책임: 이 학교에 넣은 기록이 없는 사업장의 펼친 칸이다. 왼쪽은 하한에서 전국 값과 실제 낙찰까지의 차이, 오른쪽은 공고마다의 두 값이다. */
import { customerStateCopy } from '@eatbid/state-words';

import { NoBusinessNotice } from '@/entities/business/components/business-notices';
import { cn } from '@/shared/lib/cn';
import { withJosa } from '@/shared/lib/josa';
import { formatPercentPointDelta } from '@/shared/lib/number-format';
import { TileNumber } from '@/shared/ui/expand-board/tile-face';
import { TileFull, TileSheet, TileSide } from '@/shared/ui/expand-board/tile-full';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import { SheetTable } from '@/app/(workspace)/auctions/[auctionId]/_components/sheet-table';
import {
  modelNameOf,
  NATIONAL_NAME
} from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';
import { rateDigits } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { NationalRow } from '../utils/national-rows';
import { NationalPlot } from './national-plot';
import { NoticeCells, NoticeHeads, Small } from './notice-cells';

/** 그림에 세우는 공고 수의 끝이다. 표는 모두 싣는다. */
const DRAWN = 24;

export function NationalBoard({
  item,
  name,
  modelIds,
  rows
}: {
  /** 품목을 모르면 null이다. */
  readonly item: string | null;
  /** 등록한 사업장이 없으면 null이다. */
  readonly name: string | null;
  readonly modelIds: readonly string[];
  readonly rows: readonly NationalRow[];
}) {
  const target = item === null ? '이 학교에' : `이 학교 ${item}에`;
  return (
    <TileFull>
      <TileSide>
        <TileNumber size='lead'>기록 없음</TileNumber>
        <p className='text-label text-tile-sub'>
          {name === null
            ? customerStateCopy('block.no-business').title
            : `${withJosa(name, '이/가')} ${target} 넣은 공고가 없어요`}
        </p>
        <p className='text-label text-tile-sub'>
          {modelIds.length === 0
            ? 'eatbid 값은'
            : `eatbid ${withJosa(modelIds.map(modelNameOf).join(', '), '은/는')}`}{' '}
          사업장이 넣은 공고에서 계산해요. 넣지 않은 공고에는 참여 업체 수로만 정한 전국 값이
          나오고, 낙찰 건수에는 들어가지 않아요.
        </p>
        {rows.length === 0 ? null : <NationalPlot rows={rows.slice(-DRAWN)} />}
      </TileSide>
      <TileSheet title='공고마다 전국 값과 실제 낙찰'>
        {name === null ? (
          <div className='grid h-full place-content-center'>
            <NoBusinessNotice />
          </div>
        ) : rows.length === 0 ? (
          <p className='grid h-full place-content-center text-control text-ink-3'>
            이 학교의 지난 낙찰이 아직 없어요
          </p>
        ) : (
          <NationalTable rows={rows.toReversed()} />
        )}
      </TileSheet>
    </TileFull>
  );
}

function NationalTable({ rows }: { readonly rows: readonly NationalRow[] }) {
  return (
    <SheetTable label='공고마다 전국 값과 실제 낙찰'>
      <TableHeader>
        <TableRow>
          <NoticeHeads />
          <TableHead scope='col'>{NATIONAL_NAME}</TableHead>
          <TableHead scope='col'>낙찰과의 차이</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map(({ auctionId, national, low, gap, date, bidderCount, floor, win }) => (
          <TableRow key={auctionId}>
            <NoticeCells date={date} bidderCount={bidderCount} floor={floor} win={win} />
            <TableCell className={cn('font-bold', low ? 'text-ink-2' : 'text-plot-national-ink')}>
              {rateDigits(national)}
              {low ? <Small>하한미달</Small> : null}
            </TableCell>
            <TableCell>{formatPercentPointDelta(gap.text)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </SheetTable>
  );
}
