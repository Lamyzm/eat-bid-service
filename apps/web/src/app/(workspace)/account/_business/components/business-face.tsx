/** @module 책임: 접은 사업장 칸 — 몇 곳인지와 사업장마다의 지난 1년 성적·확장 연결 — 을 그린다. 자리에 다 들어가는 줄까지만 보인다. */
import type { ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { groupDigits } from '@/shared/lib/number-format';
import { TileFigure, TileList, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { takeLostFocus } from '../utils/lost-focus';
import type { BusinessRow } from '../utils/business-rows';

const COLUMNS =
  'grid grid-cols-[minmax(0,1fr)_3.5rem_2.5rem_5.75rem] items-center gap-x-2 @[40rem]/tile:grid-cols-[minmax(0,1fr)_6rem_6rem_9rem] @[40rem]/tile:gap-x-4';

/** 첫 사업장을 등록하면 폼이 이 모습으로 바뀌며 초점이 사라진다. 이 칸을 여는 단추가 이어받는다. */
function focusTileToggle(face: HTMLElement | null) {
  takeLostFocus(
    face?.closest('[data-tile]')?.querySelector<HTMLElement>('[data-slot="tile-toggle"]')
  );
}

export function BusinessFace({
  rows,
  notice,
  action
}: {
  readonly rows: readonly BusinessRow[];
  /** 방금 등록하거나 삭제했다는 글이다. 읽기 도구에는 칸이 따로 알린다. */
  readonly notice: string | null;
  /** 방금 한 일에 이어서 누를 것이다. 칸 전체가 펼침 단추라 부르는 쪽이 `TileActions`에 담아 준다. */
  readonly action: ReactNode;
}) {
  return (
    <>
      <div className='flex items-baseline gap-4'>
        <TileNumber still unit='곳'>
          {rows.length}
        </TileNumber>
        <p
          ref={notice === null ? undefined : focusTileToggle}
          aria-hidden
          data-slot='tile-caption'
          className='truncate'
        >
          {notice}
        </p>
      </div>
      <TileFigure>
        {/* 줄마다 이름을 붙여 읽으므로 머리 줄은 눈에만 보인다. */}
        <div
          aria-hidden
          className={cn(COLUMNS, 'h-7 shrink-0 text-right text-table font-semibold text-tile-sub')}
        >
          <span className='text-left'>지난 1년</span>
          <span>넣은 공고</span>
          <span>낙찰</span>
          <span>크롬 확장</span>
        </div>
        <TileList>
          {rows.map((row) => (
            <li
              key={row.businessId}
              // 사업장이 적으면 줄이 넓어지고, 많으면 좁아져 더 여럿이 들어간다.
              style={{
                height: `clamp(2rem, calc((100cqh - 2.5rem) / ${rows.length}), 5.25rem)`
              }}
              className={cn(
                COLUMNS,
                'border-t border-tile-line text-right text-control font-semibold tabular-nums'
              )}
            >
              <span className='flex min-w-0 items-baseline gap-2.5 text-left'>
                <span className='truncate text-body font-bold'>{row.name}</span>
                <span className='hidden shrink-0 text-label font-medium text-tile-sub @[40rem]/tile:inline'>
                  {row.status ?? row.number}
                </span>
              </span>
              <span>
                <span className='sr-only'>넣은 공고 </span>
                {row.figures === null ? '–' : groupDigits(row.figures.entered)}
              </span>
              <span className='text-section font-extrabold'>
                <span className='sr-only'>낙찰 </span>
                {row.figures === null ? '–' : groupDigits(row.figures.won)}
              </span>
              <span className={row.isConnected ? undefined : 'text-brand-strong'}>
                <span className='sr-only'>크롬 확장 </span>
                {row.connection}
              </span>
            </li>
          ))}
        </TileList>
      </TileFigure>
      {action}
    </>
  );
}
