// docker PostgreSQL이 필요한 통합 테스트다. `own-bid.fixture.ts`의 회차 위에 참가제한지역·확장 관측·다음 build를 얹는다.
// 여기서만 확인되는 것은 SQL이다 — 결과 화면 `내 공고`가 명단 줄과 확장 관측 줄을 한 장부로 합치는지, 다음 회차 요약 build에서 명단 대기가
// 결과로 바뀐 줄을 바뀐 줄 읽기가 집어내는지, `내 지역 다른 공고`가 계정이 넣은 공고를 빼고 옛 지역 코드를 가리며 30줄씩 나누는지(#924).
import { describe, expect, test } from "bun:test";
import { fixedClock, Temporal } from "@eatbid/domain";
import { drizzle } from "drizzle-orm/postgres-js";
import { Effect } from "effect";

import { DrizzleAccountRepository, type AccountDatabase } from "../modules/account/infrastructure/drizzle/drizzle-account-repository";
import { DrizzleRegisteredBusinessReader } from "../modules/account/infrastructure/drizzle/drizzle-registered-business-reader";
import { ListMyAreaAwards } from "../modules/procurement/application/area-awards";
import { GetMyAuctionLedger, type MyAuctionLedgerQuery } from "../modules/procurement/application/my-auction-ledger";
import { ListMyAuctionLedgerArrivals } from "../modules/procurement/application/my-auction-ledger-arrivals";
import { kstMonth } from "../modules/procurement/domain/kst-month";
import { DrizzleAreaAwardsReader } from "../modules/procurement/infrastructure/drizzle/drizzle-area-awards-reader";
import { DrizzleAuctionLedgerReader } from "../modules/procurement/infrastructure/drizzle/drizzle-auction-ledger-reader";
import { DrizzleBusinessAreaReader } from "../modules/procurement/infrastructure/drizzle/drizzle-business-area-reader";
import { DrizzleLearnedPickReader } from "../modules/procurement/infrastructure/drizzle/drizzle-learned-pick-reader";
import { DrizzleMyAuctionLedgerReader } from "../modules/procurement/infrastructure/drizzle/drizzle-my-auction-ledger-reader";
import { toMyAreaAwardsResponse } from "../modules/procurement/presentation/http/area-awards.presenter";
import { toMyAuctionLedgerResponse } from "../modules/procurement/presentation/http/my-auction-ledger.presenter";
import { createUnitOfWork } from "../platform/database/unit-of-work";
import { myAreaAwardsV1ResponseSchema, myAuctionLedgerV1ResponseSchema } from "@eatbid/contracts";
import { disposableDatabase } from "../../fixtures/disposable-database.fixture";
import {
  ACTIVE_BUILD_ID,
  BULK_ATTEMPT_COUNT,
  myBusinessNumber,
  NEXT_BUILD_ID,
  publishNextBuild,
  seedOwnBid,
  TARGET_ORGANIZATION_ID,
  unobservedBusinessNumber,
} from "../../fixtures/own-bid.fixture";

/** 2026-09-20 12:00 KST다. 지역 창은 09-01 00:00 KST부터이고 9월 개찰 회차가 모두 그 안이다. */
const NOW = Temporal.Instant.from("2026-09-20T03:00:00Z");
const GYEONGNAM = 7901n;
const GWANGJU = 7902n;
const sha = (character: string) => character.repeat(64);

/**
 * 경남/전체(7901)는 지금 쓰이는 코드, 광주/전체(7902)는 공고가 더 없는 옛 코드다. 8101·8103(명단 미관측)·대량 60회차를 경남에 단다.
 * 대량 회차는 다른 업체(7702) 한 줄 91.000만 있는 명단으로 바꿔 3시간 간격으로 개찰한다 — 하한 90 위라 모두 낙찰이다. 8101은 하한 위가
 * 내 업체 한 곳뿐이고 단독입찰 처리 방법이 없어 판정할 수 없는 회차다.
 */
