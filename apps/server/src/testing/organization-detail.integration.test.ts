// docker PostgreSQL이 필요한 통합 테스트다. `own-bid.fixture.ts`의 기관 41 회차 위에 참가제한지역 연결, 지역 회차 mart build, 업체 회차 mart
// build를 얹는다. 여기서만 확인되는 것은 SQL이다 — 학교 상세의 머리·요약이 장부와 같은 12달 창으로 세는지, 자주 넣는 업체가 넣은 횟수 순·1년
// 창으로 묶이고 고객 배정을 싣지 않는지, 기관 범위 낙찰 점이 여러 지역에 열린 공고를 한 점으로 세고 조건 칸 ifToggled를 내는지(#933).
import { describe, expect, test } from "bun:test";
import {
  awardPointsV1ResponseSchema,
  myOrganizationRecordV1ResponseSchema,
  organizationBiddersV1ResponseSchema,
  organizationProfileV1ResponseSchema,
} from "@eatbid/contracts";
import { bidRate, canonicalDecimal, fixedClock, krw, Temporal } from "@eatbid/domain";
import { drizzle } from "drizzle-orm/postgres-js";
import { Effect } from "effect";

import { DrizzleAccountRepository, type AccountDatabase } from "../modules/account/infrastructure/drizzle/drizzle-account-repository";
import { DrizzleRegisteredBusinessReader } from "../modules/account/infrastructure/drizzle/drizzle-registered-business-reader";
import { GetAuctionLedger } from "../modules/procurement/application/get-auction-ledger";
import { GetOrganizationDetail, ListOrganizationAwardPoints } from "../modules/procurement/application/organization-detail";
import { OrganizationNotFound } from "../modules/procurement/application/organization-not-found";
import { GetMyOrganizationRecord } from "../modules/procurement/application/organization-record";
import { DrizzleAuctionLedgerReader } from "../modules/procurement/infrastructure/drizzle/drizzle-auction-ledger-reader";
import { DrizzleAwardPointsReader } from "../modules/procurement/infrastructure/drizzle/drizzle-award-points-reader";
import { DrizzleLearnedPickReader } from "../modules/procurement/infrastructure/drizzle/drizzle-learned-pick-reader";
import { DrizzleOrganizationDetailReader } from "../modules/procurement/infrastructure/drizzle/drizzle-organization-detail-reader";
import { toAwardPointsResponse } from "../modules/procurement/presentation/http/award-points.presenter";
import {
  toMyOrganizationRecordResponse,
  toOrganizationBiddersResponse,
  toOrganizationProfileResponse,
} from "../modules/procurement/presentation/http/organization-detail.presenter";
import { createUnitOfWork } from "../platform/database/unit-of-work";
import { disposableDatabase } from "../../fixtures/disposable-database.fixture";
import { ACTIVE_BUILD_ID, myBusinessNumber, seedOwnBid, TARGET_ORGANIZATION_ID } from "../../fixtures/own-bid.fixture";

const AREA = 7651n;
const OTHER_AREA = 7652n;
/** 지금은 2026-12-15 12:00 KST다. 기관 장부의 지난 12달은 2026-01~2026-12(KST 달)이다. */
const NOW = Temporal.Instant.from("2026-12-15T03:00:00Z");

/**
 * 기관 41의 회차 요약 넷의 개찰 시각·기초금액이다. 8101·8102·8104가 창 안, 8103은 2025-12-31 23:00 KST라 창 밖이다. 창 안 기초금액은
 * 30만·50만·90만이라 아래쪽 가운데가 50만이다.
 */
const openedSeed = `
  update mart.org_round_summary set opened_at = '2026-09-05T05:00:00Z', planned_amount = 990000.00, base_amount = 300000.00
   where build_id = ${ACTIVE_BUILD_ID} and auction_attempt_id = 8101;
  update mart.org_round_summary set opened_at = '2026-09-06T05:00:00Z', planned_amount = 990000.00, base_amount = 500000.00
   where build_id = ${ACTIVE_BUILD_ID} and auction_attempt_id = 8102;
  update mart.org_round_summary set opened_at = '2025-12-31T14:00:00Z', base_amount = 100000.00
   where build_id = ${ACTIVE_BUILD_ID} and auction_attempt_id = 8103;
  update mart.org_round_summary set opened_at = '2026-10-01T02:00:00Z', base_amount = 900000.00
   where build_id = ${ACTIVE_BUILD_ID} and auction_attempt_id = 8104;
`;

