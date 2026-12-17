// docker PostgreSQL이 필요한 통합 테스트다. `own-bid.fixture.ts`의 회차 요약 build(601)와 공고 위에 오늘 목록 build를 얹는다. 여기서만 확인되는
// 것은 SQL이다 — 기관 목록이 활성 build의 기관을 가장 나중 라벨로 부르는지, 공고번호 찾기가 열린 공고의 가장 나중 관측 번호로만 맞는지(#938).
import { describe, expect, test } from "bun:test";
import { Temporal } from "@eatbid/domain";
import { drizzle } from "drizzle-orm/postgres-js";

import { DrizzleHeadSearchReader } from "../modules/procurement/infrastructure/drizzle/drizzle-head-search-reader";
import { disposableDatabase } from "../../fixtures/disposable-database.fixture";
import { ACTIVE_BUILD_ID, seedOwnBid, TARGET_ORGANIZATION_ID } from "../../fixtures/own-bid.fixture";

const ASOF = Temporal.Instant.from("2026-12-16T09:00:00Z");

/**
 * 오늘 목록 build 하나다. 8101은 관측 둘의 번호가 갈렸다 — 옛 관측은 `555555`, 가장 나중 관측은 `706941`이다. 8102는 같은 일련에 날짜 조각이
 * 다르고 8101보다 먼저 마감한다. 8106은 같은 번호 꼴이지만 이미 마감해 열린 공고가 아니다.
 */
const snapshotSeed = `
  insert into ingest.source_release (source_release_id, source, release_name, status, as_of)
  values ('00000000-0000-4000-9000-000000000938', 'eat-938', 'release-938', 'planned', '2026-12-16T00:00:00Z');
  insert into mart.build (build_id, mart_name, source_release_id, calc_version, builder_version, region_scheme, status, as_of, started_at)
  overriding system value
  values (938, 'open_auction_snapshot', '00000000-0000-4000-9000-000000000938', 'open-1', '${"c".repeat(40)}', null, 'building',
    '2026-12-16T00:00:00Z', '2026-12-16T00:00:00Z');
  insert into mart.open_auction_snapshot
    (build_id, auction_attempt_id, observed_at, observation_id, closes_at, opens_at, terms_revision_id, display_bid_no, title,
     organization_label, source_status_label)
  values
    (938, 8101, '2026-12-15T00:00:00Z', 6101, '2026-12-18T01:00:00Z', null, 9101, 'E261215-555555-0', '농산물 구매', '남산초', '진행중'),
    (938, 8101, '2026-12-16T00:00:00Z', 6111, '2026-12-18T01:00:00Z', '2026-12-18T02:00:00Z', 9111, 'E261215-706941-0', '농산물 구매',
     '남산초', '진행중'),
    (938, 8102, '2026-12-16T00:00:00Z', 6102, '2026-12-17T01:00:00Z', null, 9102, 'E261214-706941-1', '농산물 구매', '남산초', '진행중'),
    (938, 8106, '2026-12-16T00:00:00Z', 6106, '2026-12-10T01:00:00Z', null, 9106, 'E261201-706941-0', '다른 기관 공고', '다른 학교', '진행중');
  update mart.build set status = 'verified', computed_at = '2026-12-16T00:05:00Z', row_count = 4 where build_id = 938;
  update mart.build set status = 'active', activated_at = '2026-12-16T00:06:00Z' where build_id = 938;
`;

const headSearchDatabase = disposableDatabase({
  task: "issue938-head-search",
  migrationApplyCount: 1,
  seed: async (owner) => {
    await seedOwnBid(owner);
    await owner.unsafe(snapshotSeed);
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

  test("열린 공고의 가장 나중 관측 번호에서 찾고 마감 가까운 순으로 낸다", async () => {
    await headSearchDatabase.withDatabase(async ({ api }) => {
      const reader = new DrizzleHeadSearchReader(drizzle({ client: api }));
      const bySerial = await reader.findOpenAuctionsByBidNumber("706941", ASOF, 5);
      expect(bySerial.map((row) => row.auctionId)).toEqual([8102n, 8101n]);
      expect(bySerial[1]).toMatchObject({ displayBidNumber: "E261215-706941-0", title: "농산물 구매", organizationName: "남산초" });
      expect(bySerial[1]?.deadlineAt?.toString()).toBe("2026-12-18T01:00:00Z");
      expect(bySerial[1]?.openedAt?.toString()).toBe("2026-12-18T02:00:00Z");
      expect((await reader.findOpenAuctionsByBidNumber("E261215-706941", ASOF, 5)).map((row) => row.auctionId)).toEqual([8101n]);
    });
  });

  test("옛 관측 번호와 마감한 공고로는 찾지 않는다", async () => {
    await headSearchDatabase.withDatabase(async ({ api }) => {
      const reader = new DrizzleHeadSearchReader(drizzle({ client: api }));
      expect(await reader.findOpenAuctionsByBidNumber("555555", ASOF, 5)).toEqual([]);
      expect(await reader.findOpenAuctionsByBidNumber("E261201-706941", ASOF, 5)).toEqual([]);
    });
  });
});
