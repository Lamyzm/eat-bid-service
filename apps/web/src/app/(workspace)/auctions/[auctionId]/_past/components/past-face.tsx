/**
 * @module 책임: 지난 낙찰 칸의 기본 모습 — 이 공고나 가장 최근 낙찰값과 하한과의 차이, 그 앞뒤 공고들의 그림과 켜고 끄는 범례 — 을 그린다. 명단이 나오기 전이면 맨
 * 오른쪽에 `이번` 열이 선다. 폭이 좁으면 보이는 공고 수와 값표의 이름을 줄인다.
 */
'use client';

import { cn } from '@/shared/lib/cn';
import { formatValuePercent } from '@/shared/lib/number-format';
import {
  LegendMark,
  LegendToggle,
  LegendToggles,
  TileCaption,
  TileFigure,
  TileLegend,
  TileNumber
} from '@/shared/ui/expand-board/tile-face';

import { BoardPlot } from '@/app/(workspace)/auctions/[auctionId]/_components/board-plot';
import type { EatbidValues } from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';
import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';
import { LOOKS, swatchShape } from '@/app/(workspace)/auctions/[auctionId]/_utils/plot-look';
import { gapOf, gapSize, rateDigits } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import { recentDay, type Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { yearBasis } from '@/app/(workspace)/auctions/[auctionId]/_utils/rounds-window';
import { drawNow, nowSpan, type NowColumn } from '../utils/now-column';
import { crowdPath } from '../utils/past-crowd';
import { pastPlot } from '../utils/past-plot';
import { pastScale } from '../utils/past-scale';
import { faceSeries, seenSeries, type PastSeries } from '../utils/past-series';
import { nowTags, pastTags } from '../utils/past-tags';
import {
  faceRounds,
  lineShown,
  roundsAround,
  shownIndexOf,
  type PastView
} from '../utils/past-view';
import { OPEN_NOTICE } from '../utils/round-head';
import { NowMarks } from './now-marks';
import { PastAxis, PastPlotLayers, PastTags } from './past-plot';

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
  openId,
  openedAt,
  asOf,
  standing,
  values,
  isReading,
  now,
  shown,
  onShow
}: {
  readonly rounds: readonly Round[];
  /** 지금 연 공고와 그 개찰 시각이다. */
  readonly openId: string;
  readonly openedAt: string | null;
  readonly asOf: string;
  readonly standing: OwnBusiness | null;
  readonly values: EatbidValues;
  /** 고른 사업장의 값을 아직 읽는 중이다. */
  readonly isReading: boolean;
  /** 명단이 나온 공고는 지난 공고 가운데 하나라 null이다. */
  readonly now: NowColumn | null;
  /** 펼친 칸과 함께 쓰는 켠 줄이다. */
  readonly shown: PastView['shown'];
  readonly onShow: (key: string, on: boolean) => void;
}) {
  const recent = faceRounds(rounds, openedAt);
  const last = recent[shownIndexOf(recent, [openId], openedAt)];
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
  const series = faceSeries(recent, standing, values, { now, isReading });
  const isOn = (key: string) => lineShown(shown, key, true);
  return (
    <>
      <TileNumber size='fact'>{formatValuePercent(last.win.rate.text)}</TileNumber>
      <TileCaption>
        {recentDay(last, yearBasis(rounds, openedAt, asOf))} {last.win.name} 낙찰
        {last.floor === null
          ? null
          : `, 하한보다 ${gapSize(gapOf(last.win.rate, last.floor))} 높은 값`}
      </TileCaption>
      <TileLegend place='head'>
        <LegendMark className={cn(LOOKS.won.swatch, swatchShape(LOOKS.won))}>실제 낙찰</LegendMark>
        <LegendMark className='bg-plot-room'>넣었으면 낙찰인 자리</LegendMark>
        <LegendMark className='rounded-full border-2 border-plot-floor bg-panel'>
          하한미달
        </LegendMark>
        <LegendToggles>
          <LineToggles series={series} isOn={isOn} onShow={onShow} />
        </LegendToggles>
      </TileLegend>
      <TileFigure>
        <BoardPlot label='이 학교 공고의 낙찰값, 하한, 참여 업체 값'>
          {({ width, height }) => (
            <FacePlot
              width={width}
              height={height}
              recent={recent}
              openId={openId}
              openedAt={openedAt}
              all={series}
              now={now}
              isOn={isOn}
            />
          )}
        </BoardPlot>
      </TileFigure>
    </>
  );
}

