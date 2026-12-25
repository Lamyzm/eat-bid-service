/**
 * @module 책임: 펼친 지난 낙찰의 흰 판 — 왼쪽 축과 줄 이름, 가운데 그림과 표, 오른쪽 값표와 요약 — 을 한 높이로 세운다.
 */
'use client';

import { memo, type CSSProperties } from 'react';

import { BoardPlot } from '@/app/(workspace)/auctions/[auctionId]/_components/board-plot';
import { ColumnScroller } from '@/app/(workspace)/auctions/[auctionId]/_components/column-scroller';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { sumOf } from '../utils/past-cells';
import type { PastLine } from '../utils/past-lines';
import { PAST_PLOT_HEIGHT, pastScale } from '../utils/past-scale';
import { pastTags } from '../utils/past-tags';
import { spokenRound } from '../utils/round-head';
import { PastCanvas, type PastPicture } from './past-canvas';
import { PastLineNames } from './past-line-names';
import { PastAxis, PastTags } from './past-plot';
import { PastSums } from './past-sums';
import { PastTable } from './past-table';

/** 표 머리의 높이다. 그림과 같은 단위(16이 기준 글자 하나)로 적는다. */
const HEAD = { time: 40, items: 56, compare: 44 } as const;
/** 낮은 창의 표 한 줄이다. 값표는 요약이 빈 줄까지만 내려간다. */
const ROW = 22;
/** 이보다 좁은 값표에는 이름 없이 값만 선다. */
const NAMED = 100;
/** 이보다 좁으면 `낙찰인 자리`가 눈금에 닿는다. 한 줄 더 나눠 적는다. */
const LEGEND_WIDE = 132;

export const PastStage = memo(function PastStage({
  picture,
  names,
  items,
  uncounted,
  nameOf,
  onHover,
  onPick,
  onShow,
  onFirm,
  onDrop
}: {
  readonly picture: PastPicture;
  /** 그림의 줄과 같은 차례이고 켜짐만 지금 것이다. */
  readonly names: readonly PastLine[];
  /** 표 머리에 품목을 적는가다. */
  readonly items: boolean;
  /** 명단을 다 읽지 못해 건수를 말할 수 없다. */
  readonly uncounted: boolean;
  readonly nameOf: (round: Round, party: string) => string;
  readonly onHover: (auctionId: string | null) => void;
  readonly onPick: (auctionId: string) => void;
  readonly onShow: (key: string, on: boolean) => void;
  readonly onFirm: (party: string, name: string) => void;
  readonly onDrop: (party: string) => void;
}) {
  const { rounds, lines, active, compare, offset } = picture;
  const current = rounds[active];
  const read = lines.filter(({ kind, on }) => kind === 'value' && on);
  const floor = lines.some(({ kind, on }) => kind === 'floor' && on);
  const head = compare ? HEAD.compare : items ? HEAD.items : HEAD.time;
  const summed = lines.findIndex((line) => sumOf(line, rounds, offset) !== null);
  const scaleOf = (height: number) => pastScale({ rounds, height, offset, wide: compare });

  return (
    <div data-slot='past-stage' style={{ '--past-head': `${head / 16}rem` } as CSSProperties}>
      <div className='flex min-w-0 flex-col'>
        <BoardPlot
          label={offset ? '하한과의 차이 눈금' : '낙찰률 눈금'}
          minHeight={PAST_PLOT_HEIGHT}
        >
          {({ width, height }) => (
            <>
              <PastAxis ticks={scaleOf(height).ticks} x={width - 8} ink='fill-ink-3' />
              {width < NAMED + 10 ? null : (
                <AxisLegend height={height} narrow={width < LEGEND_WIDE} />
              )}
            </>
          )}
        </BoardPlot>
        <PastLineNames lines={names} onShow={onShow} onDrop={onDrop} />
      </div>
      <ColumnScroller
        label='공고 고르기'
        count={rounds.length}
        active={active}
        columnRem={compare ? 7 : 2.75}
        belowHead={`calc(var(--past-row) * ${lines.length})`}
        stand={`${compare}${rounds.map(({ auctionId }) => auctionId).join(',')}`}
        spoken={current === undefined ? null : spokenRound(current)}
        onHover={(index) => onHover(index === null ? null : (rounds[index]?.auctionId ?? null))}
        onPick={(index) => {
          const round = rounds[index];
          if (round !== undefined) onPick(round.auctionId);
        }}
      >
        <PastCanvas picture={picture} nameOf={nameOf} onFirm={onFirm} />
        <PastTable rounds={rounds} lines={lines} compare={compare} items={items} offset={offset} />
      </ColumnScroller>
      <div className='flex min-w-0 flex-col'>
        <BoardPlot label='고른 공고의 값' minHeight={PAST_PLOT_HEIGHT}>
          {({ width, height }) => (
            <PastTags
              tags={pastTags({
                scale: scaleOf(height),
                round: current,
                series: read,
                floor,
                room: height + head + Math.max(0, summed) * ROW
              })}
              nameWidth={width < NAMED ? 0 : width - 70}
            />
          )}
        </BoardPlot>
        <div className='max-md:invisible'>
          <PastSums lines={lines} rounds={rounds} offset={offset} uncounted={uncounted} />
        </div>
      </div>
    </div>
  );
});

function AxisLegend({ height, narrow }: { readonly height: number; readonly narrow: boolean }) {
  const words = narrow ? ['넣었으면', '낙찰인', '자리'] : ['넣었으면', '낙찰인 자리'];
  return (
    <g className='fill-ink-3 text-table'>
      <rect x={11} y={height - 46} width={14} height={13} rx={3} className='fill-plot-room' />
      {words.map((word, index) => (
        <text key={word} x={31} y={height - 35 - (words.length - 1 - index) * 15}>
          {word}
        </text>
      ))}
      <circle
        cx={18}
        cy={height - 14}
        r={5.5}
        strokeWidth={2.5}
        className='fill-panel stroke-plot-floor'
      />
      <text x={31} y={height - 9}>
        하한미달
      </text>
    </g>
  );
}
