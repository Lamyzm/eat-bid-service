/** 결과 펼침판 응답 넷이 함께 쓰는 달 구간, 줄의 차례, 대표 값 규칙이다. */
import { VALUE_METHODS, type ValueMethod } from '@eatbid/contracts/api/v1/me';

import type { HomeInput } from '../home/responses';
import type { Rate, SourceAuction, SourceBid } from '../home/source';
import { isOpened, valueOf, winningBid } from '../home/tally';

export interface BoardInput extends HomeInput {
  readonly fromMonth: string;
  readonly throughMonth: string;
}

export const REPLAY_BUILD = { buildId: '41', computedAt: '2026-12-23T00:10:00Z' };
export const krw = (won: number) => ({ amount: `${won}.00`, currency: 'KRW' as const });
export const rateOnly = (rate: Rate) => ({
  value: (rate / 10_000).toFixed(4),
  unit: 'percentage-points' as const
});

export const monthOf = (auction: SourceAuction) => auction.day.slice(0, 7);
export const latestFirst = (left: SourceAuction, right: SourceAuction) =>
  right.openedAt.localeCompare(left.openedAt) || Number(right.auctionId) - Number(left.auctionId);
export const earliestFirst = (left: SourceAuction, right: SourceAuction) =>
  -latestFirst(left, right);

export function monthsOf(fromMonth: string, throughMonth: string): readonly string[] {
  const at = (month: string) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5)) - 1;
  const first = at(fromMonth);
  return Array.from({ length: at(throughMonth) - first + 1 }, (_, index) => {
    const month = first + index;
    return `${Math.floor(month / 12)}-${String((month % 12) + 1).padStart(2, '0')}`;
  });
}

export const openedWithin = ({ auctions, fromMonth, throughMonth }: BoardInput) =>
  auctions.filter(
    (auction) =>
      isOpened(auction) && monthOf(auction) >= fromMonth && monthOf(auction) <= throughMonth
  );

/** 명단이 나오지 않은 공고는 하한을 아직 모른다. */
export const floorOf = (auction: SourceAuction): Rate | null =>
  auction.stage === 'roster-pending' ? null : auction.floor;

interface Candidate {
  readonly rate: Rate;
  readonly won: boolean;
  readonly belowFloor: boolean | null;
}

const lowest = (values: readonly Candidate[]) =>
  values.toSorted((left, right) => left.rate - right.rate)[0];

/** 낙찰인 값 중 최저, 하한 위 중 최저, 하한미달 중 최고, 견줄 수 없는 값 중 최저 순으로 하나를 고른다. */
function representative(values: readonly Candidate[]): Candidate | null {
  return (
    lowest(values.filter((value) => value.won)) ??
    lowest(values.filter((value) => value.belowFloor === false)) ??
    values
      .filter((value) => value.belowFloor === true)
      .toSorted((left, right) => right.rate - left.rate)[0] ??
    lowest(values) ??
    null
  );
}

const belowFloor = (auction: SourceAuction, rate: Rate) => {
  const floor = floorOf(auction);
  return floor === null ? null : rate < floor;
};

export function ownOf(auction: SourceAuction): Rate {
  const mine = winningBid(auction);
  return representative(
    auction.bids.map((bid) => ({
      rate: bid.rate,
      won: bid.businessId === mine?.businessId,
      belowFloor: belowFloor(auction, bid.rate)
    }))
  )!.rate;
}

export function methodsOf(
  auction: SourceAuction,
  bids: readonly SourceBid[]
): Record<ValueMethod, Candidate | null> {
  const chosen = (method: ValueMethod) =>
    representative(
      bids.flatMap((bid) => {
        const value = valueOf(auction, bid, method);
        return value === null
          ? []
          : [{ rate: value.rate, won: value.won, belowFloor: belowFloor(auction, value.rate) }];
      })
    );
  return Object.fromEntries(VALUE_METHODS.map((method) => [method, chosen(method)])) as Record<
    ValueMethod,
    Candidate | null
  >;
}
