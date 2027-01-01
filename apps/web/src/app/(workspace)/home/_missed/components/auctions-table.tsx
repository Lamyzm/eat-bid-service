/** @module 책임: 고른 묶음의 공고를 표로 잇는다 — 누르거나 방향키로 옮긴 줄을 위의 값 자리로 올리고, 끝에 가까워지면 줄을 이어 그리고, 다음 쪽을 부른다. 줄은 `auction-row.tsx`가 그린다. */
'use client';

import { resultAuctionsPageSize } from '@eatbid/contracts/api/v1/me';
import { useEffect, useRef, type KeyboardEvent } from 'react';

import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { SheetTable } from '@/shared/ui/expand-board/sheet-table';
import { LoadingButton } from '@/shared/ui/loading-button';
import { TableBody } from '@/shared/ui/table';

import { useHomeBusinesses } from '@/app/(workspace)/home/_hooks/use-home-businesses';
import type { ComparedAuctions } from '../hooks/use-compared-auctions';
import { useDrawnRows } from '../hooks/use-drawn-rows';
import type { ComparedAuction } from '../utils/compared-auction';
import { AuctionRow, AuctionsHead } from './auction-row';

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
  const { drawn, isAll, end, drawMore } = useDrawnRows(auctions);
  /** 다음 쪽을 부른 때의 줄 수다. `read`는 읽은 줄, `drawn`은 그린 줄이다. */
  const asked = useRef<{ readonly read: number; readonly drawn: number } | null>(null);

  // 마지막 쪽을 부르면 단추가 사라져 초점이 갈 곳을 잃는다. 누를 때 아직 그리지 않았던 첫 줄이 이어받는다. 그사이 초점을 다른 곳에 옮겼으면 빼앗지 않는다.
  useEffect(() => {
    const before = asked.current;
    if (before === null || auctions.length <= before.read) return;
    if (more !== null || document.activeElement !== document.body) {
      asked.current = null;
      return;
    }
    // 단추에 초점을 둔 채 잇달아 누르면 판이 내려가지 않아 목록 끝이 멀다. 끝이 가까워지기를 기다리면 초점이 돌아올 줄이 나오지 않는다.
    if (drawn.length <= before.drawn) {
      drawMore();
      return;
    }
    asked.current = null;
    rows.current?.querySelectorAll('button')[before.drawn]?.focus();
  }, [auctions.length, drawMore, drawn.length, more]);

  function loadMore() {
    asked.current = { read: auctions.length, drawn: drawn.length };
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
        <AuctionsHead />
        <TableBody ref={rows} onKeyDown={move}>
          {drawn.map((auction) => (
            <AuctionRow
              key={auction.auctionId}
              auction={auction}
              business={isMany ? nameOf(auction.businessId) : null}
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
