/** @module 책임: 머리 찾기 record와 opt-in 업체 묶음을 공개 응답 wire(숫자 id는 십진 문자열, 시각은 UTC 문자열)로 옮긴다(#938·#1005). */
import type { HeadSearchFirmsWire, HeadSearchV1Response } from "@eatbid/contracts";

import { bigintText, codeReferenceWire, instantText } from "../../../../platform/http/wire";
import type { Gated } from "../../application/firm-failures";
import type { HeadSearchRecord } from "../../application/head-search";
import type { FirmSearchPreviewRecord } from "../../application/search-firms";
import { toFirmSearchRowWire } from "./firm-detail.presenter";

function firmsWire(firms: Gated<FirmSearchPreviewRecord>): HeadSearchFirmsWire {
  if (firms.kind === "no-pass") return { state: "no-pass" };
  return { state: "ready", rows: firms.value.rows.map(toFirmSearchRowWire), totalCount: firms.value.totalCount };
}

/** `firms`가 null이면(업체 묶음을 청하지 않은 요청) 응답에 key를 싣지 않는다 — 옛 web의 strict 응답이 그대로 받는다. */
export function toHeadSearchResponse(record: HeadSearchRecord, firms: Gated<FirmSearchPreviewRecord> | null = null): HeadSearchV1Response {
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
    ...(firms === null ? {} : { firms: firmsWire(firms) }),
    meta: { asOf: instantText(record.asOf) },
  };
}