const areaSeed = `
  insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy)
  overriding system value
  values (7900, 'eat:eligibility-area', 'aT', 'source-managed', 'effective-dated');
  insert into core.code_value (code_value_id, code_scheme_id, code)
  overriding system value
  values (${GYEONGNAM}, 7900, '17000'), (${GWANGJU}, 7900, '05000');
  insert into core.code_label_observation (code_value_id, label, language, observed_at, observation_id)
  values (${GYEONGNAM}, '경남/전체', 'und', '2026-09-01T00:00:00Z', 6001),
    (${GWANGJU}, '광주/전체', 'und', '2026-09-01T00:00:00Z', 6001);
  insert into core.auction_revision_code_value (auction_revision_id, code_value_id, role)
  values (9101, ${GYEONGNAM}, 'eligibility_area'), (9111, ${GYEONGNAM}, 'eligibility_area'),
    (9103, ${GYEONGNAM}, 'eligibility_area');
  insert into core.auction_revision_code_value (auction_revision_id, code_value_id, role)
  select 9200 + index, ${GYEONGNAM}, 'eligibility_area' from generate_series(0, ${BULK_ATTEMPT_COUNT - 1}) as index;
  update core.auction_revision
     set opened_at = '2026-09-10T05:00:00Z'::timestamptz + (auction_revision_id - 9200) * interval '3 hours',
         roster_submission_count = 1, source_roster_size = 1, lineage_observed = true
   where auction_revision_id between 9200 and ${9200 + BULK_ATTEMPT_COUNT - 1};
  insert into core.bid_submission
    (auction_revision_id, auction_attempt_id, opened_at, roster_ordinal,
     source_supplier_account_id, supplier_party_id, submitted_at, amount, effective_amount,
     currency, bid_rate, rank, source_status_code_value_id, observation_id)
  select 9200 + index, 8200 + index, '2026-09-10T05:00:00Z'::timestamptz + index * interval '3 hours', 0,
         7802, 7702, null, 455000.00, 455000.00, 'KRW', 91.000, 1, 7201, 6200 + index
    from generate_series(0, ${BULK_ATTEMPT_COUNT - 1}) as index;
  -- 대량 회차는 업체 한 곳이라 단독입찰 허용(001)이어야 낙찰이다.
  insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy)
  overriding system value
  values (7600, 'eat:solo-bid-method', 'aT', 'source-managed', 'effective-dated');
  insert into core.code_value (code_value_id, code_scheme_id, code)
  overriding system value
  values (7601, 7600, '001');
  insert into core.auction_revision_code_value (auction_revision_id, code_value_id, role)
  select 9200 + index, 7601, 'solo_bid_method' from generate_series(0, ${BULK_ATTEMPT_COUNT - 1}) as index;
  -- 8257은 내 업체도 95.000을 넣은 낙찰 회차다. 다른 업체의 91.000이 하한 위 최저라 내 줄은 하한 위다.
  update core.auction_revision set roster_submission_count = 2, source_roster_size = 2 where auction_revision_id = 9257;
  insert into core.bid_submission
    (auction_revision_id, auction_attempt_id, opened_at, roster_ordinal,
     source_supplier_account_id, supplier_party_id, submitted_at, amount, effective_amount,
     currency, bid_rate, rank, source_status_code_value_id, observation_id)
  values (9257, 8257, '2026-09-17T08:00:00Z', 1, 7801, 7701, null, 475000.00, 475000.00, 'KRW', 95.000, 2, 7201, 6257);
  update mart.org_round_summary
     set opened_at = '2026-09-10T05:00:00Z'::timestamptz + (auction_attempt_id - 8200) * interval '3 hours'
   where build_id = ${ACTIVE_BUILD_ID} and auction_attempt_id between 8200 and ${8200 + BULK_ATTEMPT_COUNT - 1};
  update mart.org_round_summary set opened_at = '2026-09-05T05:00:00Z'
   where build_id = ${ACTIVE_BUILD_ID} and auction_attempt_id = 8101;
  update mart.org_round_summary set opened_at = '2026-09-07T05:00:00Z'
   where build_id = ${ACTIVE_BUILD_ID} and auction_attempt_id = 8103;
`;

/**
 * 열린 공고 스냅숏의 8259 관측 셋이다(#1240). 마지막 관측(00:50)은 eaT 목록이 참여 수를 비워 보냈고, 그 앞(00:30)이 수가 있는 가장 나중
 * 관측이다. 스냅숏은 마감 전 공고만 싣고 build 상태와 상관없이 관측을 읽으므로 build는 만들기만 한다.
 */
