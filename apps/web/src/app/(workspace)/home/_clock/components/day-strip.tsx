/**
 * @module 책임: 접힌 시계 칸의 세 자리 — 다음 마감이나 개찰까지 남은 시간, 가로 시각 줄, 오늘 넣을 공고 수 — 를 놓는다. 칸이 옆으로 비키면 수와 남은 시간만 남는다.
 */
'use client';

import { groupDigits } from '@/shared/lib/number-format';
import { TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';
import { NumberSkeleton } from '@/shared/ui/expand-board/tile-skeleton';
import { FlowText } from '@/shared/ui/flow-number';
import { Skeleton } from '@/shared/ui/skeleton';

import { ReadCount } from '@/app/(workspace)/home/_components/read-count';
import { StripCount } from '@/app/(workspace)/home/_components/strip-count';
import { nextText, type ClockBoard } from '../utils/clock-board';
import { HourLine } from './hour-line';
import { TimeLeft } from './time-left';
import './day-strip.css';

export function DayStrip({
  board,
  asOf
}: {
  readonly board: ClockBoard;
  /** 초를 셀 때 이어 셀 서버 시각이다. */
  readonly asOf: string;
}) {
  const { total, next, message, now } = board;
  const { title, main, sub } = nextText(board);
  const left =
    main ??
    (next?.at === null || next === null ? null : <TimeLeft at={next.at} now={now} asOf={asOf} />);
  return (
    <>
      <TileNumber asideOnly unit={total.count === null ? undefined : '건'}>
        <ReadCount followed={total.count !== null}>
          {total.count === null ? null : groupDigits(total.count)}
        </ReadCount>
      </TileNumber>
      <p data-slot='strip-aside'>
        {title} {left}
      </p>
      <TileFigure>
        <div data-slot='day-strip'>
          <div data-slot='strip-next'>
            <p data-slot='strip-title'>{title}</p>
            <p data-slot='strip-number' data-words={main === null ? undefined : ''}>
              {left}
            </p>
            {sub === null ? null : (
              <p data-slot='strip-sub'>
                <FlowText>{sub}</FlowText>
              </p>
            )}
          </div>
          <div data-slot='strip-hours'>
            {message === null ? null : <p data-slot='strip-message'>{message}</p>}
            <HourLine board={board} />
          </div>
          <StripCount {...total} isTileTitle />
        </div>
      </TileFigure>
    </>
  );
}

/** 받는 동안의 뼈대다. 세 자리의 폭과 높이가 받은 뒤와 같다. */
export function DayStripSkeleton() {
  return (
    <>
      <NumberSkeleton asideOnly className='w-16' />
      <div data-slot='strip-aside'>
        <div className='flex min-h-lh items-center'>
          <Skeleton className='h-[0.8em] w-28 bg-tile-line' />
        </div>
      </div>
      <TileFigure>
        <div data-slot='day-strip'>
          <div data-slot='strip-next'>
            <Skeleton className='h-5 w-24 bg-tile-line' />
            <Skeleton className='mt-3 h-12 w-20 bg-tile-line' />
          </div>
          <div data-slot='strip-hours'>
            <Skeleton className='my-auto h-1.5 w-full bg-tile-line' />
          </div>
          <div data-slot='strip-count'>
            <Skeleton className='h-5 w-24 bg-tile-line' />
            <Skeleton className='mt-3 h-9 w-16 bg-tile-line' />
            <div data-slot='strip-lines'>
              <Skeleton className='mt-1 h-4 w-28 bg-tile-line' />
            </div>
          </div>
        </div>
      </TileFigure>
    </>
  );
}
