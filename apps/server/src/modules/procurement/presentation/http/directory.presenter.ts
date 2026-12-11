/** @module 책임: 머리 검색 결과를 공개 V1 응답으로 직렬화하는 순수 presenter다(#321). */
import type { SearchDirectoryV1Response } from "@eatbid/contracts";

import { bidRateWire, bigintText, codeReferenceWire, instantText } from "../../../../platform/http/wire";
import type { SearchDirectoryResult } from "../../application/search-directory";

export function toSearchDirectoryResponse(result: SearchDirectoryResult): SearchDirectoryV1Response {
  return {
    query: { q: result.q, kind: result.kind },
    asOf: instantText(result.asOf),
    organizations: result.organizations === null ? null : {
      totalCount: result.organizations.totalCount,
      rows: result.organizations.rows.map((row) => ({
        organizationId: bigintText(row.organizationId),
        label: row.label,
        openAuctionCount: row.openAuctionCount,
        openAuctions: row.openAuctions.map((auction) => ({
          auctionAttemptId: bigintText(auction.auctionAttemptId),
          title: auction.title,
          displayBidNo: auction.displayBidNo,
          closesAt: instantText(auction.closesAt),
          floorRate: bidRateWire(auction.floorRate),
        })),
      })),
    },
    areas: result.areas === null ? null : {
      totalCount: result.areas.totalCount,
      // 수를 센 조건을 줄과 함께 싣는다. 화면이 `지난 12달 공고 N건`을 쓰는 근거다(AGENTS 7).
      window: { fromMonth: result.areas.window.fromMonth, throughMonth: result.areas.window.throughMonth },
      floorRate: bidRateWire(result.areas.floorRate),
      roundSummaryBuildId: bigintText(result.areas.roundSummaryBuildId),
      rows: result.areas.rows.map((row) => ({ area: codeReferenceWire(row.area), auctionCount: row.auctionCount })),
    },
    auctions: result.auctions === null ? null : {
      totalCount: result.auctions.totalCount,
      rows: result.auctions.rows.map((row) => ({
        auctionAttemptId: bigintText(row.auctionAttemptId),
        displayBidNo: row.displayBidNo,
        title: row.title,
        organization: row.organizationId === null
          ? null
          : { organizationId: bigintText(row.organizationId), label: row.organizationLabel },
        announcedAt: instantText(row.announcedAt),
        deadlineAt: instantText(row.deadlineAt),
        openedAt: instantText(row.openedAt),
      })),
    },
  };
}
