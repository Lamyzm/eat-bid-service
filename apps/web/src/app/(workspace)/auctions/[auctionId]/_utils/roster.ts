/**
 * @module 책임: 이 공고의 명단 줄을 값이 낮은 차례로 세우고 등수, 하한미달, 낙찰, 내 사업장을 붙인다. 등수는 하한 이상 가운데 낮은 값부터 센다. 원천의 순위 칸은 낙찰
 * 순위와 다를 수 있어 쓰지 않는다.
 */
import type { AuctionRostersV1Response } from '@eatbid/contracts/api/v1/auctions';
import type { MyAuctionOutcomeV1Response } from '@eatbid/contracts/api/v1/me';

import { firmNameOf, type OwnBusiness } from './names';
import { rateOf, type Rate } from './rate';

export interface RosterRow {
  /** 한 업체가 두 번 적힌 명단도 줄마다 다르다. */
  readonly key: string;
  readonly party: string;
  readonly name: string;
  readonly rate: Rate;
  /** 넣은 금액이다(원). */
  readonly amount: string | null;
  /** 하한 이상일 때의 등수다. 하한미달은 null이다. */
  readonly place: number | null;
  readonly won: boolean;
  /** 내 사업장이면 그 번호다. */
  readonly businessId: string | null;
}

type Opened = Extract<MyAuctionOutcomeV1Response, { state: 'opened' }>;

export function presentRoster(
  response: AuctionRostersV1Response,
  outcome: Opened,
  businesses: readonly OwnBusiness[]
): readonly RosterRow[] {
  const [roster] = response.rosters;
  if (roster?.state !== 'observed') return [];
  const own = new Map(
    businesses.flatMap(({ businessId, supplierPartyId }) =>
      supplierPartyId === null ? [] : [[supplierPartyId, businessId] as const]
    )
  );
  const floor = outcome.floor === null ? null : Number(outcome.floor.rate.value);
  const awarded = outcome.outcome.state === 'awarded';
  const rows = roster.rows
    .flatMap((row) => (row.rate === null ? [] : [{ row, rate: rateOf(row.rate.value) }]))
    .toSorted((left, right) => left.rate.at - right.rate.at);
  const above = rows.filter(({ rate }) => floor === null || rate.at >= floor);
  return rows.map(({ row, rate }, index): RosterRow => {
    const order = above.findIndex((entry) => entry.row === row);
    // 같은 값은 같은 등수다.
    const place = order === -1 ? null : above.findIndex((entry) => entry.rate.at === rate.at) + 1;
    return {
      key: `${row.supplierPartyId}-${index}`,
      party: row.supplierPartyId,
      name: firmNameOf(row.name),
      rate,
      amount: row.amount?.amount ?? null,
      place,
      won: awarded && order === 0,
      businessId: own.get(row.supplierPartyId) ?? null
    };
  });
}
