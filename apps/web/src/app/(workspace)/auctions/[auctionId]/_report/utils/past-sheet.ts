/** @module 책임: 보고서의 지난 낙찰 표 — 공고마다 낙찰, 기준 사업장, eatbid 추천, 하한의 값 — 를 글로 만든다. 그림에 선 줄과 같은 줄을 같은 이름으로 쓰고, 추천이 달마다 다른 방식이면 그 아래에 방식을 적는다. */
import { SOURCE_NAME } from '@/entities/value-method/utils/selected-source';

import {
  seriesTitle,
  type PastSeries
} from '@/app/(workspace)/auctions/[auctionId]/_past/utils/past-series';
import { dotDateOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/clock-text';
import type { EatbidValues } from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';
import { rateDigits, type Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';

interface SheetRow {
  readonly name: string;
  readonly cells: readonly string[];
}

export interface PastSheet {
  readonly heads: readonly { readonly key: string; readonly date: string }[];
  readonly rows: readonly SheetRow[];
}

const EMPTY = '–';

function text(rate: Rate | null): string {
  return rate === null ? EMPTY : rateDigits(rate);
}

/** 합치지 못한 추천 줄 아래에 공고마다의 방식을 적는다. 같은 방식이 하나도 없으면 두지 않는다. */
function methodRow(rounds: readonly Round[], values: EatbidValues): readonly SheetRow[] {
  const cells = rounds.map(({ auctionId }) => {
    const same = values.of(auctionId).picked?.same ?? null;
    return same === null ? EMPTY : SOURCE_NAME[same];
  });
  return cells.every((cell) => cell === EMPTY) ? [] : [{ name: '추천 방식', cells }];
}

export function pastSheet(
  rounds: readonly Round[],
  series: readonly PastSeries[],
  values: EatbidValues
): PastSheet {
  return {
    heads: rounds.map(({ auctionId, openedAt }) => ({ key: auctionId, date: dotDateOf(openedAt) })),
    rows: [
      ...series.flatMap((line) => [
        { name: seriesTitle(line), cells: rounds.map((round) => text(line.rateOf(round))) },
        ...(line.method === null ? methodRow(rounds, values) : [])
      ]),
      { name: '하한', cells: rounds.map(({ floor }) => text(floor)) }
    ]
  };
}
