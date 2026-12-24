/**
 * @module 책임: 기준 사업장의 지역에 열린 공고를 마감이 가까운 순으로 표에 세운다. 처음에는 이 공고와 품목이 같은 것만 보인다. 이용권이 없으면 값 열을 빼고 안내를 한 번만 한다.
 */
'use client';

import { useState } from 'react';
import Link from 'next/link';

import { buildAuctionRoute } from '@/routing/auction';
import { buildWorkRoute } from '@/routing/work';
import { formatCount } from '@/shared/lib/number-format';
import { Icons } from '@/shared/ui/icons';
import { Skeleton } from '@/shared/ui/skeleton';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import { BoardSegments } from '@/app/(workspace)/auctions/[auctionId]/_components/board-segments';
import { ReadFace } from '@/app/(workspace)/auctions/[auctionId]/_components/read-face';
import { SheetTable } from '@/app/(workspace)/auctions/[auctionId]/_components/sheet-table';
import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';
import { itemText } from '@/app/(workspace)/auctions/[auctionId]/_utils/notice';
import { wonText } from '@/app/(workspace)/auctions/[auctionId]/_utils/won';
import { useNear } from '../hooks/use-near';
import { nearOfItems, type NearBoard, type NearNotice } from '../utils/near';

const MOST_ROWS = 60;

export function NearList({ businessId }: { readonly businessId: string }) {
  const near = useNear(businessId);
  return (
    <div className='flex h-105 max-h-[calc(var(--available-height)-6rem)] flex-col'>
      <ReadFace state={near} skeleton={<NearSkeleton />}>
        {(board) => <NearTable board={board} />}
      </ReadFace>
    </div>
  );
}

function NearTable({ board }: { readonly board: NearBoard }) {
  const { items } = useAuctionScope().notice;
  const [scope, setScope] = useState<'same' | 'all'>(items.length === 0 ? 'all' : 'same');
  const same = nearOfItems(board.rows, items);
  const rows = scope === 'same' ? same : board.rows;
  if (board.areas.length === 0)
    return <p className='px-2 py-6 text-label text-ink-2'>이 사업장의 소재지를 몰라요</p>;
  return (
    <div className='flex min-h-0 flex-1 flex-col'>
      <div className='flex flex-wrap items-center justify-between gap-2 px-2 pb-2 text-label text-ink-2'>
        <p>{board.areas.join(', ')} 제한 공고, 마감이 가까운 순</p>
        {items.length === 0 ? null : (
          <BoardSegments
            label='품목'
            tone='sheet'
            value={scope}
            options={[
              { value: 'same', text: `${itemText(items)} ${formatCount(same.length)}` },
              { value: 'all', text: `전체 ${formatCount(board.rows.length)}` }
            ]}
            onPick={setScope}
          />
        )}
      </div>
      <div className='min-h-0 flex-1 overflow-y-auto overscroll-contain'>
        {rows.length === 0 ? (
          <p className='px-2 py-6 text-label text-ink-2'>지금 열린 공고가 없어요</p>
        ) : (
          <NearRows rows={rows.slice(0, MOST_ROWS)} valued={board.valued} />
        )}
      </div>
      {board.valued || rows.length === 0 ? null : (
        <p className='mt-2 flex items-center justify-between gap-3 rounded-control bg-press px-3 py-2 text-table text-ink-2'>
          이용권이 있으면 개찰 전 공고에 eatbid 값이 나와요.
          <Link href='/account' className='shrink-0 font-bold text-brand-strong hover:underline'>
            내 계정
          </Link>
        </p>
      )}
      <Link
        href={buildWorkRoute({ areaIds: board.areaIds })}
        className='mt-1 flex h-10 shrink-0 items-center gap-1 self-start rounded-row px-2 text-label font-bold text-ink-1 hover:bg-press'
      >
        넣을 공고에서 모두 보기
        <Icons.chevronRight aria-hidden className='size-4 text-ink-3' />
      </Link>
    </div>
  );
}

function NearRows({
  rows,
  valued
}: {
  readonly rows: readonly NearNotice[];
  readonly valued: boolean;
}) {
  return (
    <SheetTable label='내 지역의 열린 공고'>
      <TableHeader>
        <TableRow>
          <TableHead>마감</TableHead>
          <TableHead className='text-left'>학교</TableHead>
          <TableHead className='text-right max-sm:hidden'>기초금액</TableHead>
          {valued ? <TableHead className='text-right'>eatbid 추천</TableHead> : null}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.auctionId} className='relative hover:bg-press'>
            <TableCell className='text-ink-2 tabular-nums'>
              {row.day} <b className='text-ink-1'>{row.clock}</b>
            </TableCell>
            <TableCell className='max-w-44 py-2 text-left'>
              {/* 줄 어디를 눌러도 열린다. 링크는 줄마다 하나다. */}
              <Link
                href={buildAuctionRoute({ auctionId: row.auctionId })}
                className='block truncate font-bold text-ink-1 after:absolute after:inset-0'
              >
                {row.school}
              </Link>
              <span className='block truncate text-table text-ink-3'>{row.item}</span>
            </TableCell>
            <TableCell className='text-right tabular-nums max-sm:hidden'>
              {row.baseAmount === null ? '–' : wonText(row.baseAmount)}
            </TableCell>
            {valued ? (
              <TableCell className='text-right tabular-nums'>
                <NearValue value={row.value} />
              </TableCell>
            ) : null}
          </TableRow>
        ))}
      </TableBody>
    </SheetTable>
  );
}

function NearValue({ value }: { readonly value: NearNotice['value'] }) {
  if (value?.kind === 'value')
    return (
      <>
        <b className='text-brand-strong'>
          {value.number}
          {value.unit}
        </b>
        {value.national === null ? null : (
          <span className='block text-table text-ink-3'>{value.national.label}</span>
        )}
      </>
    );
  if (value?.kind === 'not-computed') return <span className='text-ink-3'>{value.text}</span>;
  return (
    <>
      <span aria-hidden>–</span>
      {value !== null && 'reason' in value ? <span className='sr-only'>{value.reason}</span> : null}
    </>
  );
}

function NearSkeleton() {
  return (
    <div role='status' aria-label='불러오는 중' className='grid gap-2 px-2 pt-1'>
      {[0, 1, 2, 3, 4, 5].map((row) => (
        <Skeleton key={row} className='h-10 w-full' />
      ))}
    </div>
  );
}
