/**
 * @module 책임: 공고 여럿의 명단 응답을 공고 번호로 찾는 이름과 값의 책으로 바꾸고, 회차에 명단의 점을 채운다. 회차 응답은 최근 공고에만 점을 싣고 이름은 싣지 않는다.
 */
import type { AuctionRostersV1Response } from '@eatbid/contracts/api/v1/auctions';

import { firmNameOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';
import { bidRateOf, type Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';

export interface BookRow {
  readonly party: string;
  readonly name: string;
  readonly rate: Rate;
}

/** 아직 못 읽은 공고는 없다. */
export type RoundBook = ReadonlyMap<string, readonly BookRow[]>;

export function presentBook(responses: readonly AuctionRostersV1Response[]): RoundBook {
  return new Map(
    responses.flatMap(({ rosters }) =>
      rosters.flatMap((roster) =>
        roster.state === 'observed'
          ? [
              [
                roster.auctionId,
                roster.rows.flatMap((row) =>
                  row.rate === null
                    ? []
                    : [
                        {
                          party: row.supplierPartyId,
                          name: firmNameOf(row.name),
                          rate: bidRateOf(row.rate.value, row.belowFloor)
                        }
                      ]
                )
              ] as const
            ]
          : []
      )
    )
  );
}

/** 공고마다 명단에 선 업체 수다. 값을 %로 옮길 수 없어 책에서 빠진 업체도 센다. */
export function entrantsIn(
  responses: readonly AuctionRostersV1Response[]
): ReadonlyMap<string, number> {
  return new Map(
    responses.flatMap(({ rosters }) =>
      rosters.flatMap((roster) =>
        roster.state === 'observed' ? [[roster.auctionId, roster.rows.length] as const] : []
      )
    )
  );
}

export function withPoints(round: Round, book: RoundBook): Round {
  const rows = book.get(round.auctionId);
  return rows === undefined ? round : { ...round, points: rows };
}

export interface FoundFirm {
  readonly party: string;
  readonly name: string;
  readonly bids: number;
}

/** 보이는 공고에 한 번이라도 넣은 업체다. 자주 넣은 업체가 앞선다. */
export function firmsOf(rounds: readonly Round[], book: RoundBook): readonly FoundFirm[] {
  const found = new Map<string, FoundFirm>();
  for (const { auctionId } of rounds)
    for (const { party, name } of book.get(auctionId) ?? [])
      found.set(party, { party, name, bids: (found.get(party)?.bids ?? 0) + 1 });
  return [...found.values()].toSorted((left, right) => right.bids - left.bids);
}
