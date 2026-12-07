/**
 * @module 책임: 확장이 eaT 화면에서 읽은 공고번호-차수 하나를 열린 공고 스냅샷의 공고 하나로 잇는 규칙을 소유한다. 값 조회와 eaT 관측
 * 남기기가 같은 규칙을 써야, 패널이 값을 본 공고와 관측을 남긴 공고가 갈리지 않는다.
 */
import type { Temporal } from "@eatbid/domain";

import type { OpenAuctionReader, OpenAuctionRecord } from "./open-auction-reader";

/** 공고번호 하나로 찾는 열린 공고는 많아야 한둘이다. 검색은 부분일치라 다른 번호를 품은 행이 섞일 수 있어 넉넉히 받고 정확히 거른다. */
const LOOKUP_LIMIT = 20;

/**
 * 공고번호가 정확히 같은 열린 공고 하나를 찾는다. 둘 이상이면 고르지 않는다 — 한 번호가 두 공고를 가리키는 것은 관측 이상이고, 하나를
 * 골라 값을 내거나 관측을 붙이면 다른 공고의 사실이 된다(AGENTS 3).
 */
export async function findOpenAuctionByBidNo(
  auctions: OpenAuctionReader,
  asOf: Temporal.Instant,
  bidNo: string,
): Promise<OpenAuctionRecord | null> {
  const listing = await auctions.listOpen({
    asOf,
    sidoCodeValueId: null,
    sigunguCodeValueIds: null,
    includeUnknownRegion: false,
    eligibilityAreaCodeValueIds: null,
    itemAtoms: null,
    includeUnknownItem: false,
    searchText: bidNo,
    onlyWithoutBids: false,
    closesWithinHours: null,
    closesOnKst: null,
    announcedOnKst: null,
    baseAmountMin: null,
    baseAmountMax: null,
    cursor: null,
    limit: LOOKUP_LIMIT,
  });
  if (listing.kind !== "page") throw new Error("cursor 없이 보낸 목록 조회가 cursor 오류를 냈다");
  const matches = listing.page.auctions.filter((candidate) => candidate.displayBidNo === bidNo);
  return matches.length === 1 ? matches[0]! : null;
}
