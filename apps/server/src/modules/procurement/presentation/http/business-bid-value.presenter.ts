/** @module 책임: 사업장 하나·eaT 공고 하나 값 application record를 공개 V1 응답으로 직렬화하는 순수 presenter다. */
import type { BusinessBidValueAuctionWire, BusinessBidValueV1Response } from "@eatbid/contracts";

import { bidRateWire, bigintText, instantText } from "../../../../platform/http/wire";
import type { BusinessBidValueRecord } from "../../application/get-business-bid-value";
import type { OpenAuctionRecord } from "../../application/open-auction-reader";
import { learnedFirmCellWire } from "./learned-pick.presenter";

function auctionWire(auction: OpenAuctionRecord): BusinessBidValueAuctionWire {
  return {
    auctionId: bigintText(auction.auctionAttemptId),
    displayBidNo: auction.displayBidNo,
    organizationLabel: auction.organization?.label ?? null,
    floorRate: bidRateWire(auction.floorRate),
    closesAt: instantText(auction.closesAt),
  };
}

export function toBusinessBidValueResponse(record: BusinessBidValueRecord): BusinessBidValueV1Response {
  switch (record.state) {
    case "auction-not-found": return { state: "auction-not-found" };
    case "business-not-enabled": return { state: "business-not-enabled", auction: auctionWire(record.auction) };
    default: return {
      state: "evaluated",
      auction: auctionWire(record.auction),
      value: record.value === null ? null : learnedFirmCellWire(record.value),
    };
  }
}
