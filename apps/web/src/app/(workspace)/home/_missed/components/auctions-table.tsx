/**
 * @module 책임: 놓쳤지만 eatbid 추천이면 낙찰인 공고를 표로 그리고, 누르거나 방향키로 옮긴 줄을 위의 값 자리로 올린다. 좁은 판에서는 위의 자가 이미 말하는
 * 하한과 실제 낙찰 열부터 뺀다.
 */
'use client';

import {
  valueMethodMissedPageSize,
  type ValueMethodMissedAuctionWire
} from '@eatbid/contracts/api/v1/me';
import { useDeferredValue, useRef, type KeyboardEvent } from 'react';

import { cn } from '@/shared/lib/cn';
import { instantMilliseconds, kstDateTextOf } from '@/shared/lib/instant-clock';
import {
  formatBidValuePercent,
  formatCount,
  formatEokWon,
  formatValuePercent
} from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { LoadingButton } from '@/shared/ui/loading-button';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import { SheetTable } from '@/app/(workspace)/home/_components/sheet-table';
import { SubjectText } from '@/app/(workspace)/home/_components/subject-text';
import { noticeSubject } from '@/app/(workspace)/home/_utils/notice-subject';
import { organizationNameOf } from '@/app/(workspace)/home/_utils/notices';
import type { MissedAuctions } from '../hooks/use-missed-auctions';
import { namedBid } from '../utils/value-gauge';

const WIDE_ONLY = '@max-2xl/table:hidden';
/** 폭 360 아래 휴대폰이다. 금액까지 세우면 학교 이름이 네 글자만 남는다. */
const NOT_TINY = '@max-[21.5rem]/table:hidden';
const CELL = 'h-12.5 text-label @sm/table:text-control';
/** 칸을 펼치는 순간에 그릴 줄 수다. 2560×1305 창에서 처음 보이는 줄보다 하나 많다. 나머지는 바로 이어 그려, 누른 뒤 50줄을 기다리지 않는다. */
const FIRST_ROWS = 20;

function openedDay(openedAt: string): string {
  const day = kstDateTextOf(instantMilliseconds(openedAt));
  return `${Number(day.slice(5, 7))}.${Number(day.slice(8))}`;
}

function AuctionRow({
  auction,
  picked,
  onPick
}: {
  readonly auction: ValueMethodMissedAuctionWire;
  readonly picked: boolean;
  readonly onPick: () => void;
}) {
  const own = namedBid(auction);
  return (
    <TableRow
      data-picked={picked}
      className='relative data-[picked=true]:[&>*]:bg-(--eb-tile-teal-picked)'
      data-tile-tone='teal'
    >
      <TableHead scope='row' className={cn(CELL, 'text-left')}>
        <span className='flex items-baseline gap-2 @max-sm/table:flex-col @max-sm/table:gap-0'>
          <Button
            variant='ghost'
            interaction='quiet'
            aria-pressed={picked}
            className='static block h-auto max-w-full min-w-0 shrink truncate rounded-focus p-0 text-left text-control font-bold text-ink-1 after:absolute after:inset-0 hover:bg-transparent focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-brand'
            onClick={onPick}
          >
            {organizationNameOf(auction.organization.label)}
          </Button>
          <span className='contents text-label font-medium text-ink-3 @max-sm/table:flex @max-sm/table:max-w-full @max-sm/table:gap-2 @max-sm/table:text-table'>
            <span className='shrink-0'>{openedDay(auction.openedAt)}</span>
            <SubjectText
              className='flex-1'
              subject={noticeSubject({
                organization: auction.organization.label,
                itemLabel: auction.itemLabel,
                title: auction.title
              })}
            />
          </span>
        </span>
      </TableHead>
      <ValueCell className={WIDE_ONLY}>
        {auction.floor === null ? '–' : formatValuePercent(auction.floor.rate.value)}
      </ValueCell>
      <ValueCell className='text-brand-strong'>
        {own === undefined ? '–' : formatValuePercent(own.rate)}
      </ValueCell>
      <ValueCell className='text-eatbid'>
        {formatBidValuePercent(auction.methodValue.rate.value)}
      </ValueCell>
      <ValueCell className={cn(WIDE_ONLY, 'text-caution')}>
        {auction.winning === null ? '–' : formatValuePercent(auction.winning.rate.value)}
      </ValueCell>
      <ValueCell className={cn(NOT_TINY, 'break-keep whitespace-normal')}>
        {formatEokWon(auction.methodValue.amount.amount)}
      </ValueCell>
    </TableRow>
  );
}

