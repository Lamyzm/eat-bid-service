/** @module 책임: 한 업체가 공고마다 하한에서 얼마나 떨어진 값을 넣었는지 그리는 자리를 셈한다. 축 밖 값은 끝에 붙이고 방향을 남긴다. */
import { linearScale } from '@/shared/ui/plot/scale';

import type { Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import { gapOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import { pointOf, type Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { firmPlace, type FirmPlace } from './firm-rows';

/** 그림에 세우는 공고 수의 끝이다. */
export const DRAWN_NOTICES = 24;

export interface FirmGap {
  readonly auctionId: string;
  readonly day: string;
  readonly rate: Rate;
  /** 하한에서 넣은 값까지의 %p다. */
  readonly gap: Rate;
  readonly place: FirmPlace;
  readonly won: boolean;
}

/** 그림의 열과 차례가 같다. 넣지 않았거나 하한을 모르는 공고는 null이다. */
export function firmGaps(rounds: readonly Round[], party: string): readonly (FirmGap | null)[] {
  return rounds.map((round) => {
    const rate = pointOf(round, party);
    if (rate === null || round.floor === null) return null;
    return {
      auctionId: round.auctionId,
      day: round.monthDay,
      rate,
      gap: gapOf(rate, round.floor),
      place: firmPlace(round, party),
      won: round.win?.party === party
    };
  });
}

/** 자릿수가 빠진 투찰 하나가 나머지를 납작하게 만들지 않게 축의 끝을 둔다. */
const HIGHEST = 2.4;
const LOWEST = -1.4;
const TICKS = [2, 1, -1];
const LEFT = 42;
const EDGE = 10;
/** 눈금 글이 겹치지 않는 가장 좁은 사이다. 낮은 그림은 하한만 적는다. */
const TICK_SPACE = 18;

export interface GapSpot {
  readonly found: FirmGap;
  readonly x: number;
  readonly y: number;
  /** 축 밖이면 어느 쪽인지다. */
  readonly beyond: 'up' | 'down' | null;
}

export interface GapPlot {
  readonly left: number;
  readonly floorY: number;
  readonly radius: number;
  readonly ticks: readonly { readonly y: number; readonly text: string }[];
  readonly spots: readonly GapSpot[];
}

export function gapPlot(
  gaps: readonly (FirmGap | null)[],
  { width, height }: { readonly width: number; readonly height: number }
): GapPlot {
  const { toPixel } = linearScale([HIGHEST, LOWEST], [EDGE, height - EDGE]);
  const column = (width - LEFT) / Math.max(1, gaps.length);
  return {
    left: LEFT,
    floorY: toPixel(0),
    radius: Math.max(3, Math.min(5, column * 0.4)),
    ticks: (toPixel(0) - toPixel(1) < TICK_SPACE ? [] : TICKS).map((at) => ({
      y: toPixel(at),
      text: `${at > 0 ? '+' : '−'}${Math.abs(at)}%p`
    })),
    spots: gaps.flatMap((found, index) => {
      if (found === null) return [];
      const { at } = found.gap;
      return [
        {
          found,
          x: LEFT + (index + 0.5) * column,
          y: toPixel(Math.max(LOWEST, Math.min(HIGHEST, at))),
          beyond: at > HIGHEST ? 'up' : at < LOWEST ? 'down' : null
        }
      ];
    })
  };
}
