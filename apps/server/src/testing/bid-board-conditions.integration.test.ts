// docker PostgreSQL이 필요한 통합 테스트이며 `region-filter.integration.test.ts`와 같은 공용 harness·관행을 따른다.
import { describe, expect, test } from "bun:test";
import { drizzle } from "drizzle-orm/postgres-js";
import { Temporal } from "@eatbid/domain";

import type { BidBoardFacetQuery } from "../modules/procurement/application/bid-board-facet-reader";
import type { BidBoardDue } from "../modules/procurement/application/bid-board-scope";
import { boardQuery, BOARD_FLOOR_RATES, dueClosesBefore } from "../modules/procurement/application/open-board-listing";
import type { OpenAuctionListing } from "../modules/procurement/application/open-auction-reader";
import { DrizzleBidBoardArrivalReader } from "../modules/procurement/infrastructure/drizzle/drizzle-bid-board-arrival-reader";
import { DrizzleBidBoardFacetReader } from "../modules/procurement/infrastructure/drizzle/drizzle-bid-board-facet-reader";
import { DrizzleBidBoardItemHistoryReader } from "../modules/procurement/infrastructure/drizzle/drizzle-bid-board-item-history-reader";
import { DrizzleOpenAuctionReader } from "../modules/procurement/infrastructure/drizzle/drizzle-open-auction-reader";
import { disposableDatabase } from "../../fixtures/disposable-database.fixture";

/**
 * 시나리오: 성수기 11-18 오전 10시(KST). 사업장 1은 김해·양산, 사업장 2는 부산을 넣는다.
 * 열린 공고(활성 build B)는 일곱이다.
 * - 1001 김해·육류·오늘 마감, 1002 양산·농산물·사흘 안, 1003 지역 미관측·육류+가금류·이레 안, 1004 부산·육류·30일 안
 *   — 넷은 앞 build A에도 있었다.
 * - 1005 김해+양산·품목 미상·오늘, 1006 김해·수산물·하한 88·사흘 안 — B에서 새로 들어왔다.
 * - 1007 김해·육류·하한 87.745 — B에서 새로 들어왔지만 넣을 공고의 하한율이 아니라 어디에도 나오지 않는다.
 * build C는 물러났고 행이 회수됐다. build D는 다른 mart다.
 */
const NOW = Temporal.Instant.from("2026-11-18T01:00:00Z");
const GIMHAE = 9_101n;
const YANGSAN = 9_102n;
const BUSAN = 9_103n;
const BUILD_C = 6_000n;
const BUILD_A = 6_001n;
const BUILD_B = 6_002n;
const OTHER_MART_BUILD = 6_004n;

interface SeedAuction {
  readonly id: number;
  readonly areas: readonly bigint[];
  readonly items: readonly number[];
  readonly closesAt: string;
  readonly floorRate: string;
  readonly inBuildA: boolean;
  readonly firstVisibleAt: string | null;
}

const MEAT = 51;
const POULTRY = 52;
const PRODUCE = 53;
const SEAFOOD = 54;

const AUCTIONS: readonly SeedAuction[] = [
  { id: 1001, areas: [GIMHAE], items: [MEAT], closesAt: "2026-11-18T05:00:00Z", floorRate: "90.000", inBuildA: true, firstVisibleAt: null },
  { id: 1002, areas: [YANGSAN], items: [PRODUCE], closesAt: "2026-11-20T05:00:00Z", floorRate: "90.000", inBuildA: true, firstVisibleAt: null },
  { id: 1003, areas: [], items: [MEAT, POULTRY], closesAt: "2026-11-23T05:00:00Z", floorRate: "90.000", inBuildA: true, firstVisibleAt: null },
  { id: 1004, areas: [BUSAN], items: [MEAT], closesAt: "2026-11-30T05:00:00Z", floorRate: "90.000", inBuildA: true, firstVisibleAt: null },
  {
    id: 1005, areas: [GIMHAE, YANGSAN], items: [], closesAt: "2026-11-18T06:00:00Z", floorRate: "90.000", inBuildA: false,
    firstVisibleAt: "2026-11-18T00:50:00Z",
  },
  {
    id: 1006, areas: [GIMHAE], items: [SEAFOOD], closesAt: "2026-11-19T05:00:00Z", floorRate: "88.000", inBuildA: false,
    firstVisibleAt: "2026-11-18T00:40:00Z",
  },
  {
    id: 1007, areas: [GIMHAE], items: [MEAT], closesAt: "2026-11-18T05:00:00Z", floorRate: "87.745", inBuildA: false,
    firstVisibleAt: "2026-11-18T00:45:00Z",
  },
];