const listedSeed = `
  insert into ingest.source_release (source_release_id, source, release_name, status, as_of)
  values ('00000000-0000-4000-9000-000000001240', 'eat-1240', 'release-1240', 'planned', '2026-09-16T00:00:00Z');
  insert into mart.build (build_id, mart_name, source_release_id, calc_version, builder_version, region_scheme, status, as_of, started_at)
  overriding system value
  values (1240, 'open_auction_snapshot', '00000000-0000-4000-9000-000000001240', 'open-1', '${"c".repeat(40)}', null, 'building',
    '2026-09-16T00:00:00Z', '2026-09-16T00:00:00Z');
  insert into mart.open_auction_snapshot (build_id, auction_attempt_id, observed_at, observation_id, bid_count)
  values (1240, 8259, '2026-09-16T00:00:00Z', 6001, 40),
    (1240, 8259, '2026-09-17T00:30:00Z', 6001, 47),
    (1240, 8259, '2026-09-17T00:50:00Z', 6001, null);
`;

/**
 * 다음 build(602)는 8103을 명단이 생긴 새 해석 9113으로 요약한다. 내 업체 92.000, 다른 업체 91.000이라 낙찰은 다른 업체이고 내 줄은 하한 위다.
 * 결과가 보인 시각은 602의 활성화 시각이다.
 */
const nextBuildSeed = `
  insert into ingest.raw_observation
    (observation_id, run_id, request_unit_id, source, endpoint, request_params, fetched_at, http_status, content_sha256)
  overriding system value
  values (6113, '00000000-0000-0000-0000-000000000040', 1401, 'eat', '/bid-detail', '{}', '2026-09-07T06:00:00Z', 200, '${sha("c")}');
  insert into ingest.normalized_record
    (normalized_record_id, observation_id, record_type, source_entity_id, normalized_payload, parser_version, normalized_at)
  overriding system value
  values (5113, 6113, 'auction.v2', 'external-8103', '{}', 'eat-v3', '2026-09-07T06:01:00Z');
  insert into core.auction_revision
    (auction_revision_id, auction_attempt_id, normalized_record_id, observation_id,
     content_sha256, display_bid_no, source_status, title, announced_at, deadline_at,
     opened_at, base_amount, planned_amount, currency, roster_submission_count, source_roster_size, lineage_observed)
  overriding system value
  values (9113, 8103, 5113, 6113, '${sha("7")}', null, 'CLOSED', '명단 미관측 공고',
    '2026-09-03T00:00:00Z', null, '2026-09-07T05:00:00Z', 500000.00, null, 'KRW', 2, 2, true);
  insert into core.auction_organization (auction_revision_id, organization_id, role)
  values (9113, ${TARGET_ORGANIZATION_ID}, 'purchaser');
  insert into core.auction_revision_code_value (auction_revision_id, code_value_id, role)
  values (9113, ${GYEONGNAM}, 'eligibility_area');
  insert into core.bid_submission
    (auction_revision_id, auction_attempt_id, opened_at, roster_ordinal,
     source_supplier_account_id, supplier_party_id, submitted_at, amount, effective_amount,
     currency, bid_rate, rank, source_status_code_value_id, observation_id)
  values (9113, 8103, '2026-09-07T05:00:00Z', 0, 7801, 7701, null, 460000.00, 460000.00, 'KRW', 92.000, 2, 7201, 6113),
    (9113, 8103, '2026-09-07T05:00:00Z', 1, 7802, 7702, null, 455000.00, 455000.00, 'KRW', 91.000, 1, 7202, 6113);
  insert into mart.org_round_summary
    (build_id, auction_attempt_id, auction_revision_id, organization_id, announced_at, opened_at,
     floor_rate, base_amount, currency, lineage_status, result_visible_at)
  values (${NEXT_BUILD_ID}, 8103, 9113, ${TARGET_ORGANIZATION_ID}, '2026-09-03T00:00:00Z', '2026-09-07T05:00:00Z',
    90.000, 500000.00, 'KRW', 'observed', '2026-09-07T00:11:00Z');
`;