/**
 * 참가제한지역 둘과 회차 연결이다 — 8101은 두 지역에 함께 열렸다. 지역 회차 mart(기준 2026-12-14 12:00 KST)는 8101을 지역마다 한 줄씩,
 * 8102를 한 줄, 8104를 명단 모름(참여 null) 유찰로 싣는다. 9901은 다른 기관의 낙찰이라 기관 범위에 들지 않는다.
 *
 * 업체 회차 mart는 넣은 횟수 순이 7702(3번, 낙찰 1) → 7701(2번, 낙찰 1) → 7703(1번)이 되게 한다. 7703의 2025-06 줄은 창 밖이고, 다른 기관
 * 43의 줄은 범위 밖이다.
 */
const martSeed = `
  insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy)
  overriding system value values (7650, 'eat:eligibility-area', 'aT', 'source-managed', 'effective-dated');
  insert into core.code_value (code_value_id, code_scheme_id, code)
  overriding system value values (${AREA}, 7650, '15653'), (${OTHER_AREA}, 7650, '15000');
  insert into core.auction_revision_code_value (auction_revision_id, code_value_id, role)
  values (9101, ${AREA}, 'eligibility_area'), (9101, ${OTHER_AREA}, 'eligibility_area'), (9102, ${AREA}, 'eligibility_area');
  insert into ingest.source_release (source_release_id, source, release_name, status, as_of)
  values ('00000000-0000-4000-9000-000000000933', 'eat-933', 'release-933', 'planned', '2026-12-14T03:00:00Z');
  insert into mart.build (build_id, mart_name, source_release_id, calc_version, builder_version, region_scheme, status, as_of, started_at)
  overriding system value
  values (933, 'eligibility_round', '00000000-0000-4000-9000-000000000933', 'eligibility-round-1', '${"a".repeat(40)}',
      'eat:eligibility-area', 'building', '2026-12-14T03:00:00Z', '2026-12-14T03:00:00Z'),
    (934, 'firm_round_entry', '00000000-0000-4000-9000-000000000933', 'firm-round-1', '${"b".repeat(40)}',
      null, 'building', '2026-12-14T03:00:00Z', '2026-12-14T03:00:00Z');
  insert into mart.eligibility_round
    (build_id, auction_attempt_id, eligibility_area_code_value_id, opened_at, organization_id, floor_rate, base_amount, currency,
     participant_count, result, awarded_bid_rate, above_floor_pp, joint_area, whole_sido)
  values
    (933, 8101, ${AREA}, '2026-09-05T05:00:00Z', ${TARGET_ORGANIZATION_ID}, 90.000, 300000.00, 'KRW', 5, 'awarded', 90.5000, 0.5000, true, false),
    (933, 8101, ${OTHER_AREA}, '2026-09-05T05:00:00Z', ${TARGET_ORGANIZATION_ID}, 90.000, 300000.00, 'KRW', 5, 'awarded', 90.5000, 0.5000, true, false),
    (933, 8102, ${AREA}, '2026-09-06T05:00:00Z', ${TARGET_ORGANIZATION_ID}, 88.000, 500000.00, 'KRW', 3, 'awarded', 88.1000, 0.1000, false, false),
    (933, 8104, ${AREA}, '2026-10-01T02:00:00Z', ${TARGET_ORGANIZATION_ID}, 90.000, 900000.00, 'KRW', null, 'not-awarded', null, null, false, false),
    (933, 9901, ${AREA}, '2026-11-01T02:00:00Z', 43, 90.000, 300000.00, 'KRW', 4, 'awarded', 90.2000, 0.2000, false, false);
  insert into mart.firm_round_entry
    (build_id, supplier_party_id, opened_at, auction_attempt_id, organization_id, roster_size, submission_count, result,
     winner_supplier_party_id, supplier_label)
  values
    (934, 7702, '2026-09-05T05:00:00Z', 8101, ${TARGET_ORGANIZATION_ID}, 3, 1, 'awarded', 7702, '도란축산'),
    (934, 7702, '2026-09-06T05:00:00Z', 8102, ${TARGET_ORGANIZATION_ID}, 3, 2, 'above-floor', 7701, '도란축산'),
    (934, 7702, '2026-10-01T02:00:00Z', 8104, ${TARGET_ORGANIZATION_ID}, 2, 1, 'not-awarded', null, '도란축산'),
    (934, 7701, '2026-09-05T05:00:00Z', 8101, ${TARGET_ORGANIZATION_ID}, 3, 2, 'below-floor', 7702, '내 업체'),
    (934, 7701, '2026-09-06T05:00:00Z', 8102, ${TARGET_ORGANIZATION_ID}, 3, 1, 'awarded', 7701, '내 업체'),
    (934, 7703, '2026-09-06T05:00:00Z', 8102, ${TARGET_ORGANIZATION_ID}, 3, 1, 'above-floor', 7701, '세 번째'),
    (934, 7703, '2025-06-01T02:00:00Z', 8109, ${TARGET_ORGANIZATION_ID}, 2, 1, 'awarded', 7703, '세 번째'),
    (934, 7703, '2026-11-01T02:00:00Z', 9901, 43, 4, 1, 'awarded', 7703, '세 번째');
  update mart.build set status = 'verified', computed_at = '2026-12-14T03:05:00Z', row_count = 5 where build_id = 933;
  update mart.build set status = 'verified', computed_at = '2026-12-14T03:05:00Z', row_count = 8 where build_id = 934;
  update mart.build set status = 'active', activated_at = '2026-12-14T03:06:00Z' where build_id in (933, 934);
`;