const RUN_ID = "00000000-0000-0000-0000-000000000919";
const RELEASE_ID = "00000000-0000-0000-0000-000000001919";
const BLOB = "c".repeat(64);
const OBSERVATION_ID = 3_919;
const revisionOf = (id: number) => id + 500_000;
const recordOf = (id: number) => id + 700_000;

function snapshotRows(buildId: bigint, auctions: readonly SeedAuction[]): string {
  return auctions.map((auction) => {
    const firstVisible = buildId === BUILD_B && auction.firstVisibleAt !== null ? `'${auction.firstVisibleAt}'` : "null";
    return `(${buildId}, ${auction.id}, '2026-11-18T00:30:00Z', ${OBSERVATION_ID}, 41, 3, null, '${auction.closesAt}', 1000000.00, 'KRW',
      '급식', ${auction.floorRate}, null, null, '김해 어느 학교', ${revisionOf(auction.id)}, '진행중', ${firstVisible})`;
  }).join(",\n");
}

function build(buildId: bigint, mart: string, regionScheme: string | null): string {
  // 같은 release의 build는 계산 판이 달라야 한다(`mart_build_idempotency_key`).
  return `(${buildId}, '${mart}', '${RELEASE_ID}', 'mart-r${buildId}', '${"a".repeat(40)}', ${regionScheme === null ? "null" : `'${regionScheme}'`},
    'building', '2026-11-18T00:00:00Z', '2026-11-18T00:05:00Z')`;
}

const buildA = AUCTIONS.filter((auction) => auction.inBuildA);
const areaLinks = AUCTIONS.flatMap((auction) => auction.areas.map((area) => `(${revisionOf(auction.id)}, ${area}, 'eligibility_area')`));
const itemLinks = AUCTIONS.flatMap((auction) => auction.items.map((item) => ({ id: auction.id, item })));

