/**
 * @module 책임: 물은 공고 id 가운데 지금 열린 공고를 물은 순서대로 열린 공고 스냅숏에서 읽는 한 규칙을 소유한다 — 넣을 공고 보이는 쪽 값과 공고
 * 상세 개찰 전 값이 같은 공고 줄(참여 수·관측 시각·마감)을 보고 값을 고르게 한다.
 */
import type { Temporal } from "@eatbid/domain";

import type { MartBuildLineage } from "../../../application/mart-build-lineage";
import type { OpenAuctionReader, OpenAuctionRecord } from "../../../application/open-auction-reader";

/** 지역·품목 조건을 걸지 않는다. 그 사이 마감·취소된 공고는 빠진다. */
export async function openAuctionsById(
  reader: OpenAuctionReader,
  asOf: Temporal.Instant,
  ids: readonly bigint[],
): Promise<{ readonly auctions: readonly OpenAuctionRecord[]; readonly snapshotLineage: MartBuildLineage | null }> {
  if (ids.length === 0) return { auctions: [], snapshotLineage: null };
  const listing = await reader.listOpen({
    asOf,
    sidoCodeValueId: null,
    sigunguCodeValueIds: null,
    includeUnknownRegion: false,
    eligibilityAreaCodeValueIds: null,
    itemAtoms: null,
    includeUnknownItem: false,
    searchText: null,
    onlyWithoutBids: false,
    closesWithinHours: null,
    closesOnKst: null,
    announcedOnKst: null,
    baseAmountMin: null,
    baseAmountMax: null,
    cursor: null,
    limit: ids.length,
    auctionAttemptIds: ids,
  });
  if (listing.kind !== "page") throw new Error("cursor 없이 보낸 목록 조회가 cursor 오류를 냈다");
  const byId = new Map(listing.page.auctions.map((auction) => [auction.auctionAttemptId, auction]));
  return { auctions: ids.flatMap((id) => byId.get(id) ?? []), snapshotLineage: listing.page.snapshotLineage };
}