function ValueCell({
  className,
  children
}: {
  readonly className: string;
  readonly children: string;
}) {
  return <TableCell className={cn(CELL, 'font-bold', className)}>{children}</TableCell>;
}

/** 실패 글이 단추 위에 서면서 단추를 밀어낸다. 단추까지 다 보이게 판을 내린다. */
function keepInView(note: HTMLElement | null): void {
  note?.parentElement?.scrollIntoView({ block: 'nearest' });
}

export function AuctionsTable({
  auctions,
  picked,
  onPick,
  rest,
  more
}: {
  readonly auctions: readonly ValueMethodMissedAuctionWire[];
  readonly picked: string;
  readonly onPick: (auctionId: string) => void;
  /** 아직 읽지 않은 공고 수다. */
  readonly rest: number;
  readonly more: MissedAuctions['more'];
}) {
  const rows = useRef<HTMLTableSectionElement>(null);
  const drawn = useDeferredValue(auctions, auctions.slice(0, FIRST_ROWS));

  /** 위아래 화살표로 줄을 옮기면 초점과 고른 공고가 함께 간다. 아직 그리지 않은 줄로는 가지 않는다 — 초점을 둘 줄이 없다. */
  function move(event: KeyboardEvent) {
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (step === 0) return;
    const from = drawn.findIndex((auction) => auction.auctionId === picked);
    const next = drawn[from + step];
    if (from === -1 || next === undefined) return;
    event.preventDefault();
    onPick(next.auctionId);
    rows.current?.querySelectorAll('button')[from + step]?.focus();
  }

  return (
    <>
      {/* 열 폭을 머리에서 정한다. 줄이 이어 그려지거나 `더 보기`로 늘어도 열이 움직이지 않고, 남는 폭은 모두 학교 이름이 갖는다. */}
      <SheetTable className='table-fixed'>
        <TableHeader>
          <TableRow>
            <TableHead scope='col' className='text-left'>
              학교
            </TableHead>
            <TableHead scope='col' className={cn('w-25', WIDE_ONLY)}>
              하한
            </TableHead>
            <TableHead scope='col' className='w-19 @sm/table:w-24'>
              내 값
            </TableHead>
            <TableHead scope='col' className='w-19 @sm/table:w-24'>
              eatbid 값
            </TableHead>
            <TableHead scope='col' className={cn('w-25', WIDE_ONLY)}>
              실제 낙찰
            </TableHead>
            <TableHead scope='col' className={cn('w-23 @sm/table:w-25', NOT_TINY)}>
              eatbid 금액
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody ref={rows} onKeyDown={move}>
          {drawn.map((auction) => (
            <AuctionRow
              key={auction.auctionId}
              auction={auction}
              picked={auction.auctionId === picked}
              onPick={() => onPick(auction.auctionId)}
            />
          ))}
        </TableBody>
      </SheetTable>
      {more === null ? null : (
        <div className='grid justify-items-center gap-2 pt-3'>
          {more.failed ? (
            // 다시 읽는 동안 글을 비운다. 또 실패했을 때 읽기 도구가 다시 말하고, 자리는 그대로라 단추가 움직이지 않는다.
            <p ref={keepInView} role='alert' className='min-h-lh text-label text-ink-2'>
              {more.loading ? null : '공고를 더 불러오지 못했어요'}
            </p>
          ) : null}
          <LoadingButton variant='secondary' loading={more.loading} onClick={more.load}>
            {more.failed
              ? '다시 시도'
              : `${formatCount(Math.min(valueMethodMissedPageSize, rest))} 더 보기`}
          </LoadingButton>
        </div>
      )}
    </>
  );
}