const organizationDatabase = disposableDatabase({
  task: "issue933-organization-detail",
  migrationApplyCount: 1,
  seed: async (owner) => {
    await seedOwnBid(owner, { beforeActivation: async (client) => { await client.unsafe(openedSeed); } });
    await owner.unsafe(martSeed);
  },
});

describe("학교 상세 PostgreSQL 읽기(#933)", () => {
  test("머리·요약·자주 넣는 업체·기관 낙찰 점은 같은 기관의 창 안 회차만 세고 고객 배정을 싣지 않는다", async () => {
    await organizationDatabase.withDatabase(async ({ api }) => {
      const database = drizzle({ client: api });
      const detail = new GetOrganizationDetail(new DrizzleOrganizationDetailReader(database), fixedClock(NOW));

      const profile = organizationProfileV1ResponseSchema.parse(
        toOrganizationProfileResponse(await Effect.runPromise(detail.profile(TARGET_ORGANIZATION_ID))),
      );
      expect(profile.organization).toMatchObject({ organizationId: TARGET_ORGANIZATION_ID.toString(), type: "school" });
      expect(profile.meta.window).toEqual({ fromMonth: "2026-01", throughMonth: "2026-12" });
      // 8103은 창 밖이다. 참여는 명단 모름(8104)을 빼고 [3, 5]의 아래쪽 가운데, 기초금액은 [30만, 50만, 90만]의 가운데다.
      expect(profile.summary).toEqual({
        auctionCount: 3,
        participants: { median: 3, sampleCount: 2 },
        baseAmount: { median: { amount: "500000.00", currency: "KRW" }, sampleCount: 3 },
      });
      expect(profile.eligibilityAreas.map((entry) => [entry.area.codeValueId, entry.auctionCount]))
        .toEqual([[AREA.toString(), 2], [OTHER_AREA.toString(), 1]]);
      expect(profile.meta.roundSummaryBuild.buildId).toBe(ACTIVE_BUILD_ID.toString());
      expect(profile.meta.eligibilityRoundBuild.buildId).toBe("933");

      const bidders = organizationBiddersV1ResponseSchema.parse(
        toOrganizationBiddersResponse(await Effect.runPromise(detail.bidders(TARGET_ORGANIZATION_ID)), { includeCollected: false }),
      );
      // 넣은 횟수 순이고, 7703의 창 밖 줄과 다른 기관 줄은 세지 않는다.
      expect(bidders.bidders.map((row) => [row.supplierPartyId, row.bidCount, row.wonCount]))
        .toEqual([["7702", 3, 1], ["7701", 2, 1], ["7703", 1, 0]]);
      // 업체 줄은 정체성·이름·두 셈뿐이다 — 고객 여부·금액·순위 칸이 없다(PDR-0032 결정 7).
      for (const row of bidders.bidders) expect(Object.keys(row).sort()).toEqual(["bidCount", "name", "supplierPartyId", "wonCount"]);
      expect(bidders.meta).toMatchObject({ auctionCount: 3, bidderCount: 3, lineage: { buildId: "934" } });

      const points = new ListOrganizationAwardPoints(new DrizzleAwardPointsReader(database));
      const read = (off: readonly ("floor-rate" | "base-amount")[]) => Effect.runPromise(points.execute({
        organizationId: TARGET_ORGANIZATION_ID,
        period: "12m",
        floorRate: bidRate(canonicalDecimal("90.000", 3)),
        baseAmountNear: krw(canonicalDecimal("300000.00", 2)),
        off: new Set(off),
      }));
      const filtered = awardPointsV1ResponseSchema.parse(toAwardPointsResponse(await read([])));
      // 8101은 두 지역에 열렸어도 한 점이다. 하한 88%인 8102와 다른 기관의 9901은 빠진다.
      expect(filtered.points.map((point) => point.auctionId)).toEqual(["8101"]);
      // 하한율 칸을 끄면 8102(50만, 0.5~2배 안)가 더해져 2건, 기초금액 칸을 끄면 그대로 1건이다.
      expect(filtered.facets.floorRate).toMatchObject({ applied: true, ifToggled: 2 });
      expect(filtered.facets.baseAmount).toMatchObject({ applied: true, ifToggled: 1 });
      expect(filtered.facets.periods).toEqual([{ period: "12m", count: 1 }, { period: "6m", count: 1 }]);
      const all = awardPointsV1ResponseSchema.parse(toAwardPointsResponse(await read(["floor-rate", "base-amount"])));
      expect(all.points.map((point) => point.auctionId)).toEqual(["8102", "8101"]);
      expect(all.meta.sampleCount).toBe(2);

      expect(await Effect.runPromise(Effect.flip(detail.profile(999n)))).toBeInstanceOf(OrganizationNotFound);
      expect(await Effect.runPromise(Effect.flip(detail.bidders(999n)))).toBeInstanceOf(OrganizationNotFound);
    });
  }, 180_000);

  test("내 성적은 기관 장부를 사업장마다 세어 넣은 공고와 낙찰을 낸다", async () => {
    await organizationDatabase.withDatabase(async ({ api }) => {
      const database = drizzle({ client: api });
      const account = new DrizzleAccountRepository(database as unknown as AccountDatabase);
      const { workspace, principalId } = await account.initializeAccount({ subject: "school-933", workspaceName: "학교 상세 워크스페이스" });
      const registered = await account.registerBusiness({ workspaceId: workspace.workspaceId, principalId, businessNumber: myBusinessNumber });
      if (registered.kind !== "registered") throw new Error("픽스처 사업장 등록이 실패했다");
      const snapshot = createUnitOfWork({
        transaction: (work) => database.transaction((transaction) => work(transaction), { isolationLevel: "repeatable read", accessMode: "read only" }),
      });
      const ledger = new GetAuctionLedger(
        snapshot, new DrizzleRegisteredBusinessReader(), new DrizzleAuctionLedgerReader(), new DrizzleLearnedPickReader(database), fixedClock(NOW),
      );
      const record = myOrganizationRecordV1ResponseSchema.parse(toMyOrganizationRecordResponse(await Effect.runPromise(
        new GetMyOrganizationRecord(ledger).execute({ workspaceId: workspace.workspaceId, organizationId: TARGET_ORGANIZATION_ID }),
      )));
      // 내 업체(7701)는 창 안 공고 가운데 8101에만 명단 줄이 있고, 그 공고의 낙찰자가 아니다.
      expect(record.businesses).toEqual([
        { businessId: registered.business.registeredBusinessId.toString(), linked: true, enteredCount: 1, wonCount: 0 },
      ]);
      expect(record.totals).toEqual({ enteredCount: 1, wonCount: 0 });
      expect(record.meta.window).toEqual({ fromMonth: "2026-01", throughMonth: "2026-12" });
    });
  }, 180_000);

  test("임시 PostgreSQL 컨테이너를 남기지 않는다", async () => {
    await organizationDatabase.expectOwnedContainersCleanedUp();
  });
});
