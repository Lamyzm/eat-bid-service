/**
 * @module 책임: 고른 방식의 값이면 낙찰인 공고를 표로 그리고, 누르거나 방향키로 옮긴 줄을 위의 값 자리로 올린다. 좁은 판에서는 위가 이미 말하는 하한과
 * 금액 열부터 뺀다.
 */
'use client';

import {
  valueMethodMissedPageSize,
  type ValueMethodMissedAuctionWire
} from '@eatbid/contracts/api/v1/me';
import { useDeferredValue, useRef, type KeyboardEvent, type ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { instantMilliseconds, kstDateTextOf } from '@/shared/lib/instant-clock';
import {
  formatBidValuePercent,
  formatCount,
  formatEokWon,
  formatPercentPointGap,
  formatValuePercent
} from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { LoadingButton } from '@/shared/ui/loading-button';
import {
  TableBody,
  TableCell,
  TableCellSub,
  TableHead,
  TableHeader,
  TableRow
} from '@/shared/ui/table';

import { SheetTable } from '@/app/(workspace)/home/_components/sheet-table';
import { firmNameOf } from '@/app/(workspace)/home/_utils/firm-name';
import { organizationNameOf, RESULT_LABEL } from '@/app/(workspace)/home/_utils/notices';
import type { MethodAuctions } from '../hooks/use-methods';
import { namedBid, valueGaps } from '../utils/value-gauge';

const WIDE_ONLY = '@max-lg/table:hidden';
/** 휴대폰에서는 개찰일을 학교 아래 줄로 내려 그 폭을 학교 이름에 준다. */
const NOT_PHONE = '@max-sm/table:hidden';
const PHONE_ONLY = '@sm/table:hidden';
/** 칸을 펼치는 순간에 그릴 줄 수다. 2560×1305 창에서 처음 보이는 줄이 13줄이다. 나머지는 바로 이어 그려, 누른 뒤 50줄을 기다리지 않는다. */
const FIRST_ROWS = 14;

/** 표 안의 %다. 네 열이 모두 %라 기호는 읽기 도구에만 남기고 그 폭을 학교 이름에 준다. 위의 값 자리가 같은 값을 %와 함께 보인다. */
function Rate({ text }: { readonly text: string }) {
  const at = text.indexOf('%');
  if (at === -1) return text;
  return (
    <>
      {text.slice(0, at)}
      <span className='sr-only'>{text.slice(at)}</span>
    </>
  );
}

/** 숫자와 그 아래 작은 글이다. */
function ValueCell({
  tone,
  value,
  note,
  className
}: {
  readonly tone?: string;
  readonly value: ReactNode;
  readonly note?: ReactNode;
  readonly className?: string;
}) {
  return (
    <TableCell className={cn('h-auto py-1.5', className)}>
      <span className={cn('font-bold', tone)}>{value}</span>
      <TableCellSub className='ml-auto max-w-20 truncate whitespace-nowrap'>{note}</TableCellSub>
    </TableCell>
  );
}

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
  const { aboveFloor } = valueGaps(auction);
  return (
    <TableRow
      data-picked={picked}
      className='relative data-[picked=true]:[&>*]:bg-(--eb-tile-teal-picked)'
      data-tile-tone='teal'
    >
      <TableCell className={cn('h-auto py-1.5', NOT_PHONE)}>
        {openedDay(auction.openedAt)}
      </TableCell>
      <TableHead scope='row' className='h-auto py-1.5 text-left'>
        <Button
          variant='ghost'
          interaction='quiet'
          aria-pressed={picked}
          className='static flex h-auto w-full min-w-0 justify-start rounded-focus p-0 text-label font-bold text-ink-1 after:absolute after:inset-0 hover:bg-transparent focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-brand'
          onClick={onPick}
        >
          <span className='truncate'>{organizationNameOf(auction.organization.label)}</span>
        </Button>
        <TableCellSub className='truncate whitespace-nowrap'>
          <span className={PHONE_ONLY}>{openedDay(auction.openedAt)}, </span>
          {auction.bidderCount === null
            ? '참여 수 모름'
            : `${formatCount(auction.bidderCount, '곳')} 참여`}
        </TableCellSub>
      </TableHead>
      <ValueCell
        className={WIDE_ONLY}
        value={
          auction.floor === null ? (
            '–'
          ) : (
            <Rate text={formatValuePercent(auction.floor.rate.value)} />
          )
        }
      />
      <ValueCell
        tone='text-eatbid'
        value={<Rate text={formatBidValuePercent(auction.methodValue.rate.value)} />}
        note={
          aboveFloor === null ? null : (
            <>
              하한 +<Rate text={formatPercentPointGap(aboveFloor)} />
            </>
          )
        }
      />
      <ValueCell
        tone='text-caution'
        value={
          auction.winning === null ? (
            '–'
          ) : (
            <Rate text={formatValuePercent(auction.winning.rate.value)} />
          )
        }
        note={auction.winner === null ? null : firmNameOf(auction.winner.name)}
      />
      <ValueCell
        tone='text-brand-strong'
        value={own === undefined ? '–' : <Rate text={formatValuePercent(own.rate)} />}
        note={own === undefined ? null : RESULT_LABEL[own.result]}
      />
      <ValueCell
        className={cn(WIDE_ONLY, 'break-keep whitespace-normal')}
        value={formatEokWon(auction.methodValue.amount.amount)}
      />
    </TableRow>
  );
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
  readonly more: MethodAuctions['more'];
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
            <TableHead scope='col' className={cn('w-14.25', NOT_PHONE)}>
              개찰일
            </TableHead>
            <TableHead scope='col' className='text-left'>
              학교
            </TableHead>
            <TableHead scope='col' className={cn('w-15.75', WIDE_ONLY)}>
              하한
            </TableHead>
            <TableHead scope='col' className='w-21.5'>
              eatbid 값
            </TableHead>
            <TableHead scope='col' className='w-21'>
              실제 낙찰
            </TableHead>
            <TableHead scope='col' className='w-15.75'>
              내 값
            </TableHead>
            <TableHead scope='col' className={cn('w-20', WIDE_ONLY)}>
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