const seed = `
  insert into core.organization (organization_id, type, canonical_name)
  overriding system value values (41, 'school', '김해 어느 학교');
  insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy)
  overriding system value
  values (21, 'eat:eligibility-area', 'eat', 'immutable', 'open'),
         (13, 'eatbid:auction-item', 'eatbid', 'product-managed', 'effective-dated');
  insert into core.code_value (code_value_id, code_scheme_id, code)
  overriding system value
  values (${GIMHAE}, 21, '15653'), (${YANGSAN}, 21, '15661'), (${BUSAN}, 21, '16000'),
         (51, 13, '육류'), (52, 13, '가금류'), (53, 13, '농산물'), (54, 13, '수산물'),
         (55, 13, '가공식품'), (56, 13, '김치류'), (57, 13, '곡류'), (58, 13, '우유류');
  insert into core.auction_attempt (auction_attempt_id, source_system, external_bid_id)
  overriding system value
  values ${AUCTIONS.map((auction) => `(${auction.id}, 'eat', 'external-${auction.id}')`).join(", ")};
  insert into ingest.run
    (run_id, mode, status, build_sha, parser_version, started_at, ended_at,
     failure_category, expected_count, captured_count, published_count)
  values ('${RUN_ID}', 'capture', 'published', '${"a".repeat(64)}', 'eat-v2',
    '2026-11-18T00:00:00Z', '2026-11-18T00:01:00Z', null, 1, 1, 1);
  insert into ingest.request_unit
    (request_unit_id, run_id, source, endpoint, request_params, request_params_hash,
     expected_count, observed_count, status)
  overriding system value
  values (3919, '${RUN_ID}', 'eat', 'bid-list', '{}', '${"b".repeat(64)}', 1, 1, 'captured');
  insert into ingest.raw_blob
    (content_sha256, object_key, byte_length, content_type, content_encoding, stored_at)
  values ('${BLOB}', 'raw/eat/bid-list/${BLOB}.xml.gz', 10, 'application/xml', 'gzip', '2026-11-18T00:00:30Z');
  insert into ingest.raw_observation
    (observation_id, run_id, request_unit_id, source, endpoint, request_params,
     fetched_at, http_status, content_sha256)
  overriding system value
  values (${OBSERVATION_ID}, '${RUN_ID}', 3919, 'eat', 'bid-list', '{}', '2026-11-18T00:30:00Z', 200, '${BLOB}');
  insert into ingest.normalized_record
    (normalized_record_id, observation_id, record_type, source_entity_id, normalized_payload,
     parser_version, normalized_at)
  overriding system value
  values ${AUCTIONS.map((auction) => `(${recordOf(auction.id)}, ${OBSERVATION_ID}, 'auction.v2', 'external-${auction.id}', '{}', 'eat-v2',
    '2026-11-18T00:00:40Z')`).join(",\n")};
  insert into core.auction_revision
    (auction_revision_id, auction_attempt_id, normalized_record_id, observation_id,
     content_sha256, display_bid_no, source_status, title, announced_at, deadline_at,
     opened_at, base_amount, planned_amount, currency, roster_submission_count, source_roster_size, lineage_observed)
  overriding system value
  values ${AUCTIONS.map((auction) => `(${revisionOf(auction.id)}, ${auction.id}, ${recordOf(auction.id)}, ${OBSERVATION_ID},
    '${auction.id.toString(16).padStart(64, "0")}', null, 'OPEN', '급식 식재료 구매', '2026-11-10T00:00:00Z', '${auction.closesAt}', null,
    1000000.00, null, 'KRW', null, null, false)`).join(",\n")};
  insert into core.auction_revision_code_value (auction_revision_id, code_value_id, role)
  values ${areaLinks.join(", ")};
  insert into ingest.source_release (source_release_id, source, release_name, status, as_of)
  values ('${RELEASE_ID}', 'eat', 'eat-2026-11-18', 'planned', '2026-11-18T00:00:00Z');
  insert into mart.build
    (build_id, mart_name, source_release_id, calc_version, builder_version, region_scheme,
     status, as_of, started_at)
  overriding system value
  values ${build(BUILD_C, "open_auction_snapshot", "eat:auction-location-sigungu")},
         ${build(BUILD_A, "open_auction_snapshot", "eat:auction-location-sigungu")},
         ${build(BUILD_B, "open_auction_snapshot", "eat:auction-location-sigungu")},
         ${build(OTHER_MART_BUILD, "org_round_summary", null)};
  insert into mart.open_auction_snapshot
    (build_id, auction_attempt_id, observed_at, observation_id, organization_id, bid_count,
     source_last_changed_at, closes_at, base_amount, currency, item_label, floor_rate,
     region_sido_code_value_id, region_sigungu_code_value_id, organization_label, terms_revision_id,
     source_status_label, first_visible_at)
  values ${snapshotRows(BUILD_A, buildA)},
         ${snapshotRows(BUILD_B, AUCTIONS)};
  insert into mart.open_auction_snapshot_item (open_auction_snapshot_id, item_code_value_id)
  select snapshot.open_auction_snapshot_id, link.item
    from mart.open_auction_snapshot snapshot
    join (values ${itemLinks.map((link) => `(${link.id}, ${link.item})`).join(", ")}) as link(id, item)
      on link.id = snapshot.auction_attempt_id;
  update mart.build set status = 'verified', computed_at = '2026-11-18T00:10:00Z', row_count = 0 where build_id = ${BUILD_C};
  update mart.build set status = 'verified', computed_at = '2026-11-18T00:10:00Z', row_count = ${buildA.length} where build_id = ${BUILD_A};
  update mart.build set status = 'verified', computed_at = '2026-11-18T00:10:00Z', row_count = ${AUCTIONS.length} where build_id = ${BUILD_B};
  update mart.build set status = 'active', activated_at = '2026-11-18T00:11:00Z' where build_id = ${BUILD_C};
  update mart.build set status = 'superseded', superseded_at = '2026-11-18T00:21:00Z' where build_id = ${BUILD_C};
  update mart.build set status = 'active', activated_at = '2026-11-18T00:21:00Z' where build_id = ${BUILD_A};
  update mart.build set status = 'superseded', superseded_at = '2026-11-18T00:31:00Z' where build_id = ${BUILD_A};
  update mart.build set status = 'active', activated_at = '2026-11-18T00:31:00Z' where build_id = ${BUILD_B};
`;

