/**
 * @module 책임: 전체 기간 그림의 자리를 셈한다 — 세로축, 해마다 같은 폭의 가로축, 공고마다의 막대와 점, 짚은 자리에서 가까운 공고. 공고가 수천 건이어도 가볍게 그리도록 같은
 * 모양은 길(path) 하나로 모은다.
 */
import type { Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { PlotLook } from '@/app/(workspace)/auctions/[auctionId]/_utils/plot-look';
import { linearScale } from '@/shared/ui/plot/scale';

import { axisTicks, shiftOf, type AxisTick, type PastPlace } from './past-scale';
import { yearIndexOf, type WholeHistory, type WholeRound } from './whole-history';
import { middleGapOf, type WholeLine } from './whole-lines';

/** 그림 위에 `이 공고`를 적는 자리다. */
export const WHOLE_TOP = 24;
const BOTTOM = 12;
/** 유난히 높거나 낮은 값 몇 건이 축을 늘리면 나머지가 눌린다. 위아래 이 비율은 축 밖으로 보내 세모로 그린다. 내 값은 흩어진 폭이 넓어 더 많이 보낸다. */
const TRIM = 0.01;
const OWN_TRIM = 0.05;
/** 끝의 점이 축에 닿지 않게 더하는 폭(%p)이다. */
const ROOM = 0.1;
/** 해마다 열의 양옆에 비우는 비율이다. 1월과 12월의 점이 옆 해나 그림 끝에 걸리지 않는다. */
const YEAR_EDGE = 0.09;
/** 날짜가 먼 공고보다 높이가 먼 공고를 먼저 고른다. 세로 거리는 이만큼만 센다. */
const HEIGHT_WEIGHT = 0.25;

/** 세로축이 담는 값의 범위(%, 하한과의 차이면 %p)다. */
export interface WholeRange {
  readonly low: number;
  readonly high: number;
  readonly offset: boolean;
}

export interface WholeScale {
  readonly ticks: readonly AxisTick[];
  readonly offset: boolean;
  /** 하한을 모르는 공고는 하한과의 차이를 낼 수 없어 null이다. */
  readonly place: (rate: Rate, round: WholeRound) => PastPlace | null;
  /** 축의 수가 서는 자리다. */
  readonly at: (value: number) => PastPlace;
}

export interface WholePoint {
  readonly round: WholeRound;
  readonly x: number;
  readonly win: PastPlace | null;
}

export interface WholeMark {
  readonly key: string;
  readonly look: PlotLook;
  /** 둥근 끝의 길이 0인 선들이다. 선의 굵기가 점의 지름이다. */
  readonly dots: string;
  /** 축 밖의 값이 있는 쪽을 가리키는 세모들이다. */
  readonly beyond: string;
}

export interface WholePlot {
  readonly points: readonly WholePoint[];
  readonly bar: number;
  readonly dot: number;
  readonly rooms: string;
  readonly floors: string;
  /** 해마다의 가운데 값이다. 하한과의 차이를 볼 때만 있다. */
  readonly middles: string;
  /** 낙찰과 내 사업장의 점이다. 뒤의 것이 위에 서므로 낙찰이 마지막이다. */
  readonly marks: readonly WholeMark[];
}

/** 낙찰, 하한, 내 값이 서는 범위다. 줄을 끄고 켜도 축이 움직이지 않게 꺼진 줄의 값도 센다. */
export function wholeRange(
  rounds: readonly WholeRound[],
  lines: readonly Pick<WholeLine, 'bidsIn'>[],
  offset: boolean
): WholeRange {
  const school = spread(
    rounds.flatMap((round) => [
      shiftOf(round.win, round, offset),
      round.floor === null ? null : shiftOf(round.floor, round, offset)
    ]),
    TRIM
  );
  const own = spread(
    rounds.flatMap((round) =>
      lines.flatMap(({ bidsIn }) =>
        (bidsIn?.(round.auctionId) ?? []).map(({ rate }) => shiftOf(rate, round, offset))
      )
    ),
    OWN_TRIM
  );
  const low = Math.min(school.low, own.low);
  const high = Math.max(school.high, own.high);
  // 하한을 아는 공고가 하나도 없으면 하한과의 차이를 낼 값이 없다.
  return low > high ? { low: 0, high: 1, offset } : { low: low - ROOM, high: high + ROOM, offset };
}

/** 양끝의 `trim` 비율을 뺀 값의 범위다. 값이 없으면 범위를 넓히지 않는다. */
function spread(
  found: readonly (number | null)[],
  trim: number
): { readonly low: number; readonly high: number } {
  const values = found.filter((value) => value !== null).toSorted((left, right) => left - right);
  const last = values.length - 1;
  return {
    low: values[Math.round(last * trim)] ?? Number.POSITIVE_INFINITY,
    high: values[Math.round(last * (1 - trim))] ?? Number.NEGATIVE_INFINITY
  };
}

export function wholeScale({ low, high, offset }: WholeRange, height: number): WholeScale {
  const { toPixel } = linearScale(
    [high, low],
    [WHOLE_TOP, Math.max(WHOLE_TOP + 1, height - BOTTOM)]
  );
  const placed = (value: number): PastPlace => ({
    y: toPixel(between(low, value, high)),
    beyond: value > high ? 'up' : value < low ? 'down' : null
  });
  return {
    offset,
    ticks: axisTicks({ low, high, offset, toPixel, room: height - WHOLE_TOP - BOTTOM }),
    at: placed,
    place(rate, round) {
      const value = shiftOf(rate, round, offset);
      return value === null ? null : placed(value);
    }
  };
}

export function xOf({ spot }: Pick<WholeRound, 'spot'>, width: number, years: number): number {
  const year = Math.floor(spot);
  return ((year + YEAR_EDGE + (spot - year) * (1 - YEAR_EDGE * 2)) / years) * width;
}

export function wholePlot({
  history: { rounds, years },
  lines,
  scale,
  width
}: {
  readonly history: WholeHistory;
  readonly lines: readonly WholeLine[];
  readonly scale: WholeScale;
  readonly width: number;
}): WholePlot {
  const each = width / Math.max(1, rounds.length);
  const bar = between(2, each * 0.55, 9);
  const dot = between(4.5, each, 9);
  const points = rounds.map((round) => ({
    round,
    x: xOf(round, width, years.length),
    win: scale.place(round.win, round)
  }));
  const isOn = (key: WholeLine['key']) => lines.some((line) => line.key === key && line.on);
  const floorOf = (round: WholeRound) =>
    round.floor === null ? null : scale.place(round.floor, round);
  const drawn = (pick: (point: WholePoint) => string) => points.map(pick).join('');
  return {
    points,
    bar,
    dot,
    rooms: isOn('gap')
      ? drawn(({ round, x, win }) => {
          const floor = floorOf(round);
          return floor === null || win === null ? '' : `M${x} ${win.y}V${floor.y}`;
        })
      : '',
    floors: isOn('gap')
      ? drawn(({ round, x }) => {
          const floor = floorOf(round);
          return floor === null || floor.beyond !== null ? '' : `M${x - bar / 2} ${floor.y}h${bar}`;
        })
      : '',
    middles: scale.offset && isOn('gap') ? middlePath({ rounds, years }, scale, width) : '',
    marks: lines.toReversed().flatMap(({ key, look, on, bidsIn }): readonly WholeMark[] => {
      if (!on || (key !== 'won' && bidsIn === null)) return [];
      const placed = points.flatMap(({ round, x, win }) =>
        bidsIn === null
          ? win === null
            ? []
            : [{ x, ...win }]
          : bidsIn(round.auctionId).flatMap(({ rate }) => {
              const place = scale.place(rate, round);
              return place === null ? [] : [{ x, ...place }];
            })
      );
      return [
        {
          key,
          look,
          dots: placed.map(({ x, y, beyond }) => (beyond === null ? `M${x} ${y}h0` : '')).join(''),
          beyond: placed
            .map(({ x, y, beyond }) =>
              beyond === null ? '' : `M${x - 4} ${y}h8l-4 ${beyond === 'up' ? -6 : 6}z`
            )
            .join('')
        }
      ];
    })
  };
}

/** 표의 해마다 칸에 적은 가운데 값을 그 해의 폭만큼 긋는다. */
function middlePath(
  { rounds, years }: Pick<WholeHistory, 'rounds' | 'years'>,
  scale: WholeScale,
  width: number
): string {
  const column = width / years.length;
  return years
    .map((_, index) => {
      const middle = middleGapOf(rounds.filter((round) => yearIndexOf(round) === index));
      if (middle === null) return '';
      return `M${index * column + 4} ${scale.at(middle.at).y}H${(index + 1) * column - 4}`;
    })
    .join('');
}

/** 짚은 자리에서 가장 가까운 공고다. 가로로 가까운 공고가 먼저다. */
export function nearestPoint(
  points: readonly WholePoint[],
  x: number,
  y: number
): WholePoint | null {
  let best: WholePoint | null = null;
  let reach = Number.POSITIVE_INFINITY;
  for (const point of points) {
    const away = Math.hypot(point.x - x, ((point.win?.y ?? y) - y) * HEIGHT_WEIGHT);
    if (away < reach) {
      reach = away;
      best = point;
    }
  }
  return best;
}

function between(low: number, value: number, high: number): number {
  return Math.max(low, Math.min(high, value));
}
