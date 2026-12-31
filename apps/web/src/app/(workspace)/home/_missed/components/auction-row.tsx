/**
 * @module 책임: 펼친 칸의 표가 쓰는 머리와 공고 한 줄 — 학교와 사업장, 하한에서 떨어진 자리, 내 값·eatbid 값·낙찰값, eatbid 금액 — 을 그린다. 좁은 표에서는 자가 숫자 아래로
 * 내려가고 금액이 빠진다(`missed.css`).
 */
import type { ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import {
  formatBidValuePercent,
  formatValuePercent,
  formatWon,
  withoutPercent
} from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import { shortDay, wholeWon, type ComparedAuction } from '../utils/compared-auction';
import { FLOOR_PLACE } from '../utils/floor-track';
import { FloorTrackLine } from './floor-track-line';

const WIDE_ONLY = '@max-[29.5rem]/table:hidden';
const CELL = 'h-(--compared-row) text-control @max-[29.5rem]/table:align-top';

/** 자 양 끝에 점 반지름만큼 자리를 남긴 뒤의 가로 자리다. */
function trackPlace(place: number): string {
  return `calc(var(--track-edge) + (100% - 2 * var(--track-edge)) * ${place.toFixed(4)})`;
}

export function AuctionsHead() {
  return (
    <TableHeader>
      <TableRow>
        <TableHead scope='col' className='text-left'>
          학교
        </TableHead>
        {/* 자가 보이는 것은 옆 열의 숫자와 같아 읽기 도구에는 열째 숨긴다. */}
        <TableHead scope='col' aria-hidden data-col='track' className='relative px-0'>
          <span
            className={cn(WIDE_ONLY, 'absolute top-1/2 -translate-1/2 font-semibold text-ink-2')}
            style={{ left: trackPlace(FLOOR_PLACE) }}
          >
            하한
          </span>
        </TableHead>
        <ValueHead mark='bg-brand-strong'>내 값</ValueHead>
        <ValueHead mark='bg-(--eb-tile-teal-mark)'>eatbid</ValueHead>
        <ValueHead mark='bg-tile-won'>낙찰</ValueHead>
        <TableHead scope='col' data-col='amount' className={WIDE_ONLY}>
          eatbid 금액
        </TableHead>
      </TableRow>
    </TableHeader>
  );
}

/** 열 이름 앞의 점은 자 위의 점과 같은 색이다. */
function ValueHead({ mark, children }: { readonly mark: string; readonly children: string }) {
  return (
    <TableHead scope='col' data-col='value'>
      <span className='flex items-center justify-end gap-1'>
        <span aria-hidden className={cn('size-2 shrink-0 rounded-full', mark)} />
        {children}
      </span>
    </TableHead>
  );
}

export function AuctionRow({
  auction,
  business,
  picked,
  onPick
}: {
  readonly auction: ComparedAuction;
  /** 사업장이 하나면 이름을 적지 않으므로 null이다. */
  readonly business: string | null;
  readonly picked: boolean;
  readonly onPick: () => void;
}) {
  const { mine, eatbid, winning, isMineWinning } = auction;
  return (
    <TableRow
      data-picked={picked}
      className='relative data-[picked=true]:[&>*]:bg-brand-weak data-[picked=true]:[&>*:first-child]:rounded-l-row data-[picked=true]:[&>*:last-child]:rounded-r-row @max-[29.5rem]/table:data-[picked=true]:[&>*:nth-last-child(2)]:rounded-r-row'
    >
      <TableHead scope='row' className={cn(CELL, 'text-left @max-[29.5rem]/table:pt-2.5')}>
        <Button
          variant='ghost'
          interaction='quiet'
          aria-pressed={picked}
          title={auction.organization}
          className='static block h-auto max-w-full min-w-0 truncate rounded-focus p-0 text-left text-control leading-snug font-bold text-ink-1 after:absolute after:inset-0 hover:bg-transparent focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-brand'
          onClick={onPick}
        >
          {auction.organization}
        </Button>
        <SecondLine auction={auction} business={business} />
      </TableHead>
      {/* 좁은 표에서는 이 열의 폭이 0이고 자는 줄 전체를 기준으로 선다. 자가 줄 전체의 누름을 가로막지 않게 비켜 준다. */}
      <TableCell
        aria-hidden
        className='pointer-events-none relative p-0 @max-[29.5rem]/table:static'
      >
        <span className='absolute inset-0 @max-[29.5rem]/table:inset-x-2 @max-[29.5rem]/table:top-auto @max-[29.5rem]/table:bottom-2 @max-[29.5rem]/table:h-6'>
          <FloorTrackLine auction={auction} placeOf={trackPlace} />
        </span>
      </TableCell>
      <ValueCell className={isMineWinning ? 'text-caution' : 'text-brand-strong'}>
        {mine === null ? null : withoutPercent(formatValuePercent(mine))}
      </ValueCell>
      <ValueCell className='text-eatbid'>
        {eatbid === null ? null : withoutPercent(formatBidValuePercent(eatbid.rate))}
      </ValueCell>
      <ValueCell className='text-caution'>
        {winning === null ? null : withoutPercent(formatValuePercent(winning))}
      </ValueCell>
      <TableCell className={cn(CELL, WIDE_ONLY, 'text-table font-medium text-ink-2')}>
        {eatbid === null ? <Unknown /> : formatWon(wholeWon(eatbid.amount))}
      </TableCell>
    </TableRow>
  );
}

/** 날짜는 자르지 않는다. `12.18`이 `12.1…`이 되면 다른 날로 읽힌다. 품목은 세 글자도 못 설 자리면 다음 줄로 밀려 보이지 않는다. */
function SecondLine({
  auction: { openedOn, subject },
  business
}: {
  readonly auction: ComparedAuction;
  readonly business: string | null;
}) {
  return (
    <span
      className='flex h-lh flex-wrap gap-x-1 overflow-hidden text-table leading-snug font-medium text-ink-2'
      title={[shortDay(openedOn), business, subject.full].filter(Boolean).join(' ')}
    >
      <span className='flex max-w-full min-w-0 gap-1'>
        <span className='shrink-0'>{shortDay(openedOn)}</span>
        {business === null ? null : <span className='truncate'>{business}</span>}
      </span>
      <span className='min-w-0 grow basis-10 truncate'>{subject.text}</span>
    </span>
  );
}

function ValueCell({
  className,
  children
}: {
  readonly className: string;
  /** 모르는 값은 null이다. */
  readonly children: ReactNode;
}) {
  return (
    <TableCell className={cn(CELL, 'font-bold @max-[29.5rem]/table:pt-2.5', className)}>
      {children ?? <Unknown />}
    </TableCell>
  );
}

function Unknown() {
  return (
    <>
      <span aria-hidden>–</span>
      <span className='sr-only'>모름</span>
    </>
  );
}
