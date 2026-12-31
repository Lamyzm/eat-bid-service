/** @module 책임: 보고서의 지난 낙찰 표 — 공고마다 낙찰, 기준 사업장, eatbid 추천, 하한의 값 — 를 글로 만든다. 그림에 선 줄과 같은 줄을 같은 이름으로 쓴다. */
import type { PastSeries } from '@/app/(workspace)/auctions/[auctionId]/_past/utils/past-series';
import { dotDateOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/clock-text';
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

export function pastSheet(rounds: readonly Round[], series: readonly PastSeries[]): PastSheet {
  return {
    heads: rounds.map(({ auctionId, openedAt }) => ({ key: auctionId, date: dotDateOf(openedAt) })),
    rows: [
      ...series.map(({ name, rateOf }) => ({
        name,
        cells: rounds.map((round) => text(rateOf(round)))
      })),
      { name: '하한', cells: rounds.map(({ floor }) => text(floor)) }
    ]
  };
}
