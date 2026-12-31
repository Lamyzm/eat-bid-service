/** @module 책임: 개찰 전 넣은 공고 application record를 공개 V1 wire로 옮기는 순수 presenter다(#1334). */
import { z } from "zod";
import { moneyCodec, type MyEnteredAuctionsV1Response } from "@eatbid/contracts";

import { baseRelativeBidRateWire, bigintText, instantText } from "../../../../../platform/http/wire";
import type { MyEnteredAuctionRecord, MyEnteredAuctionsRecord } from "../../application/list-my-entered-auctions";

/** `showsAmounts`는 `include=amounts`다. 보내지 않은 옛 web은 모르는 key를 받으면 응답 전체를 거절하므로 key 자체를 싣지 않는다(#1546). */
export function toMyEnteredAuctionsResponse(record: MyEnteredAuctionsRecord, showsAmounts: boolean): MyEnteredAuctionsV1Response {
  return {
    auctions: record.auctions.map((auction) => ({
      auctionId: bigintText(auction.auctionAttemptId),
      businessIds: auction.bids.map((bid) => bigintText(bid.registeredBusinessId)),
      observedAt: instantText(auction.observedAt),
      ...(showsAmounts ? { amounts: auction.bids.map(amountWire) } : {}),
    })),
    truncated: record.truncated,
    meta: { asOf: instantText(record.asOf) },
  };
}

function amountWire(bid: MyEnteredAuctionRecord["bids"][number]) {
  return {
    businessId: bigintText(bid.registeredBusinessId),
    amount: z.encode(moneyCodec, bid.amount),
    rate: baseRelativeBidRateWire(bid.rate),
  };
}