const { withDatabase, expectOwnedContainersCleanedUp } = disposableDatabase({
  task: "eat919-bid-board-conditions",
  migrationApplyCount: 1,
  seed: async (owner) => { await owner.unsafe(seed); },
});

const DUES: readonly BidBoardDue[] = ["today", "3d", "7d", "30d"];

/** 사업장 1(김해·양산)을 고르고 참가제한지역 김해, 품목 육류를 건 조건 판이다. 사업장 2(부산)는 고른 지역 밖이라 칸이 비었다. */
const facetQuery: BidBoardFacetQuery = {
  asOf: NOW,
  scopeAreaIds: [GIMHAE, YANGSAN, BUSAN],
  selectedAreaIds: [GIMHAE],
  businessAreaIds: [{ businessId: 1n, areaIds: [GIMHAE] }, { businessId: 2n, areaIds: [] }],
  areaCandidates: [GIMHAE, YANGSAN],
  itemAtoms: ["육류"],
  includeUnknownItem: false,
  searchText: null,
  closesBefore: dueClosesBefore(NOW, "30d"),
  dues: DUES.map((due) => ({ due, closesBefore: dueClosesBefore(NOW, due) })),
  floorRates: BOARD_FLOOR_RATES,
};

const openQuery = (areas: readonly bigint[]) => {
  const { limit: _limit, ...open } = boardQuery(NOW, dueClosesBefore(NOW, "30d"), areas, { itemAtoms: null, includeUnknownItem: false });
  return open;
};

function idsOf(listing: OpenAuctionListing): bigint[] {
  if (listing.kind !== "page") throw new Error(`expected a page but got ${listing.kind}`);
  return listing.page.auctions.map((auction) => auction.auctionAttemptId);
}

