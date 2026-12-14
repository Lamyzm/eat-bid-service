/** @module 책임: 넣을 공고 조건 건수·바뀐 줄 application record를 공개 V1 응답으로 옮기는 순수 presenter다. */
import type { MyBidBoardArrivalsV1Response, MyBidBoardFacetsV1Response } from "@eatbid/contracts";

import { bigintText, instantText } from "../../../../platform/http/wire";
import type { MyBidBoardFacetsRecord } from "../../application/get-my-bid-board-facets";
import type { MyBidBoardArrivalsRecord } from "../../application/list-my-bid-board-arrivals";

export function toMyBidBoardFacetsResponse(record: MyBidBoardFacetsRecord): MyBidBoardFacetsV1Response {
  return {
    asOf: instantText(record.asOf),
    openAuctionBuildId: bigintText(record.openAuctionBuildId),
    total: record.total,
    byBusiness: record.byBusiness.map((entry) => ({ businessId: bigintText(entry.businessId), count: entry.count })),
    byArea: record.byArea.map((entry) => ({ eligibilityAreaId: bigintText(entry.eligibilityAreaId), count: entry.count })),
    byItem: record.byItem.map((entry) => ({ item: entry.item, count: entry.count })),
    byDue: record.byDue.map((entry) => ({ due: entry.due, count: entry.count })),
  };
}

export function toMyBidBoardArrivalsResponse(record: MyBidBoardArrivalsRecord): MyBidBoardArrivalsV1Response {
  if (record.kind === "reload") return { kind: "reload", asOf: instantText(record.asOf) };
  return {
    kind: "rows",
    ids: record.ids.map((entry) => ({ auctionId: bigintText(entry.auctionAttemptId), arrivedAt: instantText(entry.arrivedAt) })),
    throughBuildId: bigintText(record.throughBuildId),
    asOf: instantText(record.asOf),
  };
}