/** 이름의 길이가 늘 같은 추천을 앞에 세운다. 사업장을 바꿔도 앞의 범례가 옆으로 밀리지 않는다. */
function LineToggles({
  series,
  isOn,
  onShow
}: {
  readonly series: readonly PastSeries[];
  readonly isOn: (key: string) => boolean;
  readonly onShow: (key: string, on: boolean) => void;
}) {
  return ['eatbid', 'mine'].flatMap((wanted) =>
    series
      .filter(({ key }) => key === wanted)
      .map(({ key, name, look }) => (
        <LegendToggle
          key={key}
          className={cn(look.swatch, swatchShape(look))}
          pressed={isOn(key)}
          onPressedChange={(on) => onShow(key, on)}
        >
          {name}
        </LegendToggle>
      ))
  );
}

function FacePlot({
  width,
  height,
  recent,
  openId,
  openedAt,
  all,
  now,
  isOn
}: {
  readonly width: number;
  readonly height: number;
  readonly recent: readonly Round[];
  readonly openId: string;
  readonly openedAt: string | null;
  /** 범례에 선 줄이다. 끈 줄도 들어 있다. */
  readonly all: readonly PastSeries[];
  readonly now: NowColumn | null;
  readonly isOn: (key: string) => boolean;
}) {
  const narrow = width < NARROW;
  const left = narrow ? 0 : 46;
  const right = narrow ? 70 : 150;
  const inner = { width: width - left - right, height: Math.max(20, height - FOOT) };
  const room = Math.max(3, Math.floor(inner.width / (narrow ? COLUMN_NARROW : COLUMN)));
  const rounds = roundsAround(recent, openedAt, now === null ? room : Math.max(2, room - 1));
  // 줄을 꺼도 축은 그대로여야 점이 오르내리지 않는다. 축은 모든 줄로 셈하고 그림에는 켠 줄만 선다.
  // 접힌 칸에는 다른 사업장의 줄이 없어 그 점은 늘 선다.
  const drawn = now === null ? null : drawNow(now, { isOn, isOwnOn: () => true });
  // 이번 열이 있으면 값표는 이번 값을 말하고, 지난 공고에는 띠를 두지 않는다.
  const active = now === null ? shownIndexOf(rounds, [openId], openedAt) : -1;
  const seen = seenSeries(all, rounds);
  const series = seen.filter(({ key }) => isOn(key));
  const scale = pastScale({
    rounds,
    basis: recent,
    height: inner.height,
    told: seen,
    also: now === null ? [] : nowSpan(now)
  });
  const past = (inner.width * rounds.length) / (rounds.length + (now === null ? 0 : 1));
  const plot = pastPlot({
    width: past,
    scale,
    rounds,
    basis: recent,
    series
  });
  const last = rounds[active];
  const place = { room: height, top: TAG_DATE };
  const tags =
    drawn === null
      ? pastTags({ scale, round: last, series, floor: true, ...place })
      : nowTags({ scale, now: drawn, ...place });
  const [first] = tags;
  const day = now === null ? last?.monthDay : now.monthDay;
  return (
    <>
      {narrow ? null : <PastAxis ticks={scale.ticks} x={left - 8} ink='fill-tile-sub' />}
      <g transform={`translate(${left} 0)`}>
        <PastPlotLayers
          plot={plot}
          ticks={scale.ticks}
          width={past}
          height={inner.height}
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
            {round.auctionId === openId ? (
              <text x={x} y={height - 26} className='fill-ink-1 font-bold'>
                {OPEN_NOTICE}
              </text>
            ) : (
              <text x={x} y={height - 26} className='fill-tile-sub font-medium'>
                {round.month}월{note === null ? null : ` ${note}`}
              </text>
            )}
            <text x={x} y={height - 7} className='fill-plot-won-ink font-bold'>
              {round.win === null ? null : rateDigits(round.win.rate)}
            </text>
          </g>
        ))}
        {drawn === null ? null : (
          <g transform={`translate(${past} 0)`}>
            <rect
              x={1}
              width={Math.max(0, plot.column - 2)}
              height={inner.height}
              rx={10}
              className='fill-plot-focus'
            />
            <NowMarks
              now={drawn}
              scale={scale}
              column={plot.column}
              radius={plot.radius + 1.5}
              led
            />
            <g textAnchor='middle' className='text-table font-bold'>
              <text x={plot.column / 2} y={height - 26} className='fill-ink-1'>
                이번
              </text>
              <text x={plot.column / 2} y={height - 7} className='fill-tile-sub tabular-nums'>
                {now?.note}
              </text>
            </g>
          </g>
        )}
      </g>
      <g transform={`translate(${width - right} 0)`}>
        {day === undefined || first === undefined ? null : (
          <text
            data-slot='past-tag-date'
            x={8}
            y={first.at - DATE_RISE}
            className='fill-tile-sub text-table font-semibold tabular-nums'
          >
            {day}
          </text>
        )}
        <PastTags tags={tags} nameWidth={narrow ? 0 : right - 70} />
      </g>
    </>
  );
}
