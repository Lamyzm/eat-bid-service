/**
 * @module 책임: 지난 낙찰 그림의 자리 셈을 맡는다 — 세로축 범위와 눈금, 공고마다의 세로 칸, 옆으로 벌린 점, 잇는 선, 오른쪽 값표. 하한부터 낙찰값까지가 넣었으면
 * 낙찰인 자리다. 축을 벗어난 값은 버리지 않고 끝에 세모로 남긴다.
 */
import type { PlotLook } from '@/app/(workspace)/auctions/[auctionId]/_utils/plot-look';
import type { Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { linearScale } from '@/shared/ui/plot/scale';

import type { PastSeries } from './past-series';

const TOP = 12;
const BOTTOM = 10;
/** 하한 아래로 보이는 폭(%p)이다. 하한미달 점이 선다. */
const BELOW_FLOOR = 0.55;
const ABOVE_WIN = 0.75;
/** 유난히 높은 낙찰 하나가 축을 늘리면 나머지가 눌린다. 공고가 이만큼 있으면 위쪽 한 건은 세모로 보낸다. */
const TRIM_FROM = 8;
const TICK_SPACE = 34;
const SPREAD = 8.5;
const TAG_STEP = 23;

export interface PastMark {
  readonly key: string;
  readonly look: PlotLook;
  readonly x: number;
  readonly y: number;
  readonly low: boolean;
  /** 축 밖이면 어느 쪽인가다. */
  readonly beyond: 'up' | 'down' | null;
}

export interface PastTag {
  readonly key: string;
  readonly look: PlotLook;
  readonly rate: Rate;
  readonly name: string;
  readonly from: number;
  readonly at: number;
}

export interface PastColumn {
  readonly round: Round;
  readonly x: number;
  readonly room: { readonly top: number; readonly height: number } | null;
  readonly floorY: number | null;
  /** 하한율이 그림의 대부분과 다른 공고의 하한율이다(`88%`). 값이 떨어진 것이 아니라 하한이 다르다. */
  readonly note: string | null;
}

export interface PastPlot {
  readonly column: number;
  readonly bar: number;
  readonly radius: number;
  readonly ticks: readonly { readonly value: number; readonly y: number }[];
  readonly columns: readonly PastColumn[];
  /** 참여 업체 모두의 옅은 점이다. */
  readonly crowd: string;
  readonly lines: readonly {
    readonly key: string;
    readonly look: PlotLook;
    readonly d: string;
    /** 사이에 값이 없는 공고가 있다. */
    readonly gap: boolean;
  }[];
  readonly leads: readonly { readonly key: string; readonly look: PlotLook; readonly d: string }[];
  readonly marks: readonly PastMark[];
  readonly tags: readonly PastTag[];
}

/** 0 이상 1 미만의 흩어진 수다. 씨앗이 같으면 같은 수라 다시 그려도 점이 움직이지 않는다. */
function scatter(row: number, column: number): number {
  return Math.abs(Math.sin(row * 12.9898 + column * 78.233) * 43_758.5453) % 1;
}

function rangeOf(rounds: readonly Round[]): readonly [number, number] {
  const floors = rounds.flatMap(({ floor }) => (floor === null ? [] : [floor.at]));
  const wins = rounds
    .flatMap(({ win }) => (win === null ? [] : [win.rate.at]))
    .toSorted((left, right) => left - right);
  const lowest = Math.min(...floors, ...wins);
  const highest = wins.at(-1) ?? Math.max(...floors);
  if (!Number.isFinite(lowest) || !Number.isFinite(highest)) return [88, 92];
  const trimmed =
    wins.length < TRIM_FROM
      ? highest
      : Math.min(highest, (wins[Math.floor(wins.length * 0.9)] ?? highest) + 1);
  return [lowest - BELOW_FLOOR, trimmed + ABOVE_WIN];
}

function commonest<Value>(values: readonly Value[]): Value | null {
  const counts = new Map<Value, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].toSorted((left, right) => right[1] - left[1])[0]?.[0] ?? null;
}

