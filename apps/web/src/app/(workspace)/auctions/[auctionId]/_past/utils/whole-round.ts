/** @module 책임: 전체 기간에서 고른 공고를 머리글과 명단이 읽는 꼴로 만든다. 조회가 싣지 않은 낙찰 업체와 참여 업체 수는 명단에서 찾고, 하나로 정하지 못하면 비운다. */
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import type { BookRow } from '@/app/(workspace)/auctions/[auctionId]/_utils/round-book';

import type { WholeRound } from './whole-history';

export interface PickedRound extends Pick<Round, 'auctionId' | 'openedAt' | 'floor' | 'points'> {
  readonly win: {
    readonly party: string | null;
    readonly name: string | null;
    readonly rate: WholeRound['win'];
  };
  readonly items: Round['items'] | null;
  readonly floorRate: string | null;
  readonly bidderCount: number | null;
}

export function rosterRound(
  { auctionId, openedAt, win: rate, floor }: WholeRound,
  known: readonly Round[],
  { rows, entrants }: { readonly rows?: readonly BookRow[]; readonly entrants?: number } = {}
): PickedRound {
  const found = known.find((round) => round.auctionId === auctionId);
  const winner = found?.win ?? winnerIn(rows, rate);
  return {
    auctionId,
    openedAt,
    floor,
    points: rows ?? null,
    win: { party: winner?.party ?? null, name: winner?.name ?? null, rate },
    items: found?.items ?? null,
    floorRate: found?.floorRate ?? null,
    bidderCount: found?.bidderCount ?? entrants ?? null
  };
}

/** 낙찰값을 낸 업체가 하나일 때만 낙찰 업체다. 같은 값을 낸 업체가 둘이면 어느 쪽이 낙찰인지 명단만으로는 모른다. */
function winnerIn(rows: readonly BookRow[] | undefined, rate: WholeRound['win']): BookRow | null {
  const same = rows?.filter((row) => row.rate.text === rate.text && row.rate.low !== true) ?? [];
  return same.length === 1 ? (same[0] ?? null) : null;
}
