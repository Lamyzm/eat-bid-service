/**
 * @module 책임: 고른 묶음의 공고를 표로 그리고, 누르거나 방향키로 옮긴 줄을 위의 값 자리로 올린다. 하한과 낙찰값은 위의 자가 말하므로 표에는 내 값과 eatbid
 * 값만 둔다.
 */
'use client';

import { resultAuctionsPageSize } from '@eatbid/contracts/api/v1/me';
import { useDeferredValue, useRef, type KeyboardEvent, type ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import {
  formatBidValuePercent,
  formatCount,
  formatValuePercent,
  formatWon,
  withoutPercent
} from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { SheetTable } from '@/shared/ui/expand-board/sheet-table';
import { LoadingButton } from '@/shared/ui/loading-button';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import { useHomeBusinesses } from '@/app/(workspace)/home/_hooks/use-home-businesses';
import type { ComparedAuctions } from '../hooks/use-compared-auctions';
import { shortDay, wholeWon, type ComparedAuction } from '../utils/compared-auction';

/** 금액까지 세우면 학교 이름이 네 글자만 남는 폭이다. */
const AMOUNT = '@max-md/table:hidden';
const CELL = 'h-(--compared-row) text-control';
/** 칸을 펼치는 순간에 그릴 줄 수다. 2560×1305 창에서 처음 보이는 줄보다 많다. 나머지는 바로 이어 그려, 누른 뒤 120줄을 기다리지 않는다. */
const FIRST_ROWS = 20;

function AuctionRow({
  auction,
  second,
  picked,
  onPick
}: {
  readonly auction: ComparedAuction;
  /** 학교 다음 열의 글이다. 사업장이 하나면 품목이다. */
  readonly second: string;
  readonly picked: boolean;
  readonly onPick: () => void;
}) {
  const { mine, eatbid, isMineWinning } = auction;
  return (
    <TableRow data-picked={picked} className='relative data-[picked=true]:[&>*]:bg-brand-weak'>
      <TableHead scope='row' className={cn(CELL, 'text-left')}>
        <span className='flex items-baseline gap-2 @max-md/table:flex-col @max-md/table:gap-0'>
          <Button
            variant='ghost'
            interaction='quiet'
            aria-pressed={picked}
            className='static block h-auto max-w-full min-w-0 shrink truncate rounded-focus p-0 text-left text-control font-bold text-ink-1 after:absolute after:inset-0 hover:bg-transparent focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-brand'
            onClick={onPick}
          >
            {auction.organization}
          </Button>
          <span className='shrink-0 text-table font-medium text-ink-2'>
            {shortDay(auction.openedOn)}
          </span>
        </span>
      </TableHead>
      <TableCell className={cn(CELL, 'max-w-0 truncate font-medium text-ink-2')} title={second}>
        {second}
      </TableCell>
      <ValueCell className={isMineWinning ? 'text-caution' : 'text-brand-strong'}>
        {mine === null ? '–' : withoutPercent(formatValuePercent(mine))}
      </ValueCell>
      <ValueCell className='text-eatbid'>
        {eatbid === null ? '–' : withoutPercent(formatBidValuePercent(eatbid.rate))}
      </ValueCell>
      <TableCell className={cn(CELL, AMOUNT, 'font-medium text-ink-2')}>
        {eatbid === null ? '–' : formatWon(wholeWon(eatbid.amount))}
      </TableCell>
    </TableRow>
  );
}

function ValueCell({
  className,
  children
}: {
  readonly className: string;
  readonly children: ReactNode;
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
  readonly auctions: readonly ComparedAuction[];
  readonly picked: string;
  readonly onPick: (auctionId: string) => void;
  /** 아직 읽지 않은 공고 수다. */
  readonly rest: number;
  readonly more: ComparedAuctions['more'];
}) {
  const { businesses, nameOf } = useHomeBusinesses();
  const isMany = businesses.length > 1;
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
      <SheetTable data-slot='compared-table' className='table-fixed'>
        <TableHeader>
          <TableRow>
            <TableHead scope='col' className='text-left'>
              학교
            </TableHead>
            <TableHead scope='col' className='w-22'>
              {isMany ? '사업장' : '품목'}
            </TableHead>
            <TableHead scope='col' className='w-19'>
              내 값
            </TableHead>
            <TableHead scope='col' className='w-19'>
              eatbid
            </TableHead>
            <TableHead scope='col' className={cn('w-29', AMOUNT)}>
              eatbid 금액
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody ref={rows} onKeyDown={move}>
          {drawn.map((auction) => (
            <AuctionRow
              key={auction.auctionId}
              auction={auction}
              second={isMany ? nameOf(auction.businessId) : auction.subject.text}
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
              : `${formatCount(Math.min(resultAuctionsPageSize, rest))} 더 보기`}
          </LoadingButton>
        </div>
      )}
    </>
  );
}
