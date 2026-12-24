/**
 * @module 책임: 같은 날 이 학교에서 개찰하는 다른 공고를 한 꼴로 만든다. 개찰 전 공고는 열린 공고 목록에서, 개찰한 공고는 학교 회차에서 온다. 개찰 전에는 낙찰값이
 * 없다.
 */
import type { OpenAuctionListV1Response } from '@eatbid/contracts/api/v1/auctions';

import { instantMilliseconds, kstDateTextOf } from '@/shared/lib/instant-clock';

import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';

export interface SameDayNotice {
  readonly auctionId: string;
  readonly items: string;
  readonly openedAt: string;
  readonly baseAmount: string | null;
  /** 개찰 전이면 null이다. */
  readonly result: Pick<Round, 'win' | 'failed' | 'bidderCount'> | null;
}

export interface SameDayQuery {
  /** KST 달력일이다. */
  readonly day: string;
  /** 보고 있는 공고는 목록에 다시 세우지 않는다. */
  readonly except: string;
}

export function dayOf(instant: string): string {
  return kstDateTextOf(instantMilliseconds(instant));
}

function byTime(left: SameDayNotice, right: SameDayNotice): number {
  return instantMilliseconds(left.openedAt) - instantMilliseconds(right.openedAt);
}

export function openSameDay(
  { auctions }: OpenAuctionListV1Response,
  { day, except }: SameDayQuery
): readonly SameDayNotice[] {
  return auctions
    .flatMap(({ auctionAttemptId, opensAt, itemLabel, baseAmount }) =>
      opensAt == null || auctionAttemptId === except || dayOf(opensAt) !== day
        ? []
        : [
            {
              auctionId: auctionAttemptId,
              items: itemLabel?.split(',').join(', ') ?? '품목 모름',
              openedAt: opensAt,
              baseAmount: baseAmount?.amount ?? null,
              result: null
            }
          ]
    )
    .toSorted(byTime);
}

export function openedSameDay(
  rounds: readonly Round[],
  { day, except }: SameDayQuery
): readonly SameDayNotice[] {
  return rounds
    .filter(({ auctionId, openedAt }) => auctionId !== except && dayOf(openedAt) === day)
    .map(({ auctionId, items, openedAt, baseAmount, win, failed, bidderCount }) => ({
      auctionId,
      items: items.length === 0 ? '품목 모름' : items.join(', '),
      openedAt,
      baseAmount,
      result: { win, failed, bidderCount }
    }))
    .toSorted(byTime);
}
