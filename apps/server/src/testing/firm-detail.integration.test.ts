// docker PostgreSQL이 필요한 통합 테스트다. `own-bid.fixture.ts`의 업체 셋 위에 명단 상호, 업체 회차 mart build, 참가제한지역 회차 mart build를
// 얹는다. 여기서만 확인되는 것은 SQL이다 — 업체 상세가 가장 많이 넣은 묶음을 기본으로 세는지, 넣은 공고 커서가 build에 묶이는지, 이름 검색이
// 이름 같은 업체를 먼저 내는지, 하루 검색 한도가 API 역할로 원자적으로 세지는지(#936).
import { describe, expect, test } from "bun:test";
import { firmBidsV1ResponseSchema, firmProfileV1ResponseSchema, firmSearchV1ResponseSchema } from "@eatbid/contracts";
import { bidRate, canonicalDecimal, fixedClock, Temporal } from "@eatbid/domain";
import { drizzle } from "drizzle-orm/postgres-js";
import { Effect } from "effect";

import { GetFirmDetail } from "../modules/procurement/application/firm-detail";
import { FirmCursorStale, FirmQueryInvalid, FirmSearchQuotaExceeded } from "../modules/procurement/application/firm-failures";
import { SearchFirms } from "../modules/procurement/application/search-firms";
import { DrizzleFirmDetailReader } from "../modules/procurement/infrastructure/drizzle/drizzle-firm-detail-reader";
import { DrizzleFirmSearchUsageStore } from "../modules/procurement/infrastructure/drizzle/drizzle-firm-search-usage-store";
import { toFirmBidsResponse, toFirmProfileResponse, toFirmSearchResponse } from "../modules/procurement/presentation/http/firm-detail.presenter";
import { disposableDatabase } from "../../fixtures/disposable-database.fixture";
import { seedOwnBid, TARGET_ORGANIZATION_ID } from "../../fixtures/own-bid.fixture";

const AREA = 7651n;
const METHOD = 7661n;
/** 지금은 2026-12-15 12:00 KST다. 지난 12달은 2026-01~2026-12, 2년은 2025-01~2026-12(KST 달)이다. */
const NOW = Temporal.Instant.from("2026-12-15T03:00:00Z");
const PASS = { holdsPass: async () => true };

/**
 * 명단 상호다. 7701·7702는 상호가 똑같은 두 업체(`도란축산`)이고 7702가 더 늦게 넣었다(09-06 > 09-05). 7703은 상호에 검색어를 담은
 * `도란축산유통`이고 셋 가운데 가장 늦게(09-13) 넣었다 — 그래도 이름 같은 두 업체 뒤에 와야 한다.
 */
const labelSeed = `
  update core.bid_submission set supplier_label = null;
  update core.bid_submission set supplier_label = '도란축산' where auction_revision_id in (9101, 9102);
  insert into core.code_value (code_value_id, code_scheme_id, code) overriding system value values (7304, 7300, 'SHIPPER-4');
  insert into core.source_supplier_account
    (source_supplier_account_id, supplier_party_id, source_system, account_code_value_id, observation_id)
  overriding system value values (7804, 7703, 'eat', 7304, 6101);
  insert into core.bid_submission
    (auction_revision_id, auction_attempt_id, opened_at, roster_ordinal, source_supplier_account_id, supplier_party_id, submitted_at,
     amount, effective_amount, currency, bid_rate, rank, source_status_code_value_id, observation_id, supplier_label)
  select auction_revision_id, auction_attempt_id, opened_at, 50, 7804, 7703, submitted_at,
         amount, effective_amount, currency, bid_rate, rank, source_status_code_value_id, observation_id, '도란축산유통'
    from core.bid_submission where auction_revision_id = 9109 and roster_ordinal = 0;
`;

