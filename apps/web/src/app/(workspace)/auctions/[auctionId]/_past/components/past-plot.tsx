/** @module 책임: 지난 낙찰 그림의 층 — 눈금선, 고른 공고의 띠, 넣었으면 낙찰인 자리, 선과 점, 세로축 글, 오른쪽 값표 — 을 그린다. 참여 업체의 점은 부르는 쪽이 넣는다. */
import { memo, type ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';

import { PlotMark } from '@/app/(workspace)/auctions/[auctionId]/_components/plot-mark';
import { clipName } from '@/app/(workspace)/auctions/[auctionId]/_utils/label-width';
import type { PastPlot } from '../utils/past-plot';
import type { PastScale } from '../utils/past-scale';
import type { PastTag } from '../utils/past-tags';

type Ticks = PastScale['ticks'];

/** 접힌 칸과 보고서의 그림이다. 펼친 칸은 아래 층들을 직접 세운다. */
export function PastPlotLayers({
  plot,
  ticks,
  width,
  height,
  active,
  banded,
  under
}: {
  readonly plot: PastPlot;
  readonly ticks: Ticks;
  readonly width: number;
  readonly height: number;
  readonly active: number;
  /** 값표가 말하는 열에 띠를 깐다. */
  readonly banded: boolean;
  /** 낙찰 자리 아래에 까는 층이다. */
  readonly under: ReactNode;
}) {
  const { column } = plot;
  const focus = plot.columns[active];
  return (
    <>
      <PastGrid ticks={ticks} width={width} zero={false} />
      {focus === undefined || !banded ? null : (
        <rect
          data-slot='past-band'
          x={focus.x - column / 2 + 1}
          y={0}
          width={Math.max(0, column - 2)}
          height={height}
          rx={10}
          className='fill-plot-focus'
        />
      )}
      {under}
      <PastRooms plot={plot} />
      <PastJoins plot={plot} />
      <PastLeads plot={plot} active={active} />
      <PastMarks plot={plot} />
    </>
  );
}

export const PastGrid = memo(function PastGrid({
  ticks,
  width,
  zero
}: {
  readonly ticks: Ticks;
  readonly width: number;
  /** 0이 하한인 축이면 그 눈금선을 진하게 긋는다. */
  readonly zero: boolean;
}) {
  return ticks.map(({ value, y }) => (
    <path
      key={value}
      d={`M0 ${y}H${width}`}
      className={zero && value === 0 ? 'stroke-plot-floor' : 'stroke-plot-grid'}
    />
  ));
});

/** 공고마다 넣었으면 낙찰인 자리와 하한이다. */
export const PastRooms = memo(function PastRooms({ plot }: { readonly plot: PastPlot }) {
  const { bar, columns } = plot;
  return (
    <>
      {columns.map(({ round, x, room, floorY }) => (
        <g key={round.auctionId}>
          {room === null ? null : (
            <rect
              x={x - bar / 2}
              y={room.top}
              width={bar}
              height={room.height}
              rx={3}
              className='fill-plot-room'
            />
          )}
          {floorY === null ? null : (
            <path
              d={`M${x - bar / 2} ${floorY + 1}h${bar}`}
              className='stroke-plot-floor'
              strokeWidth={3}
              strokeLinecap='round'
            />
          )}
        </g>
      ))}
    </>
  );
});

export const PastJoins = memo(function PastJoins({ plot }: { readonly plot: PastPlot }) {
  return plot.lines.map(({ key, look, d, gap }) => (
    <path
      key={key}
      d={d}
      className={cn('fill-none', look.stroke)}
      strokeWidth={2.5}
      strokeLinecap='round'
      strokeDasharray={gap ? '1 7' : undefined}
    />
  ));
});

export function PastLeads({ plot, active }: { readonly plot: PastPlot; readonly active: number }) {
  return plot
    .leadsOf(active)
    .map(({ key, look, d }) => (
      <path
        key={key}
        d={d}
        className={cn('fill-none', look.stroke)}
        strokeWidth={1.5}
        strokeDasharray='3 4'
      />
    ));
}

/** 값의 점과, 축 밖이면 그쪽을 가리키는 세모와 숫자다. */
export const PastMarks = memo(function PastMarks({ plot }: { readonly plot: PastPlot }) {
  return (
    <>
      {plot.marks.map(({ key, look, x, y, low, beyond }) =>
        beyond === null ? (
          <PlotMark key={key} look={look} x={x} y={y} low={low} radius={plot.radius} />
        ) : (
          <path
            key={key}
            d={`M${x - 6} ${y}h12l-6 ${beyond === 'up' ? -9 : 9}z`}
            className={look.fill}
          />
        )
      )}
      {plot.beyond.map(({ key, look, x, y, text }) => (
        <text
          key={key}
          x={x}
          y={y}
          textAnchor='middle'
          className={cn('text-table font-bold tabular-nums', look.ink)}
        >
          {text}
        </text>
      ))}
    </>
  );
});

export function PastAxis({
  ticks,
  x,
  ink
}: {
  readonly ticks: Ticks;
  readonly x: number;
  /** 접힌 칸은 칸 색 위, 펼친 칸은 흰 판 위에 선다. */
  readonly ink: 'fill-tile-sub' | 'fill-ink-3';
}) {
  return ticks.map(({ value, y, text }) => (
    <text
      key={value}
      x={x}
      y={y + 4.5}
      textAnchor='end'
      className={cn('text-table font-medium tabular-nums', ink)}
    >
      {text}
    </text>
  ));
}

/** 이름표의 어림 폭은 14px 굵은 글자를 넉넉히 잡은 것이다. 값표 이름은 13px이라 같은 자리에 이만큼 더 든다(다섯 글자 실제 폭 56px, 어림 68px). */
const TAG_LETTER = 1.22;

/** 고른 공고의 값을 그림 오른쪽에 숫자로 적는다. 이름 자리가 0이면 값만 선다. */
export function PastTags({
  tags,
  nameWidth
}: {
  readonly tags: readonly PastTag[];
  readonly nameWidth: number;
}) {
  return tags.map(({ key, look, text, name, from, at }) => (
    <g key={key}>
      <path d={`M0 ${from}L8 ${at}`} className={cn('fill-none', look.stroke)} strokeWidth={1.5} />
      <rect x={8} y={at - 10.5} width={56} height={21} rx={6} className={look.tag} />
      <text
        x={36}
        y={at + 4.5}
        textAnchor='middle'
        className={cn('text-table font-bold tabular-nums', look.tagText)}
      >
        {text}
      </text>
      {nameWidth < 24 ? null : (
        <text x={70} y={at + 4.5} className='fill-ink-1 text-table font-semibold'>
          {clipName(name, nameWidth * TAG_LETTER)}
        </text>
      )}
    </g>
  ));
}
