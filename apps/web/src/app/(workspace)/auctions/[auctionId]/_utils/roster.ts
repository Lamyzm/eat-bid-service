/**
 * @module 책임: 이 공고의 명단 줄을 값이 낮은 차례로 세우고 등수, 하한미달, 낙찰, 내 사업장을 붙인다. 등수는 하한 이상 가운데 낮은 값부터 센다. 낙찰 업체는 서버가
 * 준 낙찰 결과에서 찾고, 1등이라는 이유로 낙찰이라 하지 않는다.
 */
import type { AuctionRostersV1Response } from '@eatbid/contracts/api/v1/auctions';
import type { MyAuctionOutcomeV1Response } from '@eatbid/contracts/api/v1/me';

import { compareDecimals } from '@/shared/lib/decimal-sum';

import { firmNameOf, type OwnBusiness } from './names';
import { bidRateOf, isLow, rateOf, type Rate } from './rate';
import { placeAmong } from './round';

export interface RosterRow {
  /** 한 업체가 두 번 적힌 명단도 줄마다 다르다. */
  readonly key: string;
  readonly party: string;
  readonly name: string;
  readonly rate: Rate;
  /** 넣은 금액이다(원). */
  readonly amount: string | null;
  /** 하한 이상일 때의 등수다. 하한미달이거나 하한을 모르면 null이다. */
  readonly place: number | null;
  /** 하한보다 낮게 넣었다. 하한을 모르면 false다. */
  readonly low: boolean;
  readonly won: boolean;
  /** 내 사업장이면 그 번호다. */
  readonly businessId: string | null;
}

type Opened = Extract<MyAuctionOutcomeV1Response, { state: 'opened' }>;

interface RosterPoint {
  readonly party: string;
  readonly rate: Rate;
}

/** 명단에는 낙찰 표시가 없다. 내 사업장의 낙찰은 서버가 말하고, 다른 업체는 낙찰값과 같은 값을 넣은 곳이 하나일 때만 안다. */
function winnerOf(
  { outcome, rows }: Opened,
  points: readonly RosterPoint[],
  businesses: readonly OwnBusiness[]
): string | null {
  if (outcome.state !== 'awarded') return null;
  const mine = rows.find(({ result }) => result === 'won');
  if (mine !== undefined)
    return (
      businesses.find(({ businessId }) => businessId === mine.businessId)?.supplierPartyId ?? null
    );
  const winning = outcome.winning === null ? null : rateOf(outcome.winning.rate.value).at;
  const parties = new Set(
    points.flatMap(({ party, rate }) => (rate.at === winning ? [party] : []))
  );
  const [only] = parties;
  return parties.size === 1 && only !== undefined ? only : null;
}

type Priced = {
  readonly row: { readonly amount: { readonly amount: string } | null };
  readonly rate: Rate;
};

/** 낮은 값부터다. 몇 원 차이는 %가 같아진다. 그때는 하한미달을 먼저 두고, 그다음 금액이 낮은 줄을 먼저 둔다. */
function byValue(left: Priced, right: Priced): number {
  const apart = left.rate.at - right.rate.at;
  if (apart !== 0) return apart;
  const low = Number(right.rate.low === true) - Number(left.rate.low === true);
  if (low !== 0 || left.row.amount === null || right.row.amount === null) return low;
  return compareDecimals(left.row.amount.amount, right.row.amount.amount);
}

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
  const floor = outcome.floor === null ? null : rateOf(outcome.floor.rate.value);
  const rows = roster.rows
    .flatMap((row) =>
      row.rate === null ? [] : [{ row, rate: bidRateOf(row.rate.value, row.belowFloor) }]
    )
    .toSorted(byValue);
  const points = rows.map(({ row, rate }) => ({ party: row.supplierPartyId, rate }));
  const standing = points.filter(({ rate }) => !isLow(rate, floor));
  const winner = winnerOf(outcome, standing, businesses);
  // 낙찰 업체가 여러 번 적혔으면 하한 이상인 가장 낮은 줄이 낙찰이다.
  const winning = points.findIndex(({ party, rate }) => party === winner && !isLow(rate, floor));
  return rows.map(({ row, rate }, index): RosterRow => {
    return {
      key: `${row.supplierPartyId}-${index}`,
      party: row.supplierPartyId,
      name: firmNameOf(row.name),
      rate,
      amount: row.amount?.amount ?? null,
      place:
        floor === null || isLow(rate, floor)
          ? null
          : placeAmong(rate, floor, points, row.supplierPartyId),
      low: isLow(rate, floor),
      won: index === winning,
      businessId: own.get(row.supplierPartyId) ?? null
    };
  });
}

/** 한 사업장이 두 번 적힌 명단에서는 낙찰한 줄이, 없으면 가장 낮은 줄이 결과다. */
export function ownRowIn(rows: readonly RosterRow[], businessId: string): RosterRow | null {
  const own = rows.filter((row) => row.businessId === businessId);
  return own.find((row) => row.won) ?? own[0] ?? null;
}
