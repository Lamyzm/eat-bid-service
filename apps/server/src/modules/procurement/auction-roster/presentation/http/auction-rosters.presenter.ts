/** @module 책임: 여러 공고의 명단 application record를 공개 V1 wire(`AuctionRostersV1Response`)로 옮기는 순수 presenter다(#1245). */
import { moneyCodec, type AuctionRosterBundleWire, type AuctionRostersV1Response } from "@eatbid/contracts";
import { z } from "zod";

import { baseRelativeBidRateWire, bigintText, instantText, martBuildLineageWire } from "../../../../../platform/http/wire";
import type { AuctionRosterBundleView, AuctionRostersRecord } from "../../application/list-auction-rosters";

/** 물은 요청에만 싣는 칸이다. 옛 화면은 모르는 칸이 오면 응답을 버린다. */
interface RosterColumns {
  readonly belowFloor: boolean;
}

function rosterWire(roster: AuctionRosterBundleView, columns: RosterColumns): AuctionRosterBundleWire {
  const auctionId = bigintText(roster.auctionAttemptId);
  if (roster.state !== "observed") return { auctionId, state: roster.state };
  return {
    auctionId,
    state: "observed",
    rows: roster.rows.map((row) => ({
      supplierPartyId: bigintText(row.supplierPartyId),
      name: row.name,
      amount: row.amount === null ? null : z.encode(moneyCodec, row.amount),
      rate: baseRelativeBidRateWire(row.rate),
      ...(columns.belowFloor ? { belowFloor: row.belowFloor } : {}),
      rank: row.rank,
      submittedAt: row.submittedAt === null ? null : instantText(row.submittedAt),
    })),
  };
}

export function toAuctionRostersResponse(record: AuctionRostersRecord, columns: RosterColumns): AuctionRostersV1Response {
  return {
    rosters: record.rosters.map((roster) => rosterWire(roster, columns)),
    meta: { asOf: instantText(record.asOf), roundSummaryBuild: martBuildLineageWire(record.lineage) },
  };
}
