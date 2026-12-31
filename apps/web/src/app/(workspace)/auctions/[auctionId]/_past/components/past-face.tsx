/** @module 책임: 지난 낙찰 칸의 기본 모습 — 가장 최근 낙찰값과 하한과의 차이, 최근 공고들의 그림 — 을 그린다. 폭이 좁으면 보이는 공고 수와 값표의 이름을 줄인다. */
'use client';

import { MergedName } from '@/entities/value-method/components/merged-name';
import { cn } from '@/shared/lib/cn';
import { formatValuePercent } from '@/shared/lib/number-format';
import {
  LegendMark,
  TileCaption,
  TileFigure,
  TileLegend,
  TileNumber
} from '@/shared/ui/expand-board/tile-face';

import { BoardPlot } from '@/app/(workspace)/auctions/[auctionId]/_components/board-plot';
import type { EatbidValues } from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';
import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';
import { swatchShape } from '@/app/(workspace)/auctions/[auctionId]/_utils/plot-look';
import { gapOf, gapSize, rateDigits } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { crowdPath } from '../utils/past-crowd';
import { pastPlot } from '../utils/past-plot';
import { pastScale } from '../utils/past-scale';
import { faceSeries, seenSeries, type PastSeries } from '../utils/past-series';
import { pastTags } from '../utils/past-tags';
import { PastAxis, PastPlotLayers, PastTags } from './past-plot';

const MOST = 12;
/** 달마다의 낙찰값(`88.619`)이 이웃과 떨어져 읽히는 열의 폭이다. 이만큼 못 서면 오래된 공고부터 뺀다. */
const COLUMN = 50;
/** 좁은 칸은 열도 좁아 `12월 90%`가 이웃한 달에 닿는다. */
const COLUMN_NARROW = 60;
const NARROW = 560;
/** 그림 아래 달과 낙찰값 두 줄의 높이다. */
const FOOT = 46;
/** 값표 위에 그 공고의 날짜를 적는 높이다. */
const TAG_DATE = 20;
/** 첫 값표의 가운데에서 날짜 글자 밑줄까지의 거리다. */
const DATE_RISE = 17;

export function PastFace({
  rounds,
  standing,
  values
}: {
  readonly rounds: readonly Round[];
  readonly standing: OwnBusiness | null;
  readonly values: EatbidValues;
}) {
  const awarded = rounds.filter(({ win }) => win !== null);
  const last = awarded.at(-1);
  if (last === undefined || last.win === null)
    return (
      <>
        <TileNumber size='fact'>
          <span aria-hidden>–</span>
          <span className='sr-only'>아직 없음</span>
        </TileNumber>
        <TileCaption>이 학교에는 아직 낙찰이 난 공고가 없어요</TileCaption>
      </>
    );
  const recent = awarded.slice(-MOST);
  const series = faceSeries(recent, standing, values);
  // 사업장을 바꾸면 이름의 길이와 추천 줄의 수가 달라진다. 늘 같은 이름을 앞에 세워 범례가 옆으로 밀리지 않게 한다.
  const won = series.filter(({ key }) => key === 'won');
  const others = series.filter(({ key }) => key !== 'won');
  return (
    <>
      <TileNumber size='fact'>{formatValuePercent(last.win.rate.text)}</TileNumber>
      <TileCaption>
        {last.monthDay} {last.win.name} 낙찰
        {last.floor === null
          ? null
          : `, 하한보다 ${gapSize(gapOf(last.win.rate, last.floor))} 높은 값`}
      </TileCaption>
      <TileLegend place='head'>
        <SeriesMarks series={won} />
        <LegendMark className='bg-plot-room'>넣었으면 낙찰인 자리</LegendMark>
        <LegendMark className='rounded-full border-2 border-plot-floor bg-panel'>
          하한미달
        </LegendMark>
        <SeriesMarks key={standing?.businessId} series={others} />
      </TileLegend>
      <TileFigure>
        <BoardPlot label='이 학교 최근 공고의 낙찰값, 하한, 참여 업체 값'>
          {({ width, height }) => (
            <FacePlot width={width} height={height} recent={recent} told={series} />
          )}
        </BoardPlot>
      </TileFigure>
    </>
  );
}

function SeriesMarks({ series }: { readonly series: readonly PastSeries[] }) {
  return series.map(({ key, name, method = null, look }) => (
    <LegendMark key={key} className={cn(look.swatch, swatchShape(look))}>
      <MergedName name={name} sole={method} />
    </LegendMark>
  ));
}

function FacePlot({
  width,
  height,
  recent,
  told
}: {
  readonly width: number;
  readonly height: number;
  readonly recent: readonly Round[];
  /** 범례와 같은 줄이다. */
  readonly told: readonly PastSeries[];
}) {
  const narrow = width < NARROW;
  const left = narrow ? 0 : 46;
  const right = narrow ? 70 : 150;
  const inner = { width: width - left - right, height: Math.max(20, height - FOOT) };
  const rounds = recent.slice(
    -Math.max(3, Math.floor(inner.width / (narrow ? COLUMN_NARROW : COLUMN)))
  );
  const active = rounds.length - 1;
  const series = seenSeries(told, rounds);
  const scale = pastScale({ rounds, basis: recent, height: inner.height, told: series });
  const plot = pastPlot({
    width: inner.width,
    scale,
    rounds,
    basis: recent,
    series
  });
  const last = rounds[active];
  const tags = pastTags({
    scale,
    round: last,
    series,
    floor: true,
    room: height,
    top: TAG_DATE
  });
  const [first] = tags;
  return (
    <>
      {narrow ? null : <PastAxis ticks={scale.ticks} x={left - 8} ink='fill-tile-sub' />}
      <g transform={`translate(${left} 0)`}>
        <PastPlotLayers
          plot={plot}
          ticks={scale.ticks}
          {...inner}
          active={active}
          band='fill-plot-focus'
          under={
            <path
              d={crowdPath(rounds, plot.column, scale)}
              className='fill-none stroke-plot-haze'
              strokeWidth={4}
              strokeLinecap='round'
            />
          }
        />
        {plot.columns.map(({ round, x, note }) => (
          <g key={round.auctionId} textAnchor='middle' className='text-table tabular-nums'>
            <text x={x} y={height - 26} className='fill-tile-sub font-medium'>
              {round.month}월{note === null ? null : ` ${note}`}
            </text>
            <text x={x} y={height - 7} className='fill-plot-won-ink font-bold'>
              {round.win === null ? null : rateDigits(round.win.rate)}
            </text>
          </g>
        ))}
      </g>
      <g transform={`translate(${width - right} 0)`}>
        {last === undefined || first === undefined ? null : (
          <text
            data-slot='past-tag-date'
            x={8}
            y={first.at - DATE_RISE}
            className='fill-tile-sub text-table font-semibold tabular-nums'
          >
            {last.monthDay}
          </text>
        )}
        <PastTags tags={tags} nameWidth={narrow ? 0 : right - 70} />
      </g>
    </>
  );
}
