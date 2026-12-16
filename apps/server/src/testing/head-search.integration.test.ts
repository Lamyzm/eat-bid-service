// docker PostgreSQL이 필요한 통합 테스트다. `own-bid.fixture.ts`의 회차 요약 build(601)와 공고 위에 공고번호를 얹는다. 여기서만 확인되는 것은
// SQL이다 — 기관 목록이 활성 build의 기관을 가장 나중 라벨로 부르는지, 공고번호 일련 색인 찾기가 가장 나중 개정본의 번호로만 맞는지(#938).
import { describe, expect, test } from "bun:test";
import { drizzle } from "drizzle-orm/postgres-js";

import { DrizzleHeadSearchReader } from "../modules/procurement/infrastructure/drizzle/drizzle-head-search-reader";
import { disposableDatabase } from "../../fixtures/disposable-database.fixture";
import { ACTIVE_BUILD_ID, seedOwnBid, TARGET_ORGANIZATION_ID } from "../../fixtures/own-bid.fixture";

/**
 * 8101은 개정본 둘(9101 → 9111)의 번호가 정정으로 갈렸다 — 옛 9101은 `555555`, 가장 나중 9111은 `706941`이다. 8106은 다른 기관 공고이며 같은
 * 일련에 다른 날짜 조각을 지녔다. 8102는 개정본 하나에 번호 하나다.
 */
const numberSeed = `
  update core.auction_revision set display_bid_no = 'E260901-555555-0' where auction_revision_id = 9101;
  update core.auction_revision set display_bid_no = 'E260901-706941-0' where auction_revision_id = 9111;
  update core.auction_revision set display_bid_no = 'E260906-706941-1' where auction_revision_id = 9106;
  update core.auction_revision set display_bid_no = 'E260902-123456-0' where auction_revision_id = 9102;
`;

const headSearchDatabase = disposableDatabase({
  task: "issue938-head-search",
  migrationApplyCount: 1,
  seed: async (owner) => {
    await seedOwnBid(owner);
    await owner.unsafe(numberSeed);
  },
});

describe("머리 찾기 PostgreSQL 읽기(#938)", () => {
  test("기관 목록은 활성 회차 요약 build의 기관을 가장 나중 관측 라벨로 부른다", async () => {
    await headSearchDatabase.withDatabase(async ({ api }) => {
      const reader = new DrizzleHeadSearchReader(drizzle({ client: api }));
      expect(await reader.readActiveDirectoryBuildId()).toBe(ACTIVE_BUILD_ID);
      const directory = await reader.readOrganizationDirectory(ACTIVE_BUILD_ID);
      const target = directory.entries.find((entry) => entry.organizationId === TARGET_ORGANIZATION_ID);
      expect(target?.name).toBe("남산초");
      expect(directory.entries.every((entry) => entry.name.trim() !== "")).toBe(true);
    });
  });

  test("일련 여섯 자리는 공고일 늦은 순으로 공고를 내고, 앞부분까지 적으면 그 날짜 조각으로 거른다", async () => {
    await headSearchDatabase.withDatabase(async ({ api }) => {
      const reader = new DrizzleHeadSearchReader(drizzle({ client: api }));
      const bySerial = await reader.findAuctionsByBidNumber({ serial: "706941", prefix: null }, 5);
      expect(bySerial.map((row) => row.auctionId)).toEqual([8106n, 8101n]);
      expect(bySerial[1]).toMatchObject({ displayBidNumber: "E260901-706941-0", title: "농산물 구매", organizationName: "남산초" });
      expect(bySerial[1]?.openedAt?.toString()).toBe("2026-09-05T05:00:00Z");

      const byPrefix = await reader.findAuctionsByBidNumber({ serial: "706941", prefix: "E260901-706941" }, 5);
      expect(byPrefix.map((row) => row.auctionId)).toEqual([8101n]);
      expect(await reader.findAuctionsByBidNumber({ serial: "999999", prefix: null }, 5)).toEqual([]);
    });
  });

  test("가장 나중 개정본의 번호가 아니면 옛 개정본 번호로는 찾지 않는다", async () => {
    await headSearchDatabase.withDatabase(async ({ api }) => {
      const reader = new DrizzleHeadSearchReader(drizzle({ client: api }));
      expect(await reader.findAuctionsByBidNumber({ serial: "555555", prefix: null }, 5)).toEqual([]);
      expect((await reader.findAuctionsByBidNumber({ serial: "123456", prefix: null }, 5)).map((row) => row.auctionId)).toEqual([8102n]);
    });
  });
});
