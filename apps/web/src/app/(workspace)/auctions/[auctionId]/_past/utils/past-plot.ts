/**
 * @module 책임: 지난 낙찰 그림의 공고마다의 세로 칸, 옆으로 벌린 점, 잇는 선, 값표로 가는 줄을 놓는다. 하한부터 낙찰값까지가 넣었으면 낙찰인 자리다. 품목이나 하한율이
 * 다른 공고끼리는 잇지 않는다.
 */
import { LOOKS, type PlotLook } from '@/app/(workspace)/auctions/[auctionId]/_utils/plot-look';
import { rateDigits } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { winningRoomOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/winning-room';

import { BEYOND_LINE, commonest, type PastPlace, type PastScale } from './past-scale';
import type { PastSeries } from './past-series';

const SPREAD = 8.5;
const WIDE_SPREAD = 17;
/** 옆으로 벌려 서는 차례다. 내 값과 낙찰, eatbid 값이 나란히 서야 견주기 쉽다. */
const ORDER = ['mine', 'won'] as const;

export interface PastMark extends PastPlace {
  readonly key: string;
  readonly look: PlotLook;
  readonly x: number;
  readonly low: boolean;
}

/** 축 밖의 값 하나다. 세모 곁에 적는다. */
export interface PastBeyond {
  readonly key: string;
  readonly look: PlotLook;
  readonly x: number;
  readonly y: number;
  readonly text: string;
}

export interface PastColumn {
  readonly round: Round;
  readonly x: number;
  readonly room: { readonly top: number; readonly height: number } | null;
  readonly floorY: number | null;
  /** 하한율이 그림의 대부분과 다른 공고의 하한율이다(`88%`). 값이 떨어진 것이 아니라 하한이 다르다. */
  readonly note: string | null;
}

export interface PastLead {
  readonly key: string;
  readonly look: PlotLook;
  readonly d: string;
}

export interface PastPlot {
  readonly column: number;
  readonly bar: number;
  readonly radius: number;
  readonly columns: readonly PastColumn[];
  readonly lines: readonly {
    readonly key: string;
    readonly look: PlotLook;
    readonly d: string;
    /** 사이에 값이 없는 공고가 있다. */
    readonly gap: boolean;
  }[];
  /** 고른 공고의 값에서 값표로 가는 줄이다. 가리키는 공고가 바뀔 때마다 이것만 다시 놓는다. */
  readonly leadsOf: (active: number) => readonly PastLead[];
  readonly marks: readonly PastMark[];
  readonly beyond: readonly PastBeyond[];
}

function orderOf(key: string): number {
  const place = ORDER.findIndex((name) => name === key);
  return place === -1 ? ORDER.length : place;
}

export function pastPlot(input: {
  readonly width: number;
  /** 값표로 가는 줄이 닿는 자리다. 오른쪽에 `이번` 열이 서면 그림의 끝은 공고들의 끝보다 오른쪽이다. */
  readonly leadTo?: number;
  readonly scale: PastScale;
  readonly rounds: readonly Round[];
  /** 흔한 하한율을 고를 공고다. 창이 좁아 공고를 덜 세워도 하한율 표지의 기준이 바뀌지 않는다. */
  readonly basis?: readonly Round[];
  readonly series: readonly PastSeries[];
  readonly wide?: boolean;
  readonly joined?: boolean;
  readonly floor?: boolean;
}): PastPlot {
  const { width, scale, rounds, wide = false, joined = true, floor = true } = input;
  const leadTo = input.leadTo ?? width;
  const series = input.series.toSorted((left, right) => orderOf(left.key) - orderOf(right.key));
  const column = width / Math.max(1, rounds.length);
  const bar = Math.min(column * 0.62, 46);
  const xOf = (index: number) => (index + 0.5) * column;
  const spread = Math.min(
    wide ? WIDE_SPREAD : SPREAD,
    (column * 0.7) / Math.max(1, series.length - 1)
  );
  const aside = (order: number) => (order - (series.length - 1) / 2) * spread;
  const radius = wide ? 7.5 : column > 40 && series.length <= 5 ? 6.5 : 5.5;
  const awarded = series.some(({ key }) => key === 'won');

  const usual = commonest((input.basis ?? rounds).map(({ floorRate }) => floorRate));
  const columns = rounds.map((round, index): PastColumn => {
    // 하한이 축 밖이면 선을 긋지 않는다. 축 끝에 그으면 그 자리가 하한인 것처럼 보인다.
    const floorPlace = !floor || round.floor === null ? null : scale.place(round.floor, round);
    const floorY = floorPlace === null || floorPlace.beyond !== null ? null : floorPlace.y;
    const room = awarded ? winningRoomOf(round.floor, round.win?.rate ?? null) : null;
    const winY = room === null ? null : (scale.place(room.won, round)?.y ?? null);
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

  // 낙찰 점이 맨 위에 서도록 나중에 그린다.
  const drawn = series
    .map((line, order) => ({ line, order }))
    .toSorted((left, right) => Number(left.line.key === 'won') - Number(right.line.key === 'won'));
  // 품목이나 하한율이 다른 공고의 값과 한 선으로 이으면 값이 오르내린 것처럼 보인다.
  const cohort = commonest(rounds.map((round) => round.cohort));

  function joinsOf(line: PastSeries, order: number) {
    const found: { key: string; look: PlotLook; d: string; gap: boolean }[] = [];
    let previous: { x: number; y: number } | null = null;
    let gap = false;
    rounds.forEach((round, index) => {
      if (round.cohort !== cohort) return;
      const rate = line.rateOf(round);
      const place = rate === null ? null : scale.place(rate, round);
      if (place === null) {
        gap = true;
        return;
      }
      const spot = { x: xOf(index) + aside(order), y: place.y };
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
      const place = rate === null ? null : scale.place(rate, round);
      if (rate === null || place === null) return [];
      return [
        {
          key: `${line.key}-${round.auctionId}`,
          look: line.look,
          x: xOf(index) + aside(order),
          beyond: place.beyond,
          y:
            place.beyond === null
              ? place.y
              : place.beyond === 'up'
                ? scale.top + 3
                : scale.height - scale.bottom - 3,
          low: round.floor !== null && rate.at < round.floor.at
        }
      ];
    })
  );

  const beyond = rounds.flatMap((round, index) => {
    const rows = { above: 0, below: 0, inside: 0 };
    return scale.beyondOf(round).flatMap(({ key, rate, spot }): PastBeyond[] => {
      const order = series.findIndex((line) => line.key === key);
      const line = series[order];
      if (line === undefined) return [];
      const down = rows[spot]++ * BEYOND_LINE;
      const end = scale.height - scale.bottom;
      const y = { above: scale.top - 9 - down, below: end + 19 + down, inside: end - 9 - down };
      return [
        {
          key: `${key}-${round.auctionId}`,
          look: line.look,
          x: xOf(index) + aside(order),
          y: y[spot],
          text: rateDigits(rate)
        }
      ];
    });
  });

  function leadsOf(active: number): readonly PastLead[] {
    const round = rounds[active];
    if (round === undefined) return [];
    const across = (from: number, y: number) => `M${xOf(active) + from} ${y}H${leadTo}`;
    const floorY = columns[active]?.floorY ?? null;
    return [
      ...drawn.flatMap(({ line, order }) => {
        const rate = line.rateOf(round);
        const place = rate === null ? null : scale.place(rate, round);
        return place === null
          ? []
          : [{ key: line.key, look: line.look, d: across(aside(order) + 6, place.y) }];
      }),
      ...(floorY === null ? [] : [{ key: 'floor', look: LOOKS.floor, d: across(bar / 2, floorY) }])
    ];
  }

  return {
    column,
    bar,
    radius,
    columns,
    lines: joined
      ? drawn.filter(({ line }) => line.joined).flatMap(({ line, order }) => joinsOf(line, order))
      : [],
    marks,
    beyond,
    leadsOf
  };
}
