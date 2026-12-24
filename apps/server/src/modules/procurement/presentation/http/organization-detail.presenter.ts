/** @module 책임: 학교(구매기관) 상세 record 셋(머리·요약, 자주 넣는 업체, 내 성적)을 공개 V1 응답으로 옮기는 순수 presenter다. */
import {
  moneyCodec,
  type MyOrganizationRecordV1Response,
  type OrganizationBiddersV1Response,
  type OrganizationProfileV1Response,
} from "@eatbid/contracts";
import { z } from "zod";

import { bigintText, codeReferenceWire, collectedResultsWire, instantText, martBuildLineageWire } from "../../../../platform/http/wire";
import type { OrganizationBiddersRecord, OrganizationProfileRecord } from "../../application/organization-detail";
import type { MyOrganizationRecord } from "../../application/organization-record";

export function toOrganizationProfileResponse(record: OrganizationProfileRecord): OrganizationProfileV1Response {
  return {
    organization: { organizationId: bigintText(record.head.organizationId), name: record.head.name, type: record.head.type },
    eligibilityAreas: record.areas.map((area) => ({ area: codeReferenceWire(area.area), auctionCount: area.auctionCount })),
    summary: {
      auctionCount: record.summary.auctionCount,
      participants: { median: record.summary.participantMedian, sampleCount: record.summary.participantSampleCount },
      baseAmount: {
        median: record.summary.baseAmountMedian === null ? null : z.encode(moneyCodec, record.summary.baseAmountMedian),
        sampleCount: record.summary.baseAmountSampleCount,
      },
    },
    meta: {
      asOf: instantText(record.asOf),
      window: record.window,
      roundSummaryBuild: martBuildLineageWire(record.roundSummaryLineage),
      eligibilityRoundBuild: martBuildLineageWire(record.eligibilityRoundLineage),
    },
  };
}

/** 거른 품목만 되돌려 싣는다(AGENTS 7). 거르지 않은 요청의 meta는 옛 꼴 그대로다. */
function itemFilterMeta(filter: OrganizationBiddersRecord["itemFilter"]): Pick<OrganizationBiddersV1Response["meta"], "items" | "itemUnknown"> {
  if (filter.kind === "all") return {};
  if (filter.kind === "unknown") return { itemUnknown: "only" };
  return { items: [...filter.atoms], ...(filter.unknown ? { itemUnknown: "include" as const } : {}) };
}

export function toOrganizationBiddersResponse(
  record: OrganizationBiddersRecord,
  options: { readonly includeCollected: boolean },
): OrganizationBiddersV1Response {
  return {
    bidders: record.bidders.map((bidder) => ({
      supplierPartyId: bigintText(bidder.supplierPartyId),
      name: bidder.name,
      bidCount: bidder.bidCount,
      wonCount: bidder.wonCount,
      ...(bidder.floorSplit === undefined
        ? {}
        : { aboveFloorCount: bidder.floorSplit.above, belowFloorCount: bidder.floorSplit.below, undeterminedCount: bidder.floorSplit.undetermined }),
    })),
    meta: {
      asOf: instantText(record.asOf),
      window: record.window,
      lineage: martBuildLineageWire(record.rounds?.lineage ?? null),
      auctionCount: record.auctionCount,
      bidderCount: record.bidderCount,
      ...itemFilterMeta(record.itemFilter),
      ...(record.roundSummaryLineage === undefined ? {} : { roundSummaryBuild: martBuildLineageWire(record.roundSummaryLineage) }),
      ...(options.includeCollected ? { collected: collectedResultsWire(record.rounds?.source ?? null) } : {}),
    },
  };
}

export function toMyOrganizationRecordResponse(record: MyOrganizationRecord): MyOrganizationRecordV1Response {
  return {
    businesses: record.businesses.map((business) => ({
      businessId: bigintText(business.registeredBusinessId),
      linked: business.linked,
      enteredCount: business.enteredCount,
      wonCount: business.wonCount,
    })),
    totals: record.totals,
    meta: {
      asOf: instantText(record.asOf),
      calculationVersion: record.calculationVersion,
      window: record.window,
      roundSummaryBuildId: bigintText(record.roundSummaryBuildId),
    },
  };
}
