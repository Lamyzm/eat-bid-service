/** @module 책임: `내 지역 다른 공고` record를 공개 V1 응답으로 옮긴다. */
import type { MyAreaAwardsV1Response } from "@eatbid/contracts";

import { baseRelativeBidRateWire, bigintText, codeReferenceWire, instantText } from "../../../../platform/http/wire";
import type { AreaAwardsRecord } from "../../application/area-awards";

export function toMyAreaAwardsResponse(record: AreaAwardsRecord): MyAreaAwardsV1Response {
  return {
    period: { fromDate: record.fromDate, throughDate: record.throughDate },
    businesses: record.businesses.map((business) => ({ businessId: bigintText(business.registeredBusinessId), areaSource: business.areaSource })),
    areas: record.areas.map((use) => ({ area: codeReferenceWire(use.area), inUse: use.inUse })),
    total: record.total,
    rows: record.rows.map((row) => ({
      auctionId: bigintText(row.auctionAttemptId),
      openedAt: instantText(row.openedAt),
      organization: { organizationId: bigintText(row.organizationId), label: row.organizationLabel },
      displayBidNo: row.displayBidNo,
      title: row.title,
      eligibilityAreas: row.eligibilityAreas.map((area) => codeReferenceWire(area)),
      winner: row.winner === null ? null : { supplierPartyId: bigintText(row.winner.supplierPartyId), name: row.winner.label },
      participantCount: row.participantCount,
      awardedRate: row.awarded === null ? null : baseRelativeBidRateWire(row.awarded.rate),
    })),
    nextCursor: bigintText(record.nextCursor),
    meta: {
      asOf: instantText(record.asOf),
      calculationVersion: record.calculationVersion,
      roundSummaryBuildId: bigintText(record.roundSummaryBuildId),
    },
  };
}
