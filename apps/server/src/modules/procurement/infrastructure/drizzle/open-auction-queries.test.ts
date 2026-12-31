import { describe, expect, test } from "bun:test";
import { Temporal } from "@eatbid/domain";
import { PgDialect } from "drizzle-orm/pg-core";

import type { OpenAuctionQuery } from "../../application/open-auction-reader";
import { pageQuery } from "./open-auction-queries";

const query: OpenAuctionQuery = {
  asOf: Temporal.Instant.from("2026-12-25T01:00:00Z"),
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
  limit: 100,
};

const joins = (sql: string): number => sql.match(/\bjoin\b/gu)?.length ?? 0;
const render = (extra: Partial<OpenAuctionQuery>): string => new PgDialect().sqlToQuery(pageQuery({ ...query, ...extra })).sql;

describe("열린 공고 목록 SQL에 덧붙이는 칸", () => {
  test("eaT 공고 id를 묻지 않은 요청은 원장을 조인하지 않는다", () => {
    const asked = render({ includeExternalBidId: true });
    const notAsked = render({});
    // 목록은 원장 전체보다 훨씬 자주 읽힌다. 묻지 않은 화면까지 조인을 치르지 않게 조인 수로 지킨다.
    expect(joins(asked)).toBe(joins(notAsked) + 1);
    expect(asked).toContain("join core.auction_attempt listed_attempt");
    expect(notAsked).not.toContain("listed_attempt");
    expect(notAsked).toContain("null::text as external_bid_id");
  });
});
