/** @module 책임: 기준 사업장이 넣지 않은 공고에서 전국 값과 실제 낙찰을 견주는 줄을 만든다. */
import type { EatbidValues } from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';
import { gapOf, type Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { dotDateOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/clock-text';

export interface NationalRow {
  readonly auctionId: string;
  readonly date: string;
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
