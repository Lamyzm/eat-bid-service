/** @module 책임: 기준 사업장이 넣지 않은 공고에서 전국 값과 실제 낙찰을 견주는 줄과, 하한에서 두 값까지의 차이를 그리는 셈을 만든다. */
import { linearScale } from '@/shared/ui/plot/scale';

import type { EatbidValues } from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';
import { gapOf, type Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { dotDateOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/clock-text';

export interface NationalRow {
  readonly auctionId: string;
  readonly date: string;
  readonly month: string;
  readonly bidderCount: number;
  readonly floor: Rate | null;
  readonly win: { readonly rate: Rate; readonly name: string };
  readonly national: Rate;
  readonly low: boolean;
  /** 전국 값에서 낙찰값을 뺀 %p다. */
  readonly gap: Rate;
}

/** 오래된 공고부터다. */
export function nationalRows(
  rounds: readonly Round[],
  values: EatbidValues
): readonly NationalRow[] {
  return rounds.flatMap((round) => {
    const { national } = values.of(round.auctionId);
    const { win, floor } = round;
    if (national === null || win === null) return [];
    return [
      {
        auctionId: round.auctionId,
        date: dotDateOf(round.openedAt),
        month: `${round.month}월`,
        bidderCount: round.bidderCount,
        floor,
        win,
        national,
        low: floor !== null && national.at < floor.at,
        gap: gapOf(national, win.rate)
      }
    ];
  });
}

const TOP = 10;
const BOTTOM = 26;
const LEFT = 52;
const ROOM = 0.25;
const MONTH_SPACE = 52;
/** 눈금 글이 겹치지 않는 가장 좁은 사이다. */
const TICK_SPACE = 24;

export interface NationalPlot {
  readonly left: number;
  readonly bottom: number;
  readonly floorY: number;
  readonly ticks: readonly { readonly y: number; readonly text: string }[];
  readonly spots: readonly {
    readonly key: string;
    readonly x: number;
    readonly national: number;
    readonly win: number;
    readonly low: boolean;
    /** 자리가 모자라면 달 이름을 건너뛴다. */
    readonly month: string | null;
  }[];
  readonly radius: number;
}

export function nationalPlot(
  rows: readonly NationalRow[],
  { width, height }: { readonly width: number; readonly height: number }
): NationalPlot {
  const points = rows.flatMap((row) =>
    row.floor === null
      ? []
      : [{ row, national: row.national.at - row.floor.at, win: row.win.rate.at - row.floor.at }]
  );
  const all = points.flatMap(({ national, win }) => [national, win]);
  const low = Math.min(0, ...all) - ROOM;
  const high = Math.max(0, ...all) + ROOM;
  const { toPixel } = linearScale([high, low], [TOP, height - BOTTOM]);
  const column = (width - LEFT) / Math.max(1, points.length);
  const every = Math.ceil(MONTH_SPACE / column);
  return {
    left: LEFT,
    bottom: height - BOTTOM,
    floorY: toPixel(0),
    ticks: [-3, -2, -1, -0.5, 0.5, 1, 2, 3]
      .filter(
        (at) =>
          at > low &&
          at < high &&
          Math.abs(toPixel(at) - toPixel(0)) >= TICK_SPACE &&
          (Number.isInteger(at) || Math.abs(toPixel(1) - toPixel(0.5)) >= TICK_SPACE)
      )
      .map((at) => ({ y: toPixel(at), text: `${at > 0 ? '+' : '−'}${Math.abs(at)}%p` })),
    radius: Math.min(6.5, column * 0.3),
    spots: points.map(({ row, national, win }, index) => ({
      key: row.auctionId,
      x: LEFT + (index + 0.5) * column,
      national: toPixel(national),
      win: toPixel(win),
      low: row.low,
      month: index % every === 0 ? row.month : null
    }))
  };
}
