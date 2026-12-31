/**
 * @module 책임: 고른 묶음의 공고를 표로 그리고, 누르거나 방향키로 옮긴 줄을 위의 값 자리로 올린다. 하한과 낙찰값은 위의 자가 말하므로 표에는 내 값과 eatbid
 * 값만 둔다.
 */
'use client';

import { resultAuctionsPageSize } from '@eatbid/contracts/api/v1/me';
import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';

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
import { useDrawnRows } from '../hooks/use-drawn-rows';
import { shortDay, wholeWon, type ComparedAuction } from '../utils/compared-auction';

/** 여섯 글자 이름이 잘릴 만큼 좁은 표에서는 열 셋만 남긴다. 사업장이나 품목은 이름 아래 줄로 내려간다. */
const WIDE_ONLY = '@max-[29.5rem]/table:hidden';
const CELL = 'h-(--compared-row) text-control';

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
    <TableRow
      data-picked={picked}
      className='relative data-[picked=true]:[&>*]:bg-brand-weak data-[picked=true]:[&>*:first-child]:rounded-l-row data-[picked=true]:[&>*:last-child]:rounded-r-row @max-[29.5rem]/table:data-[picked=true]:[&>*:nth-last-child(2)]:rounded-r-row'
    >
      <TableHead scope='row' className={cn(CELL, 'text-left')}>
        {/* 날짜는 이름 옆에 서고, 한 줄에 다 못 들 만큼 긴 이름만 아래로 내려보낸다. 표가 좁으면 그런 이름이 절반이라 모든 줄이 아래에 둔다. */}
        <span className='flex flex-wrap items-baseline gap-x-2 leading-tight @max-lg/table:flex-col @max-lg/table:flex-nowrap'>
          <Button
            variant='ghost'
            interaction='quiet'
            aria-pressed={picked}
            title={auction.organization}
            className='static block h-auto max-w-full min-w-0 shrink truncate rounded-focus p-0 text-left text-control font-bold text-ink-1 after:absolute after:inset-0 hover:bg-transparent focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-brand'
            onClick={onPick}
          >
            {auction.organization}
          </Button>
          <span className='max-w-full truncate text-table font-medium text-ink-2'>
            {shortDay(auction.openedOn)}
            <span className='@min-[29.5rem]/table:hidden'> {second}</span>
          </span>
        </span>
      </TableHead>
      <TableCell
        className={cn(CELL, WIDE_ONLY, 'max-w-0 truncate font-medium text-ink-2')}
        title={second}
      >
        {second}
      </TableCell>
      <ValueCell className={isMineWinning ? 'text-caution' : 'text-brand-strong'}>
        {mine === null ? '–' : withoutPercent(formatValuePercent(mine))}
      </ValueCell>
      <ValueCell className='text-eatbid'>
        {eatbid === null ? '–' : withoutPercent(formatBidValuePercent(eatbid.rate))}
      </ValueCell>
      <TableCell className={cn(CELL, WIDE_ONLY, 'font-medium text-ink-2')}>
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
  label,
  auctions,
  picked,
  onPick,
  rest,
  more
}: {
  /** 무엇을 모은 표인지 읽기 도구에 말하는 이름이다. */
  readonly label: string;
  readonly auctions: readonly ComparedAuction[];
  readonly picked: string;
  readonly onPick: (auctionId: string) => void;
  /** 아직 읽지 않은 공고 수다. */
  readonly rest: number;
  readonly more: ComparedAuctions['more'];
}) {
  const { nameOf, isMany } = useHomeBusinesses();
  const rows = useRef<HTMLTableSectionElement>(null);
  const { drawn, isAll, end } = useDrawnRows(auctions);
  const asked = useRef<number | null>(null);

  // 마지막 쪽을 부르면 단추가 사라져 초점이 갈 곳을 잃는다. 새로 나온 첫 줄이 이어받는다. 그사이 다른 곳을 눌렀으면 빼앗지 않는다.
  useEffect(() => {
    const first = asked.current;
    if (first === null || drawn.length <= first) return;
    asked.current = null;
    if (more === null && document.activeElement === document.body)
      rows.current?.querySelectorAll('button')[first]?.focus();
  }, [drawn.length, more]);

  function loadMore() {
    asked.current = auctions.length;
    more?.load();
  }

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
      {/* 열 폭은 `missed.css`가 머리에서 정한다. 줄이 이어 그려지거나 `더 보기`로 늘어도 열이 움직이지 않는다. */}
      <SheetTable
        data-slot='compared-table'
        className='table-fixed'
        aria-label={label}
        // 아직 그리거나 읽지 않은 줄까지 센다. 읽기 도구는 붙어 있는 줄만 세어 표가 작다고 말한다. 하나는 머리 줄이다.
        aria-rowcount={1 + auctions.length + rest}
      >
        <TableHeader>
          <TableRow>
            <TableHead scope='col' className='text-left'>
              학교
            </TableHead>
            <TableHead scope='col' className={WIDE_ONLY}>
              {isMany ? '사업장' : '품목'}
            </TableHead>
            <TableHead scope='col'>내 값</TableHead>
            <TableHead scope='col'>eatbid</TableHead>
            <TableHead scope='col' className={WIDE_ONLY}>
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
      {isAll ? null : <div ref={end} aria-hidden />}
      {more === null ? null : (
        // 읽은 줄을 이어 그리는 동안에는 자리만 둔다. 빨리 내렸을 때 단추가 잠깐 보였다가 밀려나지 않게 한다. 초점이 있는 단추는 숨기면 초점을 잃으므로 그대로 둔다.
        <div
          className={cn(
            'grid justify-items-center gap-2 pt-3',
            !isAll && 'not-focus-within:invisible'
          )}
        >
          {more.failed ? (
            // 다시 읽는 동안 글을 비운다. 또 실패했을 때 읽기 도구가 다시 말하고, 자리는 그대로라 단추가 움직이지 않는다.
            <p ref={keepInView} role='alert' className='min-h-lh text-label text-ink-2'>
              {more.loading ? null : '공고를 더 불러오지 못했어요'}
            </p>
          ) : null}
          <LoadingButton variant='secondary' loading={more.loading} onClick={loadMore}>
            {more.failed
              ? '다시 시도'
              : `${formatCount(Math.min(resultAuctionsPageSize, rest))} 더 보기`}
          </LoadingButton>
        </div>
      )}
    </>
  );
}
