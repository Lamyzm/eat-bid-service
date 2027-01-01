/**
 * @module 책임: 전체 기간의 그림을 그린다 — 공고마다 하한부터 낙찰까지의 막대, 낙찰과 내 사업장의 점, 해마다의 가운데 값, 지금 연 공고와 고른 공고의 표시. 짚거나 누르면
 * 가장 가까운 공고를 고른다.
 */
'use client';

import { memo, useCallback, useEffect, useMemo, useRef, type MouseEvent } from 'react';

import {
  BoardPlot,
  type PlotBox
} from '@/app/(workspace)/auctions/[auctionId]/_components/board-plot';
import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';

import { PAST_PLOT_HEIGHT } from '../utils/past-scale';
import { OPEN_NOTICE } from '../utils/round-head';
import type { WholeHistory, WholeRound } from '../utils/whole-history';
import type { WholeLine } from '../utils/whole-lines';
import {
  nearestPoint,
  wholePlot,
  wholeScale,
  xOf,
  type WholePlot,
  type WholePoint,
  type WholeRange
} from '../utils/whole-plot';
import { wholeTags } from '../utils/whole-tags';
import { PastGrid } from './past-plot';

export interface WholePicture {
  readonly history: WholeHistory;
  readonly lines: readonly WholeLine[];
  readonly range: WholeRange;
  /** 짚었거나 고른 공고다. */
  readonly active: WholeRound | undefined;
  /** 그 공고의 낙찰 업체다. 모르면 null이다. */
  readonly winner: string | null;
  /** 지금 연 공고다. */
  readonly openId: string;
}

/** 지금 그려진 공고의 자리와 그림의 배율이다. 포인터가 짚은 공고를 찾을 때 읽는다. */
interface DrawnPoints {
  readonly points: readonly WholePoint[];
  readonly unit: number;
}

export function WholeCanvas({
  picture,
  onHover,
  onPick
}: {
  readonly picture: WholePicture;
  readonly onHover: (auctionId: string | null) => void;
  readonly onPick: (auctionId: string) => void;
}) {
  const drawn = useRef<DrawnPoints | null>(null);
  const keep = useCallback((next: DrawnPoints) => {
    drawn.current = next;
  }, []);
  const roundAt = (event: MouseEvent<SVGSVGElement>) => {
    if (drawn.current === null) return null;
    const { points, unit } = drawn.current;
    const box = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - box.left) / unit;
    return nearestPoint(points, x, (event.clientY - box.top) / unit)?.round.auctionId ?? null;
  };
  return (
    <BoardPlot
      label={`이 학교 공고 ${formatCount(picture.history.rounds.length)}의 낙찰값과 하한, 내 사업장이 넣은 값. 해마다의 숫자는 아래 표에 있어요`}
      minHeight={PAST_PLOT_HEIGHT}
      svgProps={{
        onPointerMove: (event) => {
          if (event.pointerType !== 'touch') onHover(roundAt(event));
        },
        onPointerLeave: () => onHover(null),
        onClick: (event) => {
          // 바깥 틀은 누른 해의 마지막 공고를 고른다.
          event.stopPropagation();
          const id = roundAt(event);
          if (id !== null) onPick(id);
        }
      }}
    >
      {(box) => <Drawing {...box} picture={picture} onDrawn={keep} />}
    </BoardPlot>
  );
}

function Drawing({
  width,
  height,
  unit,
  picture: { history, lines, range, active, winner, openId },
  onDrawn
}: PlotBox & {
  readonly picture: WholePicture;
  readonly onDrawn: (drawn: DrawnPoints) => void;
}) {
  const scale = useMemo(() => wholeScale(range, height), [range, height]);
  // 짚은 공고는 넣지 않는다. 마우스가 지날 때마다 수백 건의 길을 다시 만들지 않는다.
  const plot = useMemo(
    () => wholePlot({ history, lines, scale, width }),
    [history, lines, scale, width]
  );
  const { points } = plot;
  useEffect(() => onDrawn({ points, unit }), [onDrawn, points, unit]);
  const open = points.find(({ round }) => round.auctionId === openId);
  const tags = wholeTags({ round: active, winner, lines, scale, height });
  const at = active === undefined ? null : xOf(active, width, history.years.length);
  return (
    <>
      <PastGrid ticks={scale.ticks} width={width} zero={range.offset} />
      {open === undefined ? null : <OpenMark x={open.x} width={width} height={height} />}
      {at === null || active?.auctionId === openId ? null : (
        <path d={`M${at} 0V${height}`} className='stroke-ink-3' strokeWidth={1} />
      )}
      <WholeMarks plot={plot} />
      {at === null
        ? null
        : tags.map(({ key, look, from }) => (
            <g key={key}>
              <path
                d={`M${at + 6} ${from}H${width}`}
                className={cn('fill-none', look.stroke)}
                strokeWidth={1.5}
                strokeDasharray='3 4'
              />
              <circle
                cx={at}
                cy={from}
                r={5}
                strokeWidth={2}
                className={cn(look.fill, 'stroke-panel')}
              />
            </g>
          ))}
    </>
  );
}

const OWN_LARGER = 1.5;

const WholeMarks = memo(function WholeMarks({ plot }: { readonly plot: WholePlot }) {
  const { bar, dot, rooms, floors, middles, marks } = plot;
  return (
    <g className='fill-none' strokeLinecap='round'>
      <path d={rooms} className='stroke-plot-room' strokeWidth={bar} strokeLinecap='butt' />
      <path d={floors} className='stroke-plot-floor' strokeWidth={2} />
      {marks.map(({ key, look, dots, beyond }) => (
        <g key={key}>
          {/* 내 점은 낙찰 점과 겹쳐도 가려지지 않게 흰 테를 두르고 한 단 크게 선다. */}
          {key === 'won' ? null : (
            <path d={dots} className='stroke-panel' strokeWidth={dot + OWN_LARGER + 2.5} />
          )}
          <path
            d={dots}
            className={look.stroke}
            strokeWidth={key === 'won' ? dot : dot + OWN_LARGER}
          />
          <path d={beyond} className={look.fill} />
        </g>
      ))}
      <path d={middles} className='stroke-ink-1' strokeWidth={2.5} />
    </g>
  );
});

/** 지금 연 공고의 자리다. 다른 공고를 골라도 남는다. */
function OpenMark({
  x,
  width,
  height
}: {
  readonly x: number;
  readonly width: number;
  readonly height: number;
}) {
  return (
    <g>
      <path
        d={`M${x} 17V${height}`}
        className='stroke-brand'
        strokeWidth={1.5}
        strokeDasharray='2 3'
      />
      <text
        x={Math.max(24, Math.min(width - 24, x))}
        y={12}
        textAnchor='middle'
        paintOrder='stroke'
        strokeWidth={4}
        className='fill-brand-strong stroke-panel text-table font-bold'
      >
        {OPEN_NOTICE}
      </text>
    </g>
  );
}
