/** @module 책임: 넣을 공고 보이는 쪽 값·최근 넣은 지역 application record를 공개 V1 wire로 옮기는 순수 presenter다(#1246). */
import type {
  MyNoticeValueStatesV1Response,
  MyNoticeValuesV1Response,
  MyRecentBidAreasV1Response,
  NoticeNationalValueWire,
  NoticeValueCellWire,
  NoticeValueSummaryWire,
} from "@eatbid/contracts";

import { bigintText, codeReferenceWire, instantText, martBuildLineageWire } from "../../../../../platform/http/wire";
import { businessValueMethodWire } from "../../../presentation/http/business-bid-value.presenter";
import { learnedPositionWire } from "../../../presentation/http/learned-pick.presenter";
import { businessValueModelsWire } from "../../../presentation/http/value-models.presenter";
import type { MyLedgerBusiness } from "../../../application/my-auction-ledger";
import type { MyNoticeValuesRecord, NoticeValueRowRecord } from "../../application/get-my-notice-values";
import type { MyRecentBidAreasRecord } from "../../application/list-my-recent-bid-areas";
import type { NoticeNationalRecord, NoticeValueCellRecord, NoticeValueSummaryRecord } from "../../../shared/notice-value/application/notice-value-cells";

function cellWire(cell: NoticeValueCellRecord, showsNotOpened: boolean): NoticeValueCellWire {
  if (cell.kind !== "value") return { state: cell.kind === "not-opened" && !showsNotOpened ? "not-computed" : cell.kind };
  const reason = cell.nationalReason;
  return {
    state: "value",
    method: businessValueMethodWire(cell.value.method),
    position: learnedPositionWire(cell.value.position),
    nationalReason: reason === null ? null : reason.kind === "few-bids" ? { reason: "few-bids", bidCount: reason.bidCount } : { reason: "first-item" },
  };
}

function nationalWire(national: NoticeNationalRecord): NoticeNationalValueWire {
  return national.kind === "value" ? { state: "value", position: learnedPositionWire(national.position) } : { state: national.kind };
}

function summaryWire(summary: NoticeValueSummaryRecord, showsNotOpened: boolean): NoticeValueSummaryWire {
  switch (summary.kind) {
    case "business":
      return { kind: "business", position: learnedPositionWire(summary.position) };
    case "business-range":
      return { kind: "business-range", low: learnedPositionWire(summary.low), high: learnedPositionWire(summary.high) };
    case "national":
      return { kind: "national", position: learnedPositionWire(summary.position) };
    default:
      return { kind: "none", reason: summary.reason === "not-opened" && !showsNotOpened ? "not-computed" : summary.reason };
  }
}

function rowWire(row: NoticeValueRowRecord, showsNotOpened: boolean): MyNoticeValuesV1Response["rows"][number] {
  const wire = {
    auctionId: bigintText(row.auctionAttemptId),
    national: nationalWire(row.national),
    businesses: row.businesses.map((entry) => ({ businessId: bigintText(entry.registeredBusinessId), cell: cellWire(entry.cell, showsNotOpened) })),
    summary: summaryWire(row.summary, showsNotOpened),
  };
  return row.valueModels === undefined ? wire : { ...wire, valueModels: row.valueModels.map(businessValueModelsWire) };
}

/** `showsNotOpened`는 `include=not-opened`다. 이 상태를 모르는 옛 web에는 계산 전으로 낸다. */
export function toMyNoticeValuesResponse(record: MyNoticeValuesRecord, showsNotOpened: boolean): MyNoticeValuesV1Response {
  return {
    rows: record.rows.map((row) => rowWire(row, showsNotOpened)),
    businesses: record.businesses.map(businessWire),
    meta: {
      asOf: instantText(record.asOf),
      calculationVersion: record.calculationVersion,
      openAuctionSnapshotBuild: martBuildLineageWire(record.snapshotLineage),
    },
  };
}

/** 공고마다 표 한 칸과 같은 판정만 옮긴다. 금액은 싣지 않는다(#1546). 이 operation은 처음부터 `not-opened`를 알아 다른 말로 바꾸지 않는다. */
export function toMyNoticeValueStatesResponse(record: MyNoticeValuesRecord): MyNoticeValueStatesV1Response {
  return {
    rows: record.rows.map((row) => ({
      auctionId: bigintText(row.auctionAttemptId),
      state: row.summary.kind === "none" ? row.summary.reason : "value",
    })),
    meta: {
      asOf: instantText(record.asOf),
      calculationVersion: record.calculationVersion,
      openAuctionSnapshotBuild: martBuildLineageWire(record.snapshotLineage),
    },
  };
}

/** 두 응답의 `businesses[]`다. 원본 업체로 이어지지 않은 사업장은 명단 기록이 없어 값·지역을 세지 못한다는 것을 `linked`로 말한다. */
function businessWire(business: MyLedgerBusiness): { businessId: string; linked: boolean } {
  return { businessId: bigintText(business.registeredBusinessId), linked: business.supplierPartyId !== null };
}

export function toMyRecentBidAreasResponse(record: MyRecentBidAreasRecord): MyRecentBidAreasV1Response {
  return {
    areas: record.areas.map((entry) => ({ area: codeReferenceWire(entry.area), count: entry.count })),
    window: { openedFrom: instantText(record.window.openedFrom), openedBefore: instantText(record.window.openedBefore) },
    businesses: record.businesses.map(businessWire),
    meta: {
      asOf: instantText(record.asOf),
      calculationVersion: record.calculationVersion,
      firmRoundBuild: martBuildLineageWire(record.firmRoundLineage),
      eligibilityRoundBuild: martBuildLineageWire(record.eligibilityRoundLineage),
    },
  };
}