export function pastPlot(input: {
  readonly width: number;
  readonly height: number;
  readonly rounds: readonly Round[];
  readonly series: readonly PastSeries[];
  /** 값표가 말하는 공고다. */
  readonly active: number;
  readonly floorLook: PlotLook;
}): PastPlot {
  const { width, height, rounds, series, active, floorLook } = input;
  const column = width / Math.max(1, rounds.length);
  const bar = Math.min(column * 0.62, 46);
  const [low, high] = rangeOf(rounds);
  const { toPixel } = linearScale([high, low], [TOP, height - BOTTOM]);
  const xOf = (index: number) => (index + 0.5) * column;
  const clamped = (value: number) => toPixel(Math.max(low, Math.min(high, value)));
  const spread = Math.min(SPREAD, (column * 0.7) / Math.max(1, series.length - 1));
  const aside = (order: number) => (order - (series.length - 1) / 2) * spread;
  const radius = column > 40 ? 6.5 : 5.5;

  const step = ((high - low) * TICK_SPACE) / (height - TOP - BOTTOM) > 0.5 ? 1 : 0.5;
  const ticks = Array.from({
    length: Math.max(0, Math.floor(high / step) - Math.ceil(low / step) + 1)
  })
    .map((_, index) => (Math.ceil(low / step) + index) * step)
    .map((value) => ({ value, y: toPixel(value) }))
    .filter(({ y }) => y < height - BOTTOM - 4);

  const usual = commonest(rounds.map(({ floorRate }) => floorRate));
  const columns = rounds.map((round, index): PastColumn => {
    const floorY = round.floor === null ? null : clamped(round.floor.at);
    const winY = round.win === null ? null : clamped(round.win.rate.at);
    return {
      round,
      x: xOf(index),
      floorY,
      note:
        round.floorRate === null || round.floorRate === usual
          ? null
          : `${Number(round.floorRate)}%`,
      room:
        floorY === null || winY === null ? null : { top: winY, height: Math.max(2, floorY - winY) }
    };
  });

  const crowd = rounds
    .flatMap((round, index) =>
      (round.points ?? []).flatMap(({ rate }, row) =>
        rate.at > low && rate.at < high
          ? [
              `M${(xOf(index) + (scatter(row, index) - 0.5) * column * 0.8).toFixed(1)} ${toPixel(rate.at).toFixed(1)}h.01`
            ]
          : []
      )
    )
    .join('');

  // 낙찰 점이 맨 위에 서도록 나중에 그린다.
  const drawn = series
    .map((line, order) => ({ line, order }))
    .toSorted((left, right) => Number(left.line.key === 'won') - Number(right.line.key === 'won'));
  // 품목이나 하한율이 다른 공고의 값과 한 선으로 이으면 값이 오르내린 것처럼 보인다.
  const cohort = commonest(rounds.map((round) => round.cohort));
  const lines = drawn
    .filter(({ line }) => line.joined)
    .flatMap(({ line, order }) => joinsOf(line, order));

  function joinsOf(line: PastSeries, order: number) {
    const found: { key: string; look: PlotLook; d: string; gap: boolean }[] = [];
    let previous: { x: number; y: number } | null = null;
    let gap = false;
    rounds.forEach((round, index) => {
      if (round.cohort !== cohort) return;
      const rate = line.rateOf(round);
      if (rate === null) {
        gap = true;
        return;
      }
      const spot = { x: xOf(index) + aside(order), y: clamped(rate.at) };
      if (previous !== null)
        found.push({
          key: `${line.key}-${round.auctionId}`,
          look: line.look,
          d: `M${previous.x} ${previous.y}L${spot.x} ${spot.y}`,
          gap
        });
      previous = spot;
      gap = false;
    });
    return found;
  }

  const marks = drawn.flatMap(({ line, order }) =>
    rounds.flatMap((round, index): PastMark[] => {
      const rate = line.rateOf(round);
      if (rate === null) return [];
      const beyond = rate.at > high ? 'up' : rate.at < low ? 'down' : null;
      return [
        {
          key: `${line.key}-${round.auctionId}`,
          look: line.look,
          x: xOf(index) + aside(order),
          y: beyond === null ? toPixel(rate.at) : beyond === 'up' ? TOP + 3 : height - BOTTOM - 3,
          low: round.floor !== null && rate.at < round.floor.at,
          beyond
        }
      ];
    })
  );

  const focus = rounds[active];
  const read = focus === undefined ? [] : readingsOf(focus);

  function readingsOf(round: Round) {
    const values = drawn.flatMap(({ line, order }) => {
      const rate = line.rateOf(round);
      return rate === null
        ? []
        : [{ key: line.key, look: line.look, rate, name: line.tagOf(round), dx: aside(order) + 6 }];
    });
    return round.floor === null
      ? values
      : [
          ...values,
          { key: 'floor', look: floorLook, rate: round.floor, name: '하한', dx: bar / 2 }
        ];
  }

  return {
    column,
    bar,
    radius,
    ticks,
    columns,
    crowd,
    lines,
    marks,
    leads: read.map(({ key, look, rate, dx }) => ({
      key,
      look,
      d: `M${xOf(active) + dx} ${clamped(rate.at)}H${width}`
    })),
    tags: stackTags(
      read.map(({ key, look, rate, name }) => ({ key, look, rate, name, from: clamped(rate.at) })),
      height
    )
  };
}

/** 값표가 겹치면 아래로 밀고, 아래로 넘치면 전체를 끌어올린다. */
function stackTags(tags: readonly Omit<PastTag, 'at'>[], height: number): readonly PastTag[] {
  const sorted = tags.toSorted((left, right) => left.from - right.from);
  const places: number[] = [];
  for (const { from } of sorted)
    places.push(Math.max(from, (places.at(-1) ?? -TAG_STEP) + TAG_STEP));
  let limit = height - 12;
  for (let index = places.length - 1; index >= 0; index -= 1) {
    const place = Math.max(12, Math.min(places[index] ?? 0, limit));
    places[index] = place;
    limit = place - TAG_STEP;
  }
  return sorted.map((tag, index) => ({ ...tag, at: places[index] ?? tag.from }));
}
