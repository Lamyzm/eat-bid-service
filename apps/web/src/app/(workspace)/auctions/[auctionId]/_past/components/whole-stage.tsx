/** @module 책임: 전체 기간의 흰 판 — 왼쪽 축과 줄 이름, 가운데 그림과 해마다의 표, 오른쪽 값표와 요약 — 을 날짜순과 같은 틀에 세운다. */
'use client';

import type { CSSProperties } from 'react';

import { BoardPlot } from '@/app/(workspace)/auctions/[auctionId]/_components/board-plot';
import { ColumnScroller } from '@/app/(workspace)/auctions/[auctionId]/_components/column-scroller';
import { dotDateOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/clock-text';
import { formatValuePercent } from '@/shared/lib/number-format';

import { PAST_PLOT_HEIGHT } from '../utils/past-scale';
import { yearIndexOf } from '../utils/whole-history';
import { wholeScale } from '../utils/whole-plot';
import { wholeTags } from '../utils/whole-tags';
import { PastLineNames } from './past-line-names';
import { PastAxis, PastTags } from './past-plot';
import { WholeCanvas, type WholePicture } from './whole-canvas';
import { WholeSums, WholeTable } from './whole-table';

const HEAD = { '--past-head': '1.75rem' } as CSSProperties;
/** 이보다 좁은 값표에는 이름 없이 값만 선다. */
const NAMED = 100;

export function WholeStage({
  picture,
  onHover,
  onPick,
  onShow
}: {
  readonly picture: WholePicture;
  readonly onHover: (auctionId: string | null) => void;
  readonly onPick: (auctionId: string) => void;
  readonly onShow: (key: string, on: boolean) => void;
}) {
  const { history, lines, range, active, winner } = picture;
  const { rounds, years } = history;
  const scaleOf = (height: number) => wholeScale(range, height);
  const pickAt = (round: (typeof rounds)[number] | undefined) => {
    if (round !== undefined) onPick(round.auctionId);
  };
  return (
    <div data-slot='past-stage' style={HEAD}>
      <div className='flex min-w-0 flex-col'>
        <BoardPlot
          label={range.offset ? '하한과의 차이 눈금' : '낙찰률 눈금'}
          minHeight={PAST_PLOT_HEIGHT}
        >
          {({ width, height }) => (
            <PastAxis ticks={scaleOf(height).ticks} x={width - 8} ink='fill-ink-3' />
          )}
        </BoardPlot>
        <PastLineNames lines={lines} onShow={onShow} />
      </div>
      <ColumnScroller
        label='공고 고르기'
        count={years.length}
        active={active === undefined ? years.length - 1 : yearIndexOf(active)}
        columnRem={2.75}
        belowHead={`calc(var(--past-row) * ${lines.length})`}
        stand={years.join(',')}
        spoken={
          active === undefined
            ? null
            : `${dotDateOf(active.openedAt)} ${formatValuePercent(active.win.text)} 낙찰`
        }
        steps={{
          count: rounds.length,
          active: active === undefined ? rounds.length - 1 : rounds.indexOf(active),
          columnOf: (step) => yearIndexOf(rounds[step] ?? { spot: 0 }),
          onStep: (step) => pickAt(rounds[step])
        }}
        onHover={(index) => {
          // 해마다의 표 위에서는 고른 공고에 머문다. 공고는 그림이 짚는다.
          if (index === null) onHover(null);
        }}
        onPick={(index) => pickAt(rounds.findLast((round) => yearIndexOf(round) === index))}
      >
        <WholeCanvas picture={picture} onHover={onHover} onPick={onPick} />
        <WholeTable years={years} lines={lines} />
      </ColumnScroller>
      <div className='flex min-w-0 flex-col'>
        <BoardPlot label='고른 공고의 값' minHeight={PAST_PLOT_HEIGHT}>
          {({ width, height }) => (
            <PastTags
              tags={wholeTags({ round: active, winner, lines, scale: scaleOf(height), height })}
              nameWidth={width < NAMED ? 0 : width - 70}
            />
          )}
        </BoardPlot>
        <div className='max-md:invisible'>
          <WholeSums lines={lines} />
        </div>
      </div>
    </div>
  );
}
