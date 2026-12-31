/** @module 책임: 명단이 나온 이 공고를 처음부터 다시 보는 주소를 정한다. 눈금에 들지 않는 공고는 다시 보기가 이 화면으로 돌려보내므로 주소가 없다. */
import type { Notice } from '@/app/(workspace)/auctions/[auctionId]/_utils/notice';
import { fitsReplayScale } from '@/entities/notice/utils/replay-scale';
import { buildOpeningsRoute, type OpeningsRoute } from '@/routing/openings';
import { kstDayOf } from '@/shared/lib/kst-text';

type Replayed = Pick<
  Notice,
  'auctionId' | 'openedAt' | 'sido' | 'baseAmount' | 'plannedAmount' | 'floorRate'
>;

export function replayRouteOf({
  auctionId,
  openedAt,
  sido,
  baseAmount,
  plannedAmount,
  floorRate
}: Replayed): OpeningsRoute | null {
  if (openedAt === null || plannedAmount === null || floorRate === null) return null;
  const planned = Number(plannedAmount) / Number(baseAmount);
  if (!fitsReplayScale({ floorRate: Number(floorRate), planned })) return null;
  return buildOpeningsRoute({
    day: kstDayOf(openedAt),
    near: sido?.codeValueId,
    replay: auctionId,
    play: true
  });
}
