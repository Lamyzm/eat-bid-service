/**
 * @module 책임: 펼친 지난 낙찰의 흰 판 — 왼쪽 축과 줄 이름, 가운데 그림과 표, 오른쪽 값표와 요약 — 을 한 높이로 세운다.
 */
'use client';

import type { CSSProperties } from 'react';

import { BoardPlot } from '@/app/(workspace)/auctions/[auctionId]/_components/board-plot';
import { ColumnScroller } from '@/app/(workspace)/auctions/[auctionId]/_components/column-scroller';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { sumOf } from '../utils/past-cells';
import { spokenNow } from '../utils/now-column';
import { columnCount, drawnNow, pictureScale, type PastPicture } from '../utils/past-picture';
import { PAST_PLOT_HEIGHT } from '../utils/past-scale';
import { nowTags, pastTags } from '../utils/past-tags';
import { spokenRound } from '../utils/round-head';
import { PastCanvas } from './past-canvas';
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

export function PastStage({
  picture,
  openId,
  items,
  uncounted,
  nameOf,
  onHover,
  onPick,
  onShow,
  onFirm,
  onRemove
}: {
  readonly picture: PastPicture;
  /** 지금 연 공고다. */
  readonly openId: string;
  /** 표 머리에 품목을 적는가다. */
  readonly items: boolean;
  /** 명단을 다 읽지 못해 건수를 말할 수 없다. */
  readonly uncounted: boolean;
  readonly nameOf: (round: Round, party: string) => string;
  readonly onHover: (auctionId: string | null) => void;
  readonly onPick: (auctionId: string) => void;
  readonly onShow: (key: string, on: boolean) => void;
  readonly onFirm: (party: string, name: string) => void;
  /** 더한 업체를 뺀다. 같은 업체가 처음부터 있는 줄에도 서면 `onFirm`은 그 줄을 켜고 끌 뿐이라 따로 받는다. */
  readonly onRemove: (party: string, name: string) => void;
}) {
  const { rounds, now, lines, active, compare, offset } = picture;
  const current = rounds[active];
  const coming = active === rounds.length ? now : null;
  const read = lines.filter(({ kind, on }) => kind === 'value' && on);
  const floor = lines.some(({ kind, on }) => kind === 'floor' && on);
  const head = compare ? HEAD.compare : items ? HEAD.items : HEAD.time;
  const summed = lines.findIndex((line) => sumOf(line, rounds, offset) !== null);
  const scaleOf = (height: number) => pictureScale(picture, height);
  const idAt = (index: number) =>
    rounds[index]?.auctionId ?? (index === rounds.length ? (now?.auctionId ?? null) : null);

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
        <PastLineNames lines={lines} onShow={onShow} onRemove={onRemove} />
      </div>
      <ColumnScroller
        label='공고 고르기'
        count={columnCount(picture)}
        active={active}
        columnRem={compare ? 7 : 2.75}
        belowHead={`calc(var(--past-row) * ${lines.length})`}
        stand={`${compare}${now !== null}${rounds.map(({ auctionId }) => auctionId).join(',')}`}
        spoken={
          coming !== null ? spokenNow(coming) : current === undefined ? null : spokenRound(current)
        }
        onHover={(index) => onHover(index === null ? null : idAt(index))}
        onPick={(index) => {
          const id = idAt(index);
          if (id !== null) onPick(id);
        }}
      >
        <PastCanvas picture={picture} nameOf={nameOf} onFirm={onFirm} />
        <PastTable
          rounds={rounds}
          now={now}
          openId={openId}
          lines={lines}
          compare={compare}
          items={items}
          offset={offset}
        />
      </ColumnScroller>
      <div className='flex min-w-0 flex-col'>
        <BoardPlot label='고른 공고의 값' minHeight={PAST_PLOT_HEIGHT}>
          {({ width, height }) => {
            const at = { scale: scaleOf(height), room: height + head + Math.max(0, summed) * ROW };
            return (
              <PastTags
                tags={
                  coming === null
                    ? pastTags({ round: current, series: read, floor, ...at })
                    : nowTags({ now: drawnNow(coming, lines), ...at })
                }
                nameWidth={width < NAMED ? 0 : width - 70}
              />
            );
          }}
        </BoardPlot>
        <div className='max-md:invisible'>
          <PastSums lines={lines} rounds={rounds} offset={offset} uncounted={uncounted} />
        </div>
      </div>
    </div>
  );
}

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
