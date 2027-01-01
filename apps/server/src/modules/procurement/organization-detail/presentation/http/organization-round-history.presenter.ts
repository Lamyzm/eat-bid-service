/** @module 책임: 학교의 처음 회차부터의 값과 그 학교에 내가 넣은 값 application record를 공개 V1 wire로 옮기는 순수 presenter다(#1612). */
import type { MyOrganizationBidsV1Response, OrganizationRoundHistoryV1Response } from "@eatbid/contracts";

import { baseRelativeBidRateWire, bigintText, collectedIfAsked, instantText, martBuildLineageWire } from "../../../../../platform/http/wire";
import type { MyOrganizationBidsRecord } from "../../application/list-my-organization-bids";
import type { OrganizationRoundHistoryRecord } from "../../application/list-organization-round-history";

export function toOrganizationRoundHistoryResponse(record: OrganizationRoundHistoryRecord): OrganizationRoundHistoryV1Response {
  return {
    rounds: record.rounds.map((round) => ({
      auctionId: bigintText(round.auctionAttemptId),
      openedAt: instantText(round.openedAt),
      winning: baseRelativeBidRateWire(round.winning),
      floor: baseRelativeBidRateWire(round.floor),
    })),
    meta: {
      asOf: instantText(record.asOf),
      openedBefore: instantText(record.openedBefore),
      lineage: martBuildLineageWire(record.lineage),
      sampleCount: record.sampleCount,
      collected: collectedIfAsked(true, record.basis).collected ?? null,
    },
  };
}

export function toMyOrganizationBidsResponse(record: MyOrganizationBidsRecord): MyOrganizationBidsV1Response {
  return {
    businesses: record.businesses.map((business) => ({
      businessId: bigintText(business.registeredBusinessId),
      linked: business.linked,
      bids: business.bids.map((bid) => ({ auctionId: bigintText(bid.auctionAttemptId), rate: baseRelativeBidRateWire(bid.rate) })),
      sampleCount: business.sampleCount,
    })),
    meta: {
      asOf: instantText(record.asOf),
      openedBefore: instantText(record.openedBefore),
      roundSummaryBuildId: record.roundSummaryBuildId === null ? null : bigintText(record.roundSummaryBuildId),
    },
  };
}