/**
 * 업체 7702의 회차 mart 줄이다. 12달 안 다섯 공고 가운데 넷이 (최저가, 88%) 묶음이고 하나(8106)가 90% 묶음이다. 2025-03 줄은 2년 안이고 그때
 * 상호가 `도란식품`이었다. 7703은 2025-06 한 줄뿐이라 12달이 비어 2년으로 열린다. 다섯 공고 모두 같은 시군구 제한이라 주로 낸 지역이 정해진다.
 */
const martSeed = `
  insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy)
  overriding system value values (7650, 'eat:eligibility-area', 'aT', 'source-managed', 'effective-dated'),
    (7660, 'eat:award-method', 'aT', 'source-managed', 'effective-dated');
  insert into core.code_value (code_value_id, code_scheme_id, code)
  overriding system value values (${AREA}, 7650, '15653'), (${METHOD}, 7660, '01');
  insert into ingest.source_release (source_release_id, source, release_name, status, as_of)
  values ('00000000-0000-4000-9000-000000000936', 'eat-936', 'release-936', 'planned', '2026-12-14T03:00:00Z');
  insert into mart.build (build_id, mart_name, source_release_id, calc_version, builder_version, region_scheme, status, as_of, started_at)
  overriding system value
  values (936, 'firm_round_entry', '00000000-0000-4000-9000-000000000936', 'firm-round-1', '${"b".repeat(40)}',
      null, 'building', '2026-12-14T03:00:00Z', '2026-12-14T03:00:00Z'),
    (937, 'eligibility_round', '00000000-0000-4000-9000-000000000936', 'eligibility-round-1', '${"a".repeat(40)}',
      'eat:eligibility-area', 'building', '2026-12-14T03:00:00Z', '2026-12-14T03:00:00Z');
  insert into mart.firm_round_entry
    (build_id, supplier_party_id, opened_at, auction_attempt_id, organization_id, award_method_code_value_id, floor_rate,
     roster_size, submission_count, bid_base_rate, awarded_bid_rate, result, winner_supplier_party_id, supplier_label)
  values
    (936, 7702, '2026-09-05T05:00:00Z', 8101, ${TARGET_ORGANIZATION_ID}, ${METHOD}, 88.000, 3, 1, 88.1000, 88.1000, 'awarded', 7702, '도란축산'),
    (936, 7702, '2026-09-06T05:00:00Z', 8102, ${TARGET_ORGANIZATION_ID}, ${METHOD}, 88.000, 4, 1, 88.0500, 88.0200, 'above-floor', 7701, '도란축산'),
    (936, 7702, '2026-09-08T05:00:00Z', 8104, ${TARGET_ORGANIZATION_ID}, ${METHOD}, 88.000, 5, 2, 87.9000, 87.9500, 'below-floor', 7701, '도란축산'),
    (936, 7702, '2026-09-09T05:00:00Z', 8105, ${TARGET_ORGANIZATION_ID}, ${METHOD}, 88.000, 6, 1, 88.3000, 88.3000, 'awarded', 7702, '도란축산'),
    (936, 7702, '2026-09-10T05:00:00Z', 8106, 43, ${METHOD}, 90.000, 2, 1, null, null, 'not-awarded', null, '도란축산'),
    (936, 7702, '2025-03-01T05:00:00Z', 8109, ${TARGET_ORGANIZATION_ID}, ${METHOD}, 88.000, 2, 1, 88.2000, 88.2000, 'awarded', 7702, '도란식품'),
    (936, 7703, '2025-06-01T05:00:00Z', 8110, ${TARGET_ORGANIZATION_ID}, ${METHOD}, 88.000, 2, 1, 88.4000, 88.4000, 'awarded', 7703, '도란축산유통');
  insert into mart.eligibility_round
    (build_id, auction_attempt_id, eligibility_area_code_value_id, opened_at, organization_id, result, joint_area, whole_sido)
  select 937, attempt, ${AREA}, '2026-09-05T05:00:00Z', ${TARGET_ORGANIZATION_ID}, 'awarded', false, false
    from unnest(array[8101, 8102, 8104, 8105, 8106]) attempt;
  update mart.build set status = 'verified', computed_at = '2026-12-14T03:05:00Z', row_count = 7 where build_id in (936, 937);
  update mart.build set status = 'active', activated_at = '2026-12-14T03:06:00Z' where build_id in (936, 937);
`;

