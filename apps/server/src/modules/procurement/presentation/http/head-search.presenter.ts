/** @module 책임: 머리 찾기 record를 공개 응답 wire(숫자 id는 십진 문자열, 시각은 UTC 문자열)로 옮긴다(#938). */
import type { HeadSearchV1Response } from "@eatbid/contracts";

import { bigintText, codeReferenceWire, instantText } from "../../../../platform/http/wire";
import type { HeadSearchRecord } from "../../application/head-search";

export function toHeadSearchResponse(record: HeadSearchRecord): HeadSearchV1Response {
  return {
    areas: record.areas.map((area) => codeReferenceWire(area)),
    organizations: record.organizations.map((entry) => ({
      organizationId: bigintText(entry.organizationId),
      name: entry.name,
      area: entry.area === null ? null : codeReferenceWire(entry.area),
    })),
    auctions: record.auctions.map((auction) => ({
      auctionId: bigintText(auction.auctionId),
      displayBidNumber: auction.displayBidNumber,
      title: auction.title,
      organizationName: auction.organizationName,
      deadlineAt: instantText(auction.deadlineAt),
      openedAt: instantText(auction.openedAt),
    })),
    meta: { asOf: instantText(record.asOf) },
  };
}
