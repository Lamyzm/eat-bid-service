/** @module 책임: 개찰 전 넣은 공고 application record를 공개 V1 wire로 옮기는 순수 presenter다(#1334). */
import type { MyEnteredAuctionsV1Response } from "@eatbid/contracts";

import { bigintText, instantText } from "../../../../../platform/http/wire";
import type { MyEnteredAuctionsRecord } from "../../application/list-my-entered-auctions";

export function toMyEnteredAuctionsResponse(record: MyEnteredAuctionsRecord): MyEnteredAuctionsV1Response {
  return {
    auctions: record.auctions.map((auction) => ({
      auctionId: bigintText(auction.auctionAttemptId),
      businessIds: auction.registeredBusinessIds.map((id) => bigintText(id)),
      observedAt: instantText(auction.observedAt),
    })),
    truncated: record.truncated,
    meta: { asOf: instantText(record.asOf) },
  };
}
