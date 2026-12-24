/** @module 책임: 지난 낙찰 그림의 층 — 눈금선, 고른 공고의 띠, 넣었으면 낙찰인 자리, 선과 점, 세로축 글, 오른쪽 값표 — 을 그린다. 참여 업체의 점은 부르는 쪽이 넣는다. */
import type { ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';

import { PlotMark } from '@/app/(workspace)/auctions/[auctionId]/_components/plot-mark';
import { clipName } from '@/app/(workspace)/auctions/[auctionId]/_utils/label-width';
import type { PastPlot } from '../utils/past-plot';
import type { PastScale } from '../utils/past-scale';
import type { PastTag } from '../utils/past-tags';

type Ticks = PastScale['ticks'];

export function PastPlotLayers({
  plot,
  ticks,
  width,
  height,
  active,
  band,
  zero = false,
  told = false,
  under,
  over
}: {
  readonly plot: PastPlot;
  readonly ticks: Ticks;
  readonly width: number;
  readonly height: number;
  readonly active: number;
  /** 고른 공고의 띠 색이다. 펼친 칸은 그림과 표를 한 띠로 덮으므로 여기서 그리지 않는다. */
  readonly band: 'fill-plot-focus' | null;
  /** 0이 하한인 축이면 그 눈금선을 진하게 긋는다. */
  readonly zero?: boolean;
  /** 아래에 값 표가 없는 그림이다. 축 밖의 값을 세모 곁에 적는다. */
  readonly told?: boolean;
  /** 낙찰 자리 아래에 까는 층이다. */
  readonly under?: ReactNode;
  /** 낙찰 자리와 값의 점 사이에 서는 층이다. */
  readonly over?: ReactNode;
}) {
  const { column, bar, columns } = plot;
  const focus = columns[active];
  return (
    <>
      {ticks.map(({ value, y }) => (
        <path
          key={value}
          d={`M0 ${y}H${width}`}
          className={zero && value === 0 ? 'stroke-plot-floor' : 'stroke-plot-grid'}
        />
      ))}
      {focus === undefined || band === null ? null : (
        <rect
          x={focus.x - column / 2 + 1}
          y={0}
          width={Math.max(0, column - 2)}
          height={height}
          rx={10}
          className={band}
        />
      )}
      {under}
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
      {over}
      {plot.lines.map(({ key, look, d, gap }) => (
        <path
          key={key}
          d={d}
          className={cn('fill-none', look.stroke)}
          strokeWidth={2.5}
          strokeLinecap='round'
          strokeDasharray={gap ? '1 7' : undefined}
        />
      ))}
      {plot.leads.map(({ key, look, d }) => (
        <path
          key={key}
          d={d}
          className={cn('fill-none', look.stroke)}
          strokeWidth={1.5}
          strokeDasharray='3 4'
        />
      ))}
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
      {told
        ? plot.beyond.map(({ key, look, x, y, text }) => (
            <text
              key={key}
              x={x}
              y={y}
              textAnchor='middle'
              className={cn('text-table font-bold tabular-nums', look.ink)}
            >
              {text}
            </text>
          ))
        : null}
    </>
  );
}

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
