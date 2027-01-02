/**
 * @module 책임: 접힌 시계 칸의 모습 — 오늘 넣을 공고 수, 마감 시각마다 건수를 얹은 둥근 시계, 그 가운데의 다음 마감까지 남은 시간 — 을 놓는다. 칸이 옆으로 비키면 수와 남은
 * 시간만 남는다.
 */
'use client';

import { groupDigits } from '@/shared/lib/number-format';
import { TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';
import { NumberSkeleton } from '@/shared/ui/expand-board/tile-skeleton';
import { FlowText } from '@/shared/ui/flow-number';
import { Skeleton } from '@/shared/ui/skeleton';
import { TimeLeft } from '@/shared/ui/time-left';

import { ReadCount } from '@/app/(workspace)/home/_components/read-count';
import { faceNote, nextText, type ClockBoard } from '../utils/clock-board';
import { hourOfNow } from '../utils/hour-range';
import { DialFace } from './dial-face';
import { HourBeads } from './hour-beads';
import './day-dial.css';

export function DayDial({
  board,
  asOf
}: {
  readonly board: ClockBoard;
  /** 초를 셀 때 이어 셀 서버 시각이다. */
  readonly asOf: string;
}) {
  const { total, next, now, day, slots } = board;
  const { title, main, sub } = nextText(board);
  const note = faceNote(board);
  const at = next?.at ?? null;
  const left = main ?? (at === null ? null : <TimeLeft at={at} now={now} asOf={asOf} />);
  return (
    <>
      <div data-slot='day-head'>
        <TileNumber unit={total.count === null ? undefined : '건'}>
          <ReadCount followed={total.count !== null}>
            {total.count === null ? null : groupDigits(total.count)}
          </ReadCount>
        </TileNumber>
        {note === null ? null : (
          <p data-slot='day-note'>
            <FlowText>{note}</FlowText>
          </p>
        )}
      </div>
      <p data-slot='day-aside'>
        {title} {left}
      </p>
      <TileFigure>
        <div data-slot='day-dial'>
          <DialFace
            size='face'
            hours={slots}
            hour={slots.find(({ state }) => state === 'next')?.hour ?? null}
            nowHour={hourOfNow(day, now)}
            center={
              <>
                <p>{title}</p>
                <p data-slot='dial-left' data-words={main === null ? undefined : ''}>
                  {left}
                </p>
                {sub === null ? null : (
                  <p>
                    <FlowText>{sub}</FlowText>
                  </p>
                )}
              </>
            }
          >
            <HourBeads board={board} />
          </DialFace>
        </div>
      </TileFigure>
    </>
  );
}

/** 받는 동안의 뼈대다. 고리와 시각 이름이 받은 뒤와 같은 자리에 먼저 선다. */
export function DayDialSkeleton() {
  return (
    <>
      <div data-slot='day-head'>
        <NumberSkeleton className='w-20' />
      </div>
      <div data-slot='day-aside'>
        <div className='flex min-h-lh items-center'>
          <Skeleton className='h-[0.8em] w-28 bg-tile-line' />
        </div>
      </div>
      <TileFigure>
        <div data-slot='day-dial'>
          <DialFace
            size='face'
            hours={[]}
            hour={null}
            nowHour={null}
            center={
              <>
                <Skeleton className='h-4 w-20 bg-tile-line' />
                <Skeleton className='h-9 w-24 bg-tile-line' />
              </>
            }
          >
            {null}
          </DialFace>
        </div>
      </TileFigure>
    </>
  );
}
