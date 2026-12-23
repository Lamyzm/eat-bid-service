/**
 * @module 책임: 여러 공고의 명단(`listAuctionRosters`) use case — 물은 순서대로 공고마다 명단·대기·없음을 가르고, 명단 줄의 투찰을 장부와 같은 셈으로
 * 기초금액 대비 %로 옮긴다 — 를 소유한다(#1245).
 */
import { Temporal, type BaseRelativeBidRate, type Clock, type Money } from "@eatbid/domain";
import { Effect } from "effect";

import { baseRelativeOf } from "../../application/auction-ledger-row";
import { ROSTER_PUBLISH_DELAY } from "../../application/auction-outcome";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import type { MartBuildLineage } from "../../application/mart-build-lineage";
import type { AuctionRosterBundleRead, AuctionRosterBundleReader } from "./auction-roster-bundle-reader";

export interface AuctionRosterBundleRowView {
  readonly supplierPartyId: bigint;
  readonly name: string | null;
  readonly amount: Money | null;
  readonly rate: BaseRelativeBidRate | null;
  readonly rank: number | null;
  readonly submittedAt: Temporal.Instant | null;
}

export type AuctionRosterBundleView =
  | { readonly auctionAttemptId: bigint; readonly state: "observed"; readonly rows: readonly AuctionRosterBundleRowView[] }
  | { readonly auctionAttemptId: bigint; readonly state: "pending" | "not-found" };

export interface AuctionRostersRecord {
  readonly asOf: Temporal.Instant;
  readonly rosters: readonly AuctionRosterBundleView[];
  readonly lineage: MartBuildLineage | null;
}

/**
 * 명단은 개찰 + 20분이 지나고 명단 블록을 관측한 공고에만 싣는다 — 결과 화면과 같은 경계라 같은 공고의 명단이 몇 분 사이 보였다 숨었다 하지
 * 않는다(12-14 결정 9). 투찰 %는 장부의 `baseRelativeOf`다(투찰률 × 예정가격 ÷ 기초금액). 예정가격을 모르면 %만 null이고 금액은 그대로 싣는다.
 */
function viewOf(read: AuctionRosterBundleRead, asOf: Temporal.Instant): AuctionRosterBundleView {
  const { openedAt } = read;
  const published = openedAt !== null && Temporal.Instant.compare(asOf, openedAt.add(ROSTER_PUBLISH_DELAY)) >= 0;
  if (!published || !read.rosterObserved) return { auctionAttemptId: read.auctionAttemptId, state: "pending" };
  return {
    auctionAttemptId: read.auctionAttemptId,
    state: "observed",
    rows: read.rows.map((row) => ({
      supplierPartyId: row.supplierPartyId,
      name: row.name,
      amount: row.submittedAmount,
      rate: row.bidRate === null || read.plannedAmount === null ? null : baseRelativeOf(row.bidRate, read.plannedAmount, read.baseAmount),
      rank: row.rank,
      submittedAt: row.submittedAt,
    })),
  };
}

export class ListAuctionRosters {
  constructor(private readonly reader: AuctionRosterBundleReader, private readonly clock: Clock) {}

  execute(auctionAttemptIds: readonly bigint[]): Effect.Effect<AuctionRostersRecord, ProcurementDependencyUnavailable> {
    return Effect.tryPromise({
      try: async () => {
        // 요청당 시각을 한 번 읽는다(AGENTS 17). 물은 순서를 지키고 겹친 id는 한 번이다.
        const asOf = this.clock.now();
        const ids = [...new Set(auctionAttemptIds)];
        const read = await this.reader.readRosters(ids);
        const byId = new Map(read.rosters.map((roster) => [roster.auctionAttemptId, roster]));
        return {
          asOf,
          lineage: read.lineage,
          rosters: ids.map((id) => {
            const roster = byId.get(id);
            return roster === undefined ? { auctionAttemptId: id, state: "not-found" as const } : viewOf(roster, asOf);
          }),
        };
      },
      catch: (cause) => new ProcurementDependencyUnavailable(cause),
    });
  }
}