const ledgerDatabase = disposableDatabase({
  task: "issue924-my-auction-ledger",
  migrationApplyCount: 1,
  seed: async (owner) => {
    await seedOwnBid(owner, {
      beforeActivation: async (client) => {
        await client.unsafe(areaSeed);
        await client.unsafe(nextBuildSeed);
      },
    });
  },
});

describe("결과 화면 PostgreSQL 읽기", () => {
  test("명단 줄과 확장 관측 줄을 한 장부로 합치고 다음 build에서 명단 대기가 결과로 바뀐 줄을 바뀐 줄로 낸다", async () => {
    await ledgerDatabase.withDatabase(async ({ api, owner }) => {
      const database = drizzle({ client: api });
      const account = new DrizzleAccountRepository(database as unknown as AccountDatabase);
      const { workspace, principalId } = await account.initializeAccount({ subject: "ledger-924", workspaceName: "결과 워크스페이스" });
      const mine = await account.registerBusiness({ workspaceId: workspace.workspaceId, principalId, businessNumber: myBusinessNumber });
      if (mine.kind !== "registered") throw new Error("픽스처 사업장 등록이 실패했다");
      const businessId = mine.business.registeredBusinessId;
      // 8103은 넣었지만 명단이 아직 없고, 8259는 명단에 내 업체 줄이 없지만 확장이 금액을 봤다. 8258은 열어 보기만 했다(금액 없음).
      await owner`
        insert into app.business_eat_observation
          (workspace_id, registered_business_id, auction_attempt_id, bid_able, submitted_amount, first_observed_at, last_observed_at)
        values (${workspace.workspaceId}, ${businessId}, 8103, true, 460000.00, '2026-09-06T00:00:00Z', '2026-09-06T00:00:00Z'),
          (${workspace.workspaceId}, ${businessId}, 8259, true, 450000.00, '2026-09-17T00:00:00Z', '2026-09-17T00:00:00Z'),
          (${workspace.workspaceId}, ${businessId}, 8258, true, null, '2026-09-17T00:00:00Z', '2026-09-17T00:00:00Z')`;

      const snapshot = createUnitOfWork({
        transaction: (work) => database.transaction((transaction) => work(transaction), { isolationLevel: "repeatable read", accessMode: "read only" }),
      });
      const reader = new DrizzleMyAuctionLedgerReader(database);
      const clock = fixedClock(NOW);
      const ledger = new GetMyAuctionLedger(
        snapshot,
        new DrizzleRegisteredBusinessReader(),
        new DrizzleAuctionLedgerReader(),
        reader,
        new DrizzleLearnedPickReader(database),
        clock,
      );
      const arrivals = new ListMyAuctionLedgerArrivals(snapshot, new DrizzleRegisteredBusinessReader(), reader, clock);
      const query = (overrides: Partial<MyAuctionLedgerQuery> = {}): MyAuctionLedgerQuery => ({
        month: kstMonth("2026-09"), businessIds: null, result: null, searchText: null, cursor: null, ids: null, includeBeforeOpening: false, includeBeforePass: false, includeOpeningDay: false, ...overrides,
      });
      const read = async (overrides: Partial<MyAuctionLedgerQuery> = {}) =>
        myAuctionLedgerV1ResponseSchema.parse(toMyAuctionLedgerResponse(await Effect.runPromise(ledger.execute({
          workspaceId: workspace.workspaceId,
          query: query(overrides),
        }))));

      const before = await read();
      expect(before.meta.roundSummaryBuildId).toBe(ACTIVE_BUILD_ID.toString());
      // 8101은 결과를 판정할 수 없지만 내 가장 낮은 줄(89.001)이 하한 아래라는 사실은 남는다.
      expect(before.rows.map((row) => [row.auctionId, row.result])).toEqual([
        ["8259", "unknown"],
        ["8257", "above-floor"],
        ["8103", "roster-pending"],
        ["8101", "below-floor"],
      ]);
      expect(before.summary).toEqual({ total: 4, won: 0, aboveFloor: 1, belowFloor: 1, failed: 0, unknown: 1, rosterPending: 1 });
      expect(before.months.find((chip) => chip.month === "2026-09")?.count).toBe(4);
      const filtered = await read({ result: "roster-pending" });
      expect(filtered.rows.map((row) => row.auctionId)).toEqual(["8103"]);

      // 개찰 전 줄(#1113): 묻지 않은 응답에는 key가 없다 — 옛 web의 strict parse가 그대로 통과한다.
      expect("beforeOpening" in before).toBe(false);
      // 09-17T01:00Z에 물으면 금액을 관측한 8259(09-17T14:00Z 개찰)만 개찰 전 줄이고, 금액 없는 8258(09-17T11:00Z)은 넣은 공고가 아니다.
      // 장부 창은 지금에서 잘린다 — 8259는 두 쪽에 서지 않고, 아직 개찰하지 않은 명단 회차 8257(09-17T08:00Z)도 장부에 없다.
      const earlier = new GetMyAuctionLedger(
        snapshot,
        new DrizzleRegisteredBusinessReader(),
        new DrizzleAuctionLedgerReader(),
        reader,
        new DrizzleLearnedPickReader(database),
        fixedClock(Temporal.Instant.from("2026-09-17T01:00:00Z")),
      );
      const ahead = myAuctionLedgerV1ResponseSchema.parse(toMyAuctionLedgerResponse(await Effect.runPromise(earlier.execute({
        workspaceId: workspace.workspaceId,
        query: query({ includeBeforeOpening: true }),
      }))));
      expect(ahead.beforeOpening?.total).toBe(1);
      expect(ahead.beforeOpening?.rows.map((row) => [row.auctionId, row.businessId])).toEqual([["8259", businessId.toString()]]);
      expect(ahead.rows.map((row) => row.auctionId)).not.toContain("8259");
      expect(ahead.rows.map((row) => row.auctionId)).toEqual(["8103", "8101"]);

      // 홈 개찰 전 줄의 참여 수(#1240)는 부를 때만 싣고, 참여 수가 있는 가장 나중 스냅숏 관측이다.
      await owner.unsafe(listedSeed);
      const listedWindow = {
        openedFrom: Temporal.Instant.from("2026-09-17T00:00:00Z"),
        openedBefore: Temporal.Instant.from("2026-09-18T00:00:00Z"),
        registeredBusinessIds: [businessId],
      };
      const [listed, unlisted] = await snapshot.run(async (handle) => [
        await reader.findObservedRounds(handle, { ...listedWindow, withListedBidCount: true }),
        await reader.findObservedRounds(handle, listedWindow),
      ] as const);
      expect(listed.map((record) => [record.round.auctionAttemptId, record.listedBidCount]))
        .toEqual([[8259n, { count: 47, observedAt: Temporal.Instant.from("2026-09-17T00:30:00Z") }]]);
      expect(unlisted.map((record) => "listedBidCount" in record)).toEqual([false]);

      await publishNextBuild(owner);
      const changed = await Effect.runPromise(arrivals.execute({
        workspaceId: workspace.workspaceId, month: kstMonth("2026-09"), businessIds: null, sinceBuildId: ACTIVE_BUILD_ID,
      }));
      // 명단 투찰(업체 열쇠)과 확장 관측(사업장 열쇠)이 같은 (공고, 사업장) 하나로 접힌다.
      expect(changed).toEqual({
        kind: "rows",
        keys: [{ auctionAttemptId: 8103n, registeredBusinessId: businessId, arrivedAt: Temporal.Instant.from("2026-09-07T00:11:00Z") }],
        throughBuildId: NEXT_BUILD_ID,
        asOf: NOW,
      });
      const after = await read({ ids: [8103n] });
      expect(after.rows.map((row) => [row.auctionId, row.result])).toEqual([["8103", "above-floor"]]);

      const forgotten = await Effect.runPromise(arrivals.execute({
        workspaceId: workspace.workspaceId, month: kstMonth("2026-09"), businessIds: null, sinceBuildId: 999n,
      }));
      expect(forgotten.kind).toBe("reload");
    });
  }, 240_000);

  test("내 지역 다른 공고는 계정이 넣은 공고를 빼고 옛 지역 코드를 가리며 30줄씩 이어 읽는다", async () => {
    await ledgerDatabase.withDatabase(async ({ api, owner }) => {
      const database = drizzle({ client: api });
      const account = new DrizzleAccountRepository(database as unknown as AccountDatabase);
      const { workspace, principalId } = await account.initializeAccount({ subject: "area-924", workspaceName: "지역 워크스페이스" });
      const mine = await account.registerBusiness({ workspaceId: workspace.workspaceId, principalId, businessNumber: myBusinessNumber });
      const other = await account.registerBusiness({ workspaceId: workspace.workspaceId, principalId, businessNumber: unobservedBusinessNumber });
      if (mine.kind !== "registered" || other.kind !== "registered") throw new Error("픽스처 사업장 등록이 실패했다");
      const businessId = mine.business.registeredBusinessId;
      // 업체로 이어지지 않은 사업장은 지난 투찰이 없어 운영자가 정한 옛 코드(광주/전체)를 쓴다.
      await owner`
        insert into app.registered_business_eligibility_area (registered_business_id, eligibility_area_code_value_id, set_by_principal_id)
        values (${other.business.registeredBusinessId}, ${GWANGJU}, ${principalId})`;
      // 다른 사업장 줄로 본 관측이어도 계정이 넣은 공고다.
      await owner`
        insert into app.business_eat_observation
          (workspace_id, registered_business_id, auction_attempt_id, bid_able, submitted_amount, first_observed_at, last_observed_at)
        values (${workspace.workspaceId}, ${other.business.registeredBusinessId}, 8259, true, 450000.00, '2026-09-17T00:00:00Z', '2026-09-17T00:00:00Z'),
          (${workspace.workspaceId}, ${businessId}, 8258, true, null, '2026-09-17T00:00:00Z', '2026-09-17T00:00:00Z')`;

      const snapshot = createUnitOfWork({
        transaction: (work) => database.transaction((transaction) => work(transaction), { isolationLevel: "repeatable read", accessMode: "read only" }),
      });
      const useCase = new ListMyAreaAwards(
        snapshot,
        new DrizzleRegisteredBusinessReader(),
        new DrizzleBusinessAreaReader(database as unknown as AccountDatabase),
        new DrizzleAuctionLedgerReader(),
        new DrizzleAreaAwardsReader(),
        fixedClock(NOW),
      );
      const read = async (cursor: bigint | null, businessIds: readonly bigint[] | null = null) =>
        myAreaAwardsV1ResponseSchema.parse(toMyAreaAwardsResponse(await Effect.runPromise(useCase.execute({
          workspaceId: workspace.workspaceId,
          query: { businessIds, searchText: null, cursor },
        }))));

      const first = await read(null);
      expect(first.businesses).toEqual([
        { businessId: businessId.toString(), areaSource: "past-bids" },
        { businessId: other.business.registeredBusinessId.toString(), areaSource: "operator" },
      ]);
      expect(first.areas.map((use) => [use.area.code, use.inUse])).toEqual([["17000", true], ["05000", false]]);
      // 대량 60회차 중 내 업체가 명단에 줄을 낸 8257과 다른 사업장 관측으로 넣은 8259를 뺀 58이다. 금액 없는 관측 8258은 남는다.
      expect(first.total).toBe(BULK_ATTEMPT_COUNT - 2);
      expect(first.rows).toHaveLength(30);
      expect(first.rows[0]).toMatchObject({
        auctionId: "8258",
        eligibilityAreas: [{ code: "17000" }],
        winner: { supplierPartyId: "7702" },
        participantCount: 1,
      });
      expect(first.rows.map((row) => row.auctionId)).not.toContain("8257");
      expect(first.nextCursor).toBe("8228");
      const second = await read(8228n);
      expect(second.rows.map((row) => row.auctionId)).toEqual(Array.from({ length: 28 }, (_row, index) => String(8227 - index)));
      expect(second.nextCursor).toBeNull();

      // 옛 코드만 가진 사업장을 고르면 그 코드의 공고가 없어 빈 목록이다.
      const legacyOnly = await read(null, [other.business.registeredBusinessId]);
      expect(legacyOnly).toMatchObject({ total: 0, rows: [], areas: [{ area: { code: "05000" }, inUse: false }] });
    });
  }, 240_000);
});