const firmDatabase = disposableDatabase({
  task: "issue936-firm-detail",
  migrationApplyCount: 1,
  seed: async (owner) => {
    await seedOwnBid(owner);
    await owner.unsafe(labelSeed);
    await owner.unsafe(martSeed);
  },
});

const rate = (value: string) => bidRate(canonicalDecimal(value, 3));

describe("업체 상세·업체 찾기 PostgreSQL 읽기(#936)", () => {
  test("머리·요약은 가장 많이 넣은 묶음을 기본으로 세고 이전 이름·주로 낸 지역·상위 다섯을 낸다", async () => {
    await firmDatabase.withDatabase(async ({ api }) => {
      const detail = new GetFirmDetail(new DrizzleFirmDetailReader(drizzle({ client: api })), PASS, fixedClock(NOW));
      const profile = firmProfileV1ResponseSchema.parse(toFirmProfileResponse(await Effect.runPromise(detail.profile({
        workspaceId: 1n,
        supplierPartyId: 7702n,
        scope: { period: null, awardMethodId: null, floorRate: null },
        mostEnteredByDefault: true,
      })), { includeTopDetails: false, includeCollected: false }));
      if (profile.state !== "ready") throw new Error("이용권이 있는데 no-pass다");

      expect(profile.firm.name).toBe("도란축산");
      expect(profile.firm.previousNames.map((previous) => previous.name)).toEqual(["도란식품"]);
      expect(profile.firm.mainArea?.codeValueId).toBe(AREA.toString());
      expect(profile.firm.lastBidAt).toBe("2026-09-10T05:00:00Z");
      expect(profile.scope).toMatchObject({ period: "12m", floorRate: { value: "88.000" }, widened: false });
      expect(profile.scope.awardMethod?.codeValueId).toBe(METHOD.toString());
      expect(profile.bundles.map((bundle) => [bundle.floorRate?.value, bundle.auctionCount])).toEqual([["88.000", 4], ["90.000", 1]]);
      expect(profile.summary.auctionCount).toBe(4);
      expect(profile.summary.results).toEqual({ awarded: 2, aboveFloor: 1, belowFloor: 1, notAwarded: 0, unknown: 0 });
      // 낙찰 값 88.1·88.3의 아래쪽 가운데다.
      expect(profile.summary.wonBidRate).toEqual({ median: { value: "88.1000", unit: "percentage-points" }, sampleCount: 2 });
      expect(profile.months).toHaveLength(12);
      expect(profile.months.find((month) => month.month === "2026-09")).toEqual({ month: "2026-09", auctionCount: 4, wonCount: 2 });
      expect(profile.topOrganizations.map((top) => [top.organization.organizationId, top.auctionCount, top.wonCount])).toEqual([["41", 4, 2]]);
      expect(profile.topWinners).toEqual([{ supplierPartyId: "7701", name: "도란축산", auctionCount: 2 }]);
      expect(JSON.stringify(profile)).not.toContain("isCustomer");
    });
  });

  test("include=top-details면 학교 마지막 개찰과 가져간 업체 낙찰 값 가운데·늦은 값을 같은 범위 전체에서 센다(#1118)", async () => {
    await firmDatabase.withDatabase(async ({ api }) => {
      const detail = new GetFirmDetail(new DrizzleFirmDetailReader(drizzle({ client: api })), PASS, fixedClock(NOW));
      const profile = firmProfileV1ResponseSchema.parse(toFirmProfileResponse(await Effect.runPromise(detail.profile({
        workspaceId: 1n,
        supplierPartyId: 7702n,
        scope: { period: null, awardMethodId: null, floorRate: null },
        mostEnteredByDefault: true,
      })), { includeTopDetails: true, includeCollected: false }));
      if (profile.state !== "ready") throw new Error("이용권이 있는데 no-pass다");
      // 88% 묶음 안에서 학교 41의 마지막 공고는 09-09다. 90% 묶음의 09-10 공고는 다른 학교다.
      expect(profile.topOrganizations.map((top) => top.lastOpenedAt)).toEqual(["2026-09-09T05:00:00Z"]);
      // 7701이 딴 두 공고의 낙찰 값 88.02·87.95의 아래쪽 가운데이고, 늦은 개찰(09-08)부터 늘어놓는다.
      expect(profile.topWinners[0]?.awardedBidRate).toEqual({
        median: { value: "87.9500", unit: "percentage-points" },
        sampleCount: 2,
        latest: [{ value: "87.9500", unit: "percentage-points" }, { value: "88.0200", unit: "percentage-points" }],
      });
    });
  });

  test("기간을 보내지 않았는데 12달에 넣은 공고가 없으면 2년으로 열고, 이용권이 없으면 아무것도 싣지 않는다", async () => {
    await firmDatabase.withDatabase(async ({ api }) => {
      const reader = new DrizzleFirmDetailReader(drizzle({ client: api }));
      const input = { workspaceId: 1n, supplierPartyId: 7703n, scope: { period: null, awardMethodId: null, floorRate: null }, mostEnteredByDefault: true };
      const widened = toFirmProfileResponse(await Effect.runPromise(new GetFirmDetail(reader, PASS, fixedClock(NOW)).profile(input)), { includeTopDetails: false, includeCollected: false });
      if (widened.state !== "ready") throw new Error("이용권이 있는데 no-pass다");
      expect(widened.scope).toMatchObject({ period: "24m", widened: true });
      expect(widened.summary.auctionCount).toBe(1);
      expect(widened.months).toHaveLength(24);

      const closed = new GetFirmDetail(reader, { holdsPass: async () => false }, fixedClock(NOW));
      expect(toFirmProfileResponse(await Effect.runPromise(closed.profile(input)), { includeTopDetails: true, includeCollected: false })).toEqual({ state: "no-pass" });
    });
  });

  test("넣은 공고는 개찰 늦은 순 커서로 잇고, 커서는 그 build에 묶여 build가 다르면 409·범위 밖이면 400이다", async () => {
    await firmDatabase.withDatabase(async ({ api }) => {
      const detail = new GetFirmDetail(new DrizzleFirmDetailReader(drizzle({ client: api })), PASS, fixedClock(NOW));
      const base = {
        workspaceId: 1n,
        supplierPartyId: 7702n,
        scope: { period: "12m" as const, awardMethodId: METHOD, floorRate: rate("88.000") },
        awardedOnly: false,
        organizationId: null,
        limit: 3,
      };
      const first = firmBidsV1ResponseSchema.parse(toFirmBidsResponse(await Effect.runPromise(detail.bids({ ...base, cursor: null })), { includeCollected: false }));
      if (first.state !== "ready") throw new Error("이용권이 있는데 no-pass다");
      expect(first.rows.map((row) => row.auctionId)).toEqual(["8105", "8104", "8102"]);
      expect(first.totalCount).toBe(4);
      expect(first.nextCursor).toBe("8102");
      expect(first.rows[1]).toMatchObject({ result: "below-floor", winner: { supplierPartyId: "7701", name: "도란축산" }, submissionCount: 2 });

      const second = toFirmBidsResponse(await Effect.runPromise(detail.bids({ ...base, cursor: { auctionAttemptId: 8102n, buildId: 936n } })), { includeCollected: false });
      if (second.state !== "ready") throw new Error("이용권이 있는데 no-pass다");
      expect(second.rows.map((row) => row.auctionId)).toEqual(["8101"]);
      expect(second.nextCursor).toBeNull();

      const won = toFirmBidsResponse(await Effect.runPromise(detail.bids({ ...base, awardedOnly: true, cursor: null })), { includeCollected: false });
      expect(won.state === "ready" ? won.rows.map((row) => row.auctionId) : []).toEqual(["8105", "8101"]);

      const stale = await Effect.runPromise(Effect.flip(detail.bids({ ...base, cursor: { auctionAttemptId: 8102n, buildId: 999n } })));
      expect(stale).toBeInstanceOf(FirmCursorStale);
      const missing = await Effect.runPromise(Effect.flip(detail.bids({ ...base, cursor: { auctionAttemptId: 8106n, buildId: 936n } })));
      expect(missing).toBeInstanceOf(FirmQueryInvalid);
    });
  });

  test("이름 검색은 상호가 검색어와 똑같은 업체를 먼저, 그 안에서 늦게 넣은 순으로 내고 하루 한도를 API 역할로 원자적으로 센다", async () => {
    await firmDatabase.withDatabase(async ({ api }) => {
      const [principal] = await api.unsafe(`insert into app.principal default values returning principal_id::text as id`);
      const principalId = BigInt(String(principal!.id));
      const database = drizzle({ client: api });
      const searchFirms = new SearchFirms(
        new DrizzleFirmDetailReader(database),
        new DrizzleFirmSearchUsageStore(database),
        PASS,
        fixedClock(NOW),
        2,
      );
      const input = { workspaceId: 1n, principalId, text: "도란축산", afterSupplierPartyId: null, limit: 2, includeMainArea: false };

      const first = firmSearchV1ResponseSchema.parse(toFirmSearchResponse(
        await Effect.runPromise(searchFirms.execute({ ...input, includeMainArea: true })),
        { includeCollected: false },
      ));
      if (first.state !== "ready") throw new Error("이용권이 있는데 no-pass다");
      expect(first.rows.map((row) => [row.supplierPartyId, row.sameName])).toEqual([["7702", true], ["7701", true]]);
      expect(first.sameNameCount).toBe(2);
      expect(first.totalCount).toBe(3);
      expect(first.nextCursor).toBe("7701");
      expect(first.quota).toEqual({ day: "2026-12-15", used: 1, limit: 2 });
      expect(first.rows[0]?.recent).toMatchObject({ auctionCount: 5, wonCount: 2, topOrganization: { organizationId: "41" } });
      // include=main-area면 업체 상세와 같은 판정이다. 7702는 12달 다섯 공고가 한 시군구라 정해지고, 7701은 넣은 공고가 없어 정하지 않는다.
      expect(first.rows.map((row) => row.mainArea?.codeValueId ?? null)).toEqual([AREA.toString(), null]);
      expect(first.meta.mainAreaLineage?.buildId).toBe("937");

      // 같은 검색의 다음 쪽은 횟수를 쓰지 않는다.
      const next = toFirmSearchResponse(await Effect.runPromise(searchFirms.execute({ ...input, afterSupplierPartyId: 7701n })), { includeCollected: false });
      if (next.state !== "ready") throw new Error("이용권이 있는데 no-pass다");
      expect(next.rows.map((row) => [row.supplierPartyId, row.name, row.sameName])).toEqual([["7703", "도란축산유통", false]]);
      // 원하지 않은 응답에는 주로 낸 지역 key가 없다 — 그 key를 모르는 옛 web이 그대로 읽는다.
      expect(Object.hasOwn(next.rows[0] ?? {}, "mainArea")).toBe(false);
      expect(Object.hasOwn(next.meta, "mainAreaLineage")).toBe(false);
      expect(next.quota.used).toBe(1);

      await Effect.runPromise(searchFirms.execute({ ...input, text: "축산" }));
      const over = await Effect.runPromise(Effect.flip(searchFirms.execute(input)));
      expect(over).toBeInstanceOf(FirmSearchQuotaExceeded);
      const [stored] = await api.unsafe(`select count from app.firm_search_usage where principal_id = ${principalId.toString()}`);
      expect(Number(stored!.count)).toBe(2);
    });
  });
});
