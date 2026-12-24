/**
 * @module 책임: 펼친 지난 낙찰의 흰 판 — 왼쪽 축과 줄 이름, 가운데 그림과 표, 오른쪽 값표와 요약 — 을 한 높이로 세운다. 공고가 많으면 가운데만 옆으로 넘어가고, 고른
 * 공고의 띠가 그림과 표를 함께 덮는다. 공고는 마우스로 짚거나 방향키로 고른다.
 */
'use client';

import { useId, useLayoutEffect, useRef, type CSSProperties, type MouseEvent } from 'react';

import { Slider } from '@/shared/ui/slider';

import { BoardPlot } from '@/app/(workspace)/auctions/[auctionId]/_components/board-plot';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { pastScale } from '../utils/past-scale';
import { pastTags } from '../utils/past-tags';
import { spokenRound } from '../utils/round-head';
import { PastCanvas, type PastPicture } from './past-canvas';
import { PastLineNames } from './past-line-names';
import { PastAxis, PastTags } from './past-plot';
import { PastSums } from './past-sums';
import { PastTable } from './past-table';

const HEAD = { time: '2.5rem', items: '3.5rem', compare: '2.75rem' } as const;
/** 이보다 좁은 값표에는 이름 없이 값만 선다. */
const NAMED = 100;

export function PastStage({
  picture,
  items,
  nameOf,
  onHover,
  onPick,
  onShow,
  onFirm
}: {
  readonly picture: PastPicture;
  /** 표 머리에 품목을 적는가다. */
  readonly items: boolean;
  readonly nameOf: (round: Round, party: string) => string;
  readonly onHover: (auctionId: string | null) => void;
  readonly onPick: (auctionId: string) => void;
  readonly onShow: (key: string, on: boolean) => void;
  readonly onFirm: (party: string, name: string) => void;
}) {
  const { rounds, lines, active, compare, offset } = picture;
  const label = useId();
  const scroller = useRef<HTMLDivElement>(null);
  const stand = `${compare}${rounds.map(({ auctionId }) => auctionId).join(',')}`;
  // 최근 공고가 오른쪽 끝이다. 보는 공고가 바뀌면 그 끝에서 다시 시작한다.
  useLayoutEffect(() => {
    const view = scroller.current;
    if (view !== null && stand !== '') view.scrollLeft = view.scrollWidth;
  }, [stand]);

  const roundAt = (event: MouseEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const index = Math.floor(((event.clientX - box.left) / box.width) * rounds.length);
    return rounds[Math.max(0, Math.min(rounds.length - 1, index))]?.auctionId ?? null;
  };
  const step = (index: number) => {
    const round = rounds[Math.max(0, Math.min(rounds.length - 1, index))];
    if (round === undefined) return;
    onPick(round.auctionId);
    const view = scroller.current;
    if (view === null) return;
    const column = view.scrollWidth / rounds.length;
    const left = index * column;
    if (left < view.scrollLeft) view.scrollLeft = left;
    const over = left + column - view.scrollLeft - view.getBoundingClientRect().width;
    if (over > 0) view.scrollLeft += over;
  };
  const current = rounds[active];
  const read = lines.filter(({ kind, on }) => kind === 'value' && on);
  const floor = lines.some(({ kind, on }) => kind === 'floor' && on);
  const scaleOf = (height: number) => pastScale({ rounds, height, offset, wide: compare });

  return (
    <div
      data-slot='past-stage'
      style={
        { '--past-head': compare ? HEAD.compare : items ? HEAD.items : HEAD.time } as CSSProperties
      }
    >
      <div className='flex min-w-0 flex-col'>
        <BoardPlot label={offset ? '하한과 차이 눈금' : '낙찰률 눈금'} minHeight={190}>
          {({ width, height }) => (
            <>
              <PastAxis ticks={scaleOf(height).ticks} x={width - 8} ink='fill-ink-3' />
              {width < NAMED + 10 ? null : <AxisLegend height={height} />}
            </>
          )}
        </BoardPlot>
        <PastLineNames lines={lines} onShow={onShow} onRemove={onFirm} />
      </div>
      <div className='relative flex min-w-0 flex-col has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-brand'>
        <span id={label} className='sr-only'>
          공고 고르기
        </span>
        {/* 방향키와 초점은 공식 Slider가 맡고, 마우스는 아래 그림과 표가 받는다. */}
        <Slider
          aria-labelledby={label}
          value={[active + 1]}
          min={1}
          max={Math.max(2, rounds.length)}
          onValueChange={(next) => step((typeof next === 'number' ? next : (next[0] ?? 1)) - 1)}
          className='pointer-events-none absolute inset-x-0 top-0 w-auto opacity-0 data-horizontal:w-auto'
        />
        <span aria-live='polite' className='sr-only'>
          {current === undefined ? null : spokenRound(current)}
        </span>
        <div
          ref={scroller}
          data-slot='past-scroller'
          className='flex min-h-0 flex-1 overflow-x-auto'
        >
          {/* oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- 자판으로는 위 Slider가 같은 공고를 고른다. */}
          <div
            className='relative flex flex-1 cursor-pointer flex-col'
            style={{ minWidth: `${rounds.length * (compare ? 7 : 2.75)}rem` }}
            onPointerMove={(event) => {
              if (event.pointerType !== 'touch') onHover(roundAt(event));
            }}
            onPointerLeave={() => onHover(null)}
            onClick={(event) => {
              const found = roundAt(event);
              if (found !== null) onPick(found);
            }}
          >
            <div
              aria-hidden
              className='pointer-events-none absolute inset-y-0 rounded-row bg-plot-picked'
              style={{
                left: `${(active / rounds.length) * 100}%`,
                width: `${100 / rounds.length}%`
              }}
            />
            <PastCanvas picture={picture} nameOf={nameOf} onFirm={onFirm} />
            <PastTable
              rounds={rounds}
              lines={lines}
              compare={compare}
              items={items}
              offset={offset}
            />
          </div>
        </div>
      </div>
      <div className='flex min-w-0 flex-col'>
        <BoardPlot label='고른 공고의 값' minHeight={190}>
          {({ width, height }) => (
            <PastTags
              tags={pastTags({ scale: scaleOf(height), round: current, series: read, floor })}
              nameWidth={width < NAMED ? 0 : width - 70}
            />
          )}
        </BoardPlot>
        <div className='max-md:invisible'>
          <PastSums lines={lines} rounds={rounds} offset={offset} />
        </div>
      </div>
    </div>
  );
}

function AxisLegend({ height }: { readonly height: number }) {
  return (
    <g className='fill-ink-3 text-table'>
      <rect x={11} y={height - 46} width={14} height={13} rx={3} className='fill-plot-room' />
      <text x={31} y={height - 35}>
        낙찰 자리
      </text>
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