describe("넣을 공고 조건 PostgreSQL 경계(#919)", () => {
  test("조건 건수는 축마다 자기 조건만 빼고 세며, 총수는 같은 조건의 목록 줄 수와 같다", async () => {
    await withDatabase(async ({ api }) => {
      const database = drizzle({ client: api });
      const counts = await new DrizzleBidBoardFacetReader(database).count(facetQuery);
      expect(counts.openAuctionBuildId).toBe(BUILD_B);
      // 김해 육류(1001)와 지역 미관측 육류(1003)다. 품목 미상(1005)·수산물(1006)·하한 87.745(1007)는 빠진다.
      expect(counts.total).toBe(2);
      expect([...counts.byBusiness]).toEqual([[1n, 2]]);
      // 양산 칸은 지역 조건만 뺀 수다 — 양산 농산물(1002)은 품목에 걸려 빠지고 지역 미관측 육류(1003)만 남는다.
      expect(new Map(counts.byArea)).toEqual(new Map([[GIMHAE, 2], [YANGSAN, 1]]));
      // 품목 칸은 품목 조건만 뺀다 — 김해·미관측 공고의 원자마다 센다. 부산 육류(1004)는 고른 지역 밖이다.
      expect(new Map(counts.byItem)).toEqual(new Map([["육류", 2], ["가금류", 1], ["수산물", 1]]));
      // 마감 칩은 누적 창이다 — 오늘 1001, 이레 안에 1003이 더해진다.
      expect(new Map(counts.byDue)).toEqual(new Map([["today", 1], ["3d", 1], ["7d", 2], ["30d", 2]]));

      const listing = await new DrizzleOpenAuctionReader(database).listOpen({
        ...boardQuery(NOW, dueClosesBefore(NOW, "30d"), [GIMHAE], { itemAtoms: ["육류"], includeUnknownItem: false }),
        cursor: null,
      });
      expect(idsOf(listing).sort()).toEqual([1001n, 1003n]);
    });
    await expectOwnedContainersCleanedUp();
  }, 180_000);

  test("바뀐 줄은 두 build의 anti-join이고, 비교할 수 없는 build는 다시 읽기다", async () => {
    await withDatabase(async ({ api }) => {
      const reader = new DrizzleBidBoardArrivalReader(drizzle({ client: api }));
      const ask = (sinceBuildId: bigint, areas: readonly bigint[] = [GIMHAE, YANGSAN, BUSAN], limit = 100) => reader.listArrivals({
        open: openQuery(areas),
        closesBefore: dueClosesBefore(NOW, "30d"),
        sinceBuildId,
        limit,
      });

      // A에 없던 줄 가운데 넣을 공고 하한율(90·88)만, 들어온 시각이 늦은 것부터다. 하한 87.745(1007)는 새 줄이어도 목록 밖이다.
      expect(await ask(BUILD_A)).toEqual({
        kind: "rows",
        ids: [
          { auctionAttemptId: 1005n, arrivedAt: Temporal.Instant.from("2026-11-18T00:50:00Z") },
          { auctionAttemptId: 1006n, arrivedAt: Temporal.Instant.from("2026-11-18T00:40:00Z") },
        ],
        throughBuildId: BUILD_B,
      });
      // 조건 밖 새 줄은 끼지 않는다 — 부산 사업장에는 새 공고가 없다.
      expect(await ask(BUILD_A, [BUSAN])).toEqual({ kind: "rows", ids: [], throughBuildId: BUILD_B });
      // 지역을 정한 사업장이 없으면 줄이 없다.
      expect(await ask(BUILD_A, [])).toEqual({ kind: "rows", ids: [], throughBuildId: BUILD_B });
      // 활성 build와 같으면 새 줄이 없다.
      expect(await ask(BUILD_B)).toEqual({ kind: "rows", ids: [], throughBuildId: BUILD_B });
      // 상한을 넘으면 줄을 자르지 않고 다시 읽기다.
      expect((await ask(BUILD_A, [GIMHAE, YANGSAN, BUSAN], 1)).kind).toBe("too-many");
      // 행이 회수된 build, 다른 mart의 build, 없는 build는 활성 build 전체를 새 줄로 내지 않는다.
      for (const since of [BUILD_C, OTHER_MART_BUILD, 99_999n]) expect((await ask(since)).kind).toBe("unknown-build");
    });
    await expectOwnedContainersCleanedUp();
  }, 180_000);

  test("첫 품목 재료는 활성 build 다리표의 품목 원자 id로 읽는다", async () => {
    await withDatabase(async ({ api }) => {
      const history = await new DrizzleBidBoardItemHistoryReader(drizzle({ client: api })).read({
        supplierPartyIds: [7_701n],
        auctionAttemptIds: [1001n, 1003n, 1005n],
        openedFrom: Temporal.Instant.from("2025-11-18T01:00:00Z"),
        openedBefore: NOW,
      });
      expect(new Map([...history.auctionItems].map(([id, items]) => [id, [...items].sort()]))).toEqual(new Map([
        [1001n, [51n]],
        [1003n, [51n, 52n]],
      ]));
      // 투찰이 없는 업체는 품목 이력이 없다 — 첫 품목이라 단정하지 않는 쪽이다.
      expect(history.supplierItems.size).toBe(0);
    });
    await expectOwnedContainersCleanedUp();
  }, 180_000);
});
