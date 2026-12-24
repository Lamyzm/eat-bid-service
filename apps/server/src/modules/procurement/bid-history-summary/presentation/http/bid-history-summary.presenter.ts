/** @module 책임: 지난 1년 넣은 공고 요약 record를 공개 V1 응답(합친 수·사업장마다의 수·창·계보 셋)으로 직렬화하는 순수 presenter다(#1325). */
import type { BidHistoryTally, MyBidHistorySummaryV1Response } from "@eatbid/contracts";

import { bigintText, codeReferenceWire, instantText, martBuildLineageWire } from "../../../../../platform/http/wire";
import type { BidHistoryOutcome, MyBidHistorySummaryRecord } from "../../application/summarize-my-bid-history";

/** 수를 못 낸 범위는 0과 빈 목록이다. 0이 "넣은 적 없음"인지 "알 수 없음"인지는 `state`가 말한다. */
function tallyWire(outcome: BidHistoryOutcome): BidHistoryTally {
  if (outcome.state !== "counted") {
    return { state: outcome.state, noticeCount: 0, areas: [], unknownAreaCount: 0, items: [], emptyItemCount: 0, unknownItemCount: 0 };
  }
  const { tally } = outcome;
  return {
    state: outcome.state,
    noticeCount: tally.noticeCount,
    areas: tally.areas.map((entry) => ({ area: codeReferenceWire(entry.area), count: entry.count })),
    unknownAreaCount: tally.unknownAreaCount,
    items: tally.items.map((entry) => ({ itemCodeValueId: bigintText(entry.itemCodeValueId), item: entry.item, count: entry.count })),
    emptyItemCount: tally.emptyItemCount,
    unknownItemCount: tally.unknownItemCount,
  };
}

export function toMyBidHistorySummaryResponse(record: MyBidHistorySummaryRecord): MyBidHistorySummaryV1Response {
  return {
    window: { openedFrom: instantText(record.window.openedFrom), openedBefore: instantText(record.window.openedBefore) },
    total: tallyWire(record.total),
    businesses: record.businesses.map((business) => ({
      businessId: bigintText(business.registeredBusinessId),
      ...tallyWire(business.outcome),
    })),
    meta: {
      asOf: instantText(record.asOf),
      calculationVersion: record.calculationVersion,
      firmRoundBuild: martBuildLineageWire(record.firmRoundLineage),
      eligibilityRoundBuild: martBuildLineageWire(record.eligibilityRoundLineage),
      roundSummaryBuild: martBuildLineageWire(record.roundSummaryLineage),
    },
  };
}
