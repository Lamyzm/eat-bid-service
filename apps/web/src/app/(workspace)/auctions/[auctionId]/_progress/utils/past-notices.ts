/** @module 책임: 이 학교의 지난 공고에서 이번 값과 견줄 수 있는 것만 고른다. 하한율이 다르거나 하한·낙찰값을 모르는 공고는 뺀다. */
import type { PastNotice } from '@/entities/value-place/utils/place-plot';

import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';

/** 하한율이 다른 공고의 낙찰값은 이 공고의 값과 견줄 수 없다. */
export function pastNotices(
  rounds: readonly Round[],
  floorRate: string | null
): readonly PastNotice[] {
  return rounds.flatMap(({ auctionId, month, monthDay, floor, win, floorRate: asked }) =>
    floor === null || win === null || asked !== floorRate
      ? []
      : [{ key: auctionId, month, monthDay, floor, win: win.rate }]
  );
}
