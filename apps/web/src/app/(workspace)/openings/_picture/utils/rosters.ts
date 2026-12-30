/**
 * @module 책임: 여러 공고의 명단 응답을 넣은 순서의 표시 재료로 바꾼다. 하한미달은 하루 응답이 센 수만큼 낮은 금액부터이고, 화면이 %로 다시 판정하지
 * 않는다. 명단에는 낙찰 표시가 없어, 어느 줄이 낙찰인지 하나로 정해질 때만 낙찰로 본다.
 */
import type { AuctionRostersV1Response } from '@eatbid/contracts/api/v1/auctions';

import type { DayItem } from '@/app/(workspace)/openings/_utils/day-view';
import { compareDecimals } from '@/shared/lib/decimal-sum';
import { compareInstants } from '@/shared/lib/instant-clock';

export interface RosterEntry {
  readonly percent: number;
  readonly belowFloor: boolean;
  readonly won: boolean;
  /** 내 사업장이 넣은 값이면 그 사업장이다. */
  readonly businessId: string | null;
}

/** 공고마다의 명단이다. 넣은 순서대로다. */
export type RostersInOrder = ReadonlyMap<string, readonly RosterEntry[]>;

type Bundle = AuctionRostersV1Response['rosters'][number];
type Row = Extract<Bundle, { state: 'observed' }>['rows'][number];

/** @param businessOf 등록 사업장에 이어진 원천 업체 id로 사업장을 찾는다. 이름으로 찾지 않는다(AGENTS 2). */
export function rostersInOrder(
  rosters: readonly Bundle[],
  items: readonly DayItem[],
  businessOf: ReadonlyMap<string, string>
): RostersInOrder {
  const byId = new Map(items.map((item) => [item.notice.auctionId, item]));
  const listed = new Map<string, readonly RosterEntry[]>();
  for (const roster of rosters) {
    const item = byId.get(roster.auctionId);
    if (roster.state !== 'observed' || item === undefined) continue;
    const below = lowest(roster.rows, item.notice.belowFloorCount ?? 0);
    const winner = winnerOf(roster.rows, item, businessOf);
    const entries = roster.rows.toSorted(bySubmission).flatMap((row) =>
      row.rate === null
        ? []
        : [
            {
              percent: Number(row.rate.value),
              belowFloor: below.has(row),
              won: row === winner,
              businessId: businessOf.get(row.supplierPartyId) ?? null
            }
          ]
    );
    listed.set(roster.auctionId, entries);
  }
  return listed;
}

/** 내 사업장의 낙찰은 서버가 말한다. 다른 업체는 낙찰률과 같은 값을 넣은 곳이 하나일 때만 안다. */
function winnerOf(
  rows: readonly Row[],
  { notice, mine }: DayItem,
  businessOf: ReadonlyMap<string, string>
): Row | null {
  const same = rows.filter(
    ({ rate }) => rate !== null && Number(rate.value) === notice.award.rate.percent
  );
  const won = mine?.entries.find((entry) => entry.won);
  if (won === undefined) return same.length === 1 ? (same[0] ?? null) : null;
  // 한 업체가 여러 값을 낸 공고가 있다. 낙찰률과 같은 값을 먼저 고른다.
  const own = ({ supplierPartyId }: Row) => businessOf.get(supplierPartyId) === won.businessId;
  return same.find(own) ?? rows.find(own) ?? null;
}

function lowest(rows: readonly Row[], count: number): ReadonlySet<Row> {
  const priced = rows.filter((row) => row.amount !== null);
  return new Set(
    priced
      .toSorted((left, right) =>
        compareDecimals(left.amount?.amount ?? '0', right.amount?.amount ?? '0')
      )
      .slice(0, count)
  );
}

/** 넣은 시각을 모르는 줄은 맨 뒤에 둔다. */
function bySubmission(left: Row, right: Row): number {
  if (left.submittedAt === null || right.submittedAt === null)
    return Number(left.submittedAt === null) - Number(right.submittedAt === null);
  return compareInstants(left.submittedAt, right.submittedAt);
}
