/**
 * @module 책임: 공고 상세 오른쪽 칸 두 record(열린 공고의 사업장별 값 칸, 개찰된 공고의 사업장별 결과)를 공개 V1 응답으로 옮기는 순수 presenter다.
 * 값 칸은 넣을 공고의 칸 변환을, 결과 줄의 값·eatbid 칸은 장부의 변환을 그대로 쓴다 — 같은 값이 화면마다 다른 꼴로 나가지 않게.
 */
import { businessValueModelsWire } from "./value-models.presenter";
import type { MyAuctionBidValuesV1Response, MyAuctionOutcomeV1Response } from "@eatbid/contracts";

import { bigintText, instantText } from "../../../../platform/http/wire";
import type { MyAuctionBidValuesRecord } from "../../application/auction-bid-values";
import type { LedgerEatbid } from "../../application/auction-ledger-row";
import type { MyAuctionOutcomeRecord } from "../../application/auction-outcome";
import { beforePassWire, valueWire } from "./auction-ledger.presenter";
import { businessCellWire } from "./bid-board-cell.presenter";
import { beforeOpeningWire } from "../../auction-detail/presentation/http/before-opening.presenter";

export function toMyAuctionBidValuesResponse(record: MyAuctionBidValuesRecord, showsNotOpened: boolean): MyAuctionBidValuesV1Response {
  if (record.state === "not-open") return { state: "not-open" };
  return {
    state: "open",
    cells: record.cells.map((entry) => businessCellWire(entry, showsNotOpened)),
    computedAt: instantText(record.computedAt),
    asOf: instantText(record.asOf),
    // `include=value-models`일 때만 key를 싣는다(ADR 0124).
    ...(record.valueModels === undefined ? {} : { valueModels: record.valueModels.map(businessValueModelsWire) }),
  };
}

function eatbidWire(eatbid: LedgerEatbid) {
  return eatbid.state === "value"
    ? { state: "value" as const, value: valueWire(eatbid.value), modelVersion: eatbid.modelVersion }
    : { state: "none" as const, reason: eatbid.reason };
}

export function toMyAuctionOutcomeResponse(record: MyAuctionOutcomeRecord, showsReceiving: boolean): MyAuctionOutcomeV1Response {
  const asOf = instantText(record.asOf);
  // 개찰 전 칸은 물었을 때만 key를 싣는다 — 옛 web의 strict parse가 모르는 key에서 깨진다.
  const beforeOpening = record.state === "opened" || record.beforeOpening === undefined
    ? {}
    : { beforeOpening: beforeOpeningWire(record.beforeOpening, showsReceiving) };
  if (record.state === "not-opened") {
    return {
      state: "not-opened",
      asOf,
      ...(record.rosterExpectedAt === undefined ? {} : { rosterExpectedAt: instantText(record.rosterExpectedAt) }),
      ...beforeOpening,
    };
  }
  if (record.state === "roster-pending") {
    return {
      state: "roster-pending",
      asOf,
      openedAt: instantText(record.openedAt),
      rosterExpectedAt: instantText(record.rosterExpectedAt),
      businessIds: record.businessIds.map((id) => bigintText(id)),
      ...beforeOpening,
    };
  }
  const { outcome } = record;
  return {
    state: "opened",
    asOf,
    openedAt: instantText(record.openedAt),
    outcome: outcome.state === "awarded" ? { state: "awarded", winning: valueWire(outcome.winning) } : { state: outcome.state },
    floor: valueWire(record.floor),
    bidderCount: record.bidderCount,
    rows: record.rows.map((row) => ({
      businessId: bigintText(row.registeredBusinessId),
      result: row.result,
      bid: valueWire(row.bid),
      rank: row.rank === null ? null : { rank: row.rank.rank, of: row.rank.of },
      gapPp: row.gapPp === null ? null : { value: row.gapPp, unit: "percentage-points" },
      shownValue: eatbidWire(row.shownValue),
      sameAsShown: row.sameAsShown,
      // 묻지 않은 요청에는 key 자체를 싣지 않는다 — 옛 web의 strict parse가 모르는 key에서 깨진다.
      ...(row.beforePass === undefined ? {} : { beforePass: beforePassWire(row.beforePass) }),
    })),
    meta: {
      calculationVersion: record.calculationVersion,
      roundSummaryBuildId: bigintText(record.roundSummaryBuildId),
      learnedValueBuild: record.learnedValueBuild === null ? null : {
        buildId: bigintText(record.learnedValueBuild.buildId),
        computedAt: instantText(record.learnedValueBuild.computedAt),
      },
    },
  };
}
