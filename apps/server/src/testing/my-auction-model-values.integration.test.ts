// docker PostgreSQL이 필요한 통합 테스트다. `own-bid.fixture.ts`의 회차 위에 개찰 시각·하한율·격리·마감 시각·투찰 시각과 재생 성적 build 하나를
// 얹고, 실제 서버로 방식별 지난 값 operation(#1197)을 부른다. 여기서만 확인되는 것은 SQL과 HTTP다 — 재생 공고 줄을 회차 요약이 고정한
// 개정본으로 읽는지, 전국 규칙이 마감 1시간 전까지(같은 시각 포함) 들어온 투찰만 세고 다 들어오지 않은 명단은 세지 않는지, eatbid 추천 값이
// `getMyAuctionReplayValues`와 같은지, 남의 사업장이 하나라도 끼면 403인지, 개인 응답 헤더가 붙는지.
import { describe, expect, test } from "bun:test";
import request from "supertest";
import { meV1Operations, myAuctionModelValuesV1Operations, myAuctionReplayValuesV1Operations } from "@eatbid/contracts";
import { Temporal } from "@eatbid/domain";

import { createApp } from "../bootstrap/create-app";
import { parseEnvironment } from "../platform/config/environment";
import { createTestAuth, signInThroughAdapter, testAuthSecret } from "../../fixtures/auth-session.fixture";
import { disposableDatabase } from "../../fixtures/disposable-database.fixture";
import {
  ACTIVE_BUILD_ID,
  MY_SUPPLIER_PARTY_ID,
  myBusinessNumber,
  seedOwnBid,
  unobservedBusinessNumber,
} from "../../fixtures/own-bid.fixture";

const origin = "http://localhost:3000";
const SCORE_BUILD = 732n;
const RELEASE = "00000000-0000-0000-0000-000000000401";

/**
 * 회차 요약은 #1175 통합 시험과 같은 갈래다(합성 값, 기초금액 500,000원·하한 90.000%).
 * - 8101·8104: 내 업체(7701)가 넣은 하한 90% 개찰 회차. 8104는 K2 줄이 없다. 8105: 하한 88%. 8106: 격리. 8102: 다른 업체만 넣은 회차.
 * mart 줄은 build가 building일 때만 쓸 수 있어 활성화 전에 바꾼다.
 */
const roundSeed = `
  update mart.org_round_summary set opened_at = '2026-09-05T05:00:00Z' where build_id = ${ACTIVE_BUILD_ID} and auction_attempt_id = 8101;
  update mart.org_round_summary set opened_at = '2026-09-06T05:00:00Z' where build_id = ${ACTIVE_BUILD_ID} and auction_attempt_id = 8102;
  update mart.org_round_summary set opened_at = '2026-09-08T05:00:00Z' where build_id = ${ACTIVE_BUILD_ID} and auction_attempt_id = 8104;
  update mart.org_round_summary set opened_at = '2026-09-09T05:00:00Z', floor_rate = 88.000
   where build_id = ${ACTIVE_BUILD_ID} and auction_attempt_id = 8105;
  update mart.org_round_summary set opened_at = '2026-09-10T05:00:00Z', quarantine_reason = 'opening-gap-over-45-days'
   where build_id = ${ACTIVE_BUILD_ID} and auction_attempt_id = 8106;
  update mart.org_round_summary set opened_at = '2026-09-12T05:00:00Z' where build_id = ${ACTIVE_BUILD_ID} and auction_attempt_id = 8108;
  update mart.org_round_summary set opened_at = '2026-09-14T05:00:00Z' where build_id = ${ACTIVE_BUILD_ID} and auction_attempt_id = 8200;
`;

/**
 * 전국 규칙 재료다(core는 회차 요약이 고정한 개정본을 쓴다).
 * - 8101: 마감 05:58, 투찰 04:57·04:58·04:59 → 마감 1시간 전(04:58, 같은 시각 포함)까지 2곳 → 대역 2~9곳. 경계를 빼면 1곳이라 값이 없다.
 * - 8102: 마감 05:00, 투찰 01:00·04:30 → 마감 1시간 전(04:00)까지 1곳 → 대역 아래. 뒤 투찰까지 세면 2곳이라 값이 생긴다.
 * - 8104: 명단 수는 3인데 발행된 줄은 2줄이다. 두 줄 모두 마감 1시간 전에 들어왔어도 명단이 다 오지 않아 참여 수를 모른다.
 * - 8108: 두 줄 가운데 하나만 투찰 시각이 있다 → 참여 수를 모른다. 8200: 명단이 관측되지 않았다 → 참여 수를 모른다.
 */
const ruleSeed = `
  update core.auction_revision set deadline_at = '2026-09-05T05:58:00Z' where auction_revision_id = 9101;
  update core.auction_revision set deadline_at = '2026-09-06T05:00:00Z' where auction_revision_id = 9102;
  update core.auction_revision set deadline_at = '2026-09-08T04:00:00Z' where auction_revision_id = 9104;
  update core.auction_revision set deadline_at = '2026-09-12T04:00:00Z' where auction_revision_id = 9108;
  update core.auction_revision set deadline_at = '2026-09-14T04:00:00Z' where auction_revision_id = 9200;
  update core.bid_submission set submitted_at = '2026-09-06T01:00:00Z' where auction_revision_id = 9102 and roster_ordinal = 0;
  update core.bid_submission set submitted_at = '2026-09-06T04:30:00Z' where auction_revision_id = 9102 and roster_ordinal = 1;
  update core.bid_submission set submitted_at = '2026-09-08T01:00:00Z' where auction_revision_id = 9104;
  update core.bid_submission set submitted_at = '2026-09-12T01:00:00Z' where auction_revision_id = 9108 and roster_ordinal = 0;
`;

/** 재생 성적 build다. #1175 통합 시험과 같은 줄이라 9월 선정은 기록 부족으로 전국 1등 K2다(ADR 0124). */
const scoreSeed = `
  insert into mart.build (build_id, mart_name, source_release_id, calc_version, builder_version, status, as_of, started_at)
  overriding system value
  values (${SCORE_BUILD}, 'value_model_score', '${RELEASE}', 'vcr4', '${"e".repeat(40)}', 'building',
      '2026-12-19T00:00:00Z', '2026-12-19T00:00:00Z');
  insert into mart.value_model_score
    (build_id, supplier_party_id, award_month_kst, model_id, model_version, source, outcome,
     auction_count, expected_wins, replay_wins, expected_amount, replay_amount,
     actual_expected_wins, actual_replay_wins, actual_expected_amount, actual_replay_amount,
     wins_difference_low, wins_difference_high, amount_difference_low, amount_difference_high,
     computed_in_build_id, source_release_id, calc_version, computed_at)
  select ${SCORE_BUILD}, ${MY_SUPPLIER_PARTY_ID}, '2026-08-01', model, model || '-v1', 'replay', 'computed',
         30, 3.250000, 3, 31000000.00, 30000000.00, 2.000000, 2, 20000000.00, 19000000.00,
         -0.500000, 2.750000, -1500000.00, 23500000.00, ${SCORE_BUILD}, '${RELEASE}', 'vcr4', '2026-12-19T00:50:00Z'
    from unnest(array['k2', 'v6', 'b0']) as model;
  insert into mart.value_model_score_round
    (build_id, supplier_party_id, auction_attempt_id, auction_revision_id, award_month_kst, model_id,
     multiple_ten_thousandths, replay_awarded, in_sample, computed_in_build_id, source_release_id, calc_version, computed_at)
  values (${SCORE_BUILD}, ${MY_SUPPLIER_PARTY_ID}, 8101, 9101, '2026-09-01', 'k2', 9937, false, false, ${SCORE_BUILD}, '${RELEASE}', 'vcr4', '2026-12-19T00:50:00Z'),
    (${SCORE_BUILD}, ${MY_SUPPLIER_PARTY_ID}, 8101, 9101, '2026-09-01', 'b0', 9925, true, false, ${SCORE_BUILD}, '${RELEASE}', 'vcr4', '2026-12-19T00:50:00Z'),
    (${SCORE_BUILD}, ${MY_SUPPLIER_PARTY_ID}, 8104, 9104, '2026-09-01', 'b0', 9940, true, false, ${SCORE_BUILD}, '${RELEASE}', 'vcr4', '2026-12-19T00:50:00Z'),
    (${SCORE_BUILD}, ${MY_SUPPLIER_PARTY_ID}, 8106, 9106, '2026-09-01', 'b0', 9925, false, false, ${SCORE_BUILD}, '${RELEASE}', 'vcr4', '2026-12-19T00:50:00Z');
  update mart.build set status = 'verified', computed_at = '2026-12-19T00:55:00Z', row_count = 3 where build_id = ${SCORE_BUILD};
  update mart.build set status = 'active', activated_at = '2026-12-19T00:56:00Z' where build_id = ${SCORE_BUILD};
`;

const modelDatabase = disposableDatabase({
  task: "1197-auction-model-values",
  migrationApplyCount: 1,
  seed: async (owner) => {
    await seedOwnBid(owner, { beforeActivation: async (client) => { await client.unsafe(roundSeed); } });
    await owner.unsafe(ruleSeed);
    await owner.unsafe(scoreSeed);
  },
});

function environmentFor(databaseUrl: string) {
  return parseEnvironment({
    NODE_ENV: "test",
    PORT: "0",
    CORS_ORIGINS: origin,
    DATABASE_URL: databaseUrl,
    BETTER_AUTH_SECRET: testAuthSecret,
    BETTER_AUTH_URL: origin,
    GOOGLE_CLIENT_ID: "test-client-id",
    GOOGLE_CLIENT_SECRET: "test-client-secret",
  });
}

const initializePath = meV1Operations.initializeCurrentAccount.buildPath({ path: undefined });
const businessesPath = meV1Operations.listMyBusinesses.buildPath({ path: undefined });
const valuesPath = (businessId: readonly string[], auctionId: readonly string[], modelId?: readonly string[]) =>
  myAuctionModelValuesV1Operations.getMyAuctionModelValues.buildPath({
    path: undefined,
    query: { businessId: [...businessId], auctionId: [...auctionId], ...(modelId === undefined ? {} : { modelId: [...modelId] }) },
  });
const replayPath = (businessId: string, auctionId: readonly string[]) =>
  myAuctionReplayValuesV1Operations.getMyAuctionReplayValues.buildPath({ path: undefined, query: { businessId, auctionId: [...auctionId] } });

const rate = (value: string) => ({ value, unit: "percentage-points" });
const none = (reason: string) => ({ state: "none", reason });

type Row = { auctionId: string; openedMonth: string | null; replay: unknown; models: Record<string, unknown>[] };

describe("방식별 지난 값 HTTP(PostgreSQL)", () => {
  test("사업장마다 공고별 방식 값과 eatbid 추천 값을 내고, 남의 사업장이 끼면 403이며, 응답은 개인 응답 헤더를 단다", async () => {
    await modelDatabase.withDatabase(async ({ api, apiUrl }) => {
      const { auth } = createTestAuth(api);
      const mine = (await signInThroughAdapter(auth, { email: "models-mine@example.com" })).headers.get("cookie")!;
      const stranger = (await signInThroughAdapter(auth, { email: "models-stranger@example.com" })).headers.get("cookie")!;
      const runtime = await createApp({
        environment: environmentFor(apiUrl),
        logWriter: () => undefined,
        databaseReadiness: { isReady: () => Promise.resolve(true) },
      });
      const server = await runtime.listen(0, "127.0.0.1");
      try {
        const register = async (cookie: string, businessNumber: string): Promise<string> => {
          const response = await request(server).post(businessesPath).set("cookie", cookie).set("origin", origin).send({ businessNumber });
          expect(response.status).toBe(201);
          return response.body.business.businessId as string;
        };
        await request(server).post(initializePath).set("cookie", mine).set("origin", origin);
        await request(server).post(initializePath).set("cookie", stranger).set("origin", origin);
        const myBusiness = await register(mine, myBusinessNumber);
        const myUnlinked = await register(mine, unobservedBusinessNumber);
        // 다른 계정도 같은 번호를 등록할 수 있다. 그래도 내 사업장 id로는 읽지 못한다.
        const strangerBusiness = await register(stranger, myBusinessNumber);

        const asked = ["8101", "8104", "8105", "8106", "8102", "8103", "9999", "8101"];
        const response = await request(server).get(valuesPath([myBusiness, myUnlinked], asked)).set("cookie", mine);
        expect(response.status).toBe(200);
        expect(response.headers["cache-control"]).toBe("private, no-store");
        expect(response.body.modelIds).toEqual(["k2", "v6", "b0", "national"]);
        expect(response.body.basis).toEqual({
          roundSummaryBuildId: ACTIVE_BUILD_ID.toString(10),
          replayBuild: { buildId: SCORE_BUILD.toString(10), computedAt: "2026-12-19T00:50:00Z" },
          replayScope: "entered-rounds",
          selectionRuleVersion: "sel-2026-12-16",
          nationalRuleVersion: "2026-10-10",
        });
        const [business, unlinked] = response.body.businesses as { businessId: string; linked: boolean; selections: unknown[]; replayedAuctions: number; rows: Row[] }[];
        expect(business?.businessId).toBe(myBusiness);
        expect(business?.rows.map((row) => row.auctionId)).toEqual(["8101", "8104", "8105", "8106", "8102", "8103", "9999"]);
        expect(business?.rows.map((row) => row.openedMonth)).toEqual(["2026-09", "2026-09", "2026-09", null, "2026-09", null, null]);
        // 손으로 센 값: 8101은 K2 90 × 0.9937 = 89.4330%, B0 90 × 0.9925 = 89.3250%, V6 줄은 없다. 전국 규칙은 2곳 → 1순위 1.0040 → 90.3600%.
        // 8104는 B0 0.9940 → 89.4600%만 있고 명단이 다 오지 않아 전국 규칙은 계산 전이다. 8102는 내 업체가 넣지 않아 재생 줄이 없고, 마감
        // 1시간 전까지 1곳이라 전국 규칙이 값을 내지 않는다. 8105는 88%, 8106은 격리, 8103은 개찰 시각 없음, 9999는 없는 회차다.
        expect(business?.rows.map((row) => row.models)).toEqual([
          [
            { modelId: "k2", state: "value", rate: rate("89.4330"), inSample: false },
            { modelId: "v6", ...none("not-computed") },
            { modelId: "b0", state: "value", rate: rate("89.3250"), inSample: false },
            { modelId: "national", state: "value", rate: rate("90.3600"), inSample: false },
          ],
          [
            { modelId: "k2", ...none("not-computed") },
            { modelId: "v6", ...none("not-computed") },
            { modelId: "b0", state: "value", rate: rate("89.4600"), inSample: false },
            { modelId: "national", ...none("not-computed") },
          ],
          ["k2", "v6", "b0", "national"].map((modelId) => ({ modelId, ...none("not-offered") })),
          ["k2", "v6", "b0", "national"].map((modelId) => ({ modelId, ...none("not-computed") })),
          [{ modelId: "k2", ...none("not-computed") }, { modelId: "v6", ...none("not-computed") }, { modelId: "b0", ...none("not-computed") },
            { modelId: "national", ...none("not-offered") }],
          ["k2", "v6", "b0", "national"].map((modelId) => ({ modelId, ...none("not-computed") })),
          ["k2", "v6", "b0", "national"].map((modelId) => ({ modelId, ...none("not-computed") })),
        ]);
        expect(business?.replayedAuctions).toBe(2);
        // 9월 창에는 8월 성적 한 달뿐이라 기록이 적어 전국 1등이다. 마지막 선정은 응답 산출 달이다.
        const asOf = Temporal.Instant.from(response.body.asOf as string).toZonedDateTimeISO("Asia/Seoul");
        expect(business?.selections).toEqual([
          { month: "2026-09", modelId: "k2", reason: "few-records" },
          { month: `${asOf.year}-${String(asOf.month).padStart(2, "0")}`, modelId: "k2", reason: "few-records" },
        ]);

        // eatbid 추천 값은 같은 사업장·같은 공고의 `getMyAuctionReplayValues`와 같다(ADR 0128 결정 3).
        const single = await request(server).get(replayPath(myBusiness, asked)).set("cookie", mine);
        expect(single.status).toBe(200);
        expect(business?.rows.map((row) => row.replay)).toEqual(single.body.values.map((entry: { replay: unknown }) => entry.replay));
        expect(response.body.basis.replayBuild).toEqual(single.body.basis.replayBuild);

        // 원본 업체로 이어지지 않은 사업장은 재생 값·선정이 없다. 업체를 보지 않는 전국 규칙 값은 그래도 낸다.
        expect(unlinked?.linked).toBe(false);
        expect(unlinked?.selections).toEqual([]);
        expect(unlinked?.rows[0]?.models.at(-1)).toEqual({ modelId: "national", state: "value", rate: rate("90.3600"), inSample: false });
        expect(unlinked?.rows.map((row) => row.replay)).toEqual([
          none("not-computed"), none("not-computed"), none("not-offered"), none("not-computed"), none("not-computed"), none("not-computed"), none("not-computed"),
        ]);

        // 방식을 고르면 그 방식만 낸다. 모르는 방식 id는 빠진다. 투찰 시각이 빠진 명단(8108)과 명단 미관측(8200)은 참여 수를 모른다.
        const picked = await request(server).get(valuesPath([myBusiness], ["8101", "8108", "8200"], ["national", "x9"])).set("cookie", mine);
        expect(picked.status).toBe(200);
        expect(picked.body.modelIds).toEqual(["national"]);
        expect(picked.body.businesses[0].rows.map((row: Row) => row.models)).toEqual([
          [{ modelId: "national", state: "value", rate: rate("90.3600"), inSample: false }],
          [{ modelId: "national", ...none("not-computed") }],
          [{ modelId: "national", ...none("not-computed") }],
        ]);

        // 남의 사업장 id가 하나라도 끼면 있든 없든 403이고 값을 싣지 않는다 — 그 업체가 우리 고객인지가 새지 않는다(PDR-0032 결정 7).
        const refusals = [
          [mine, [myBusiness, strangerBusiness]],
          [stranger, [myBusiness]],
          [mine, ["9223372036854775807"]],
        ] as const;
        for (const [cookie, businessIds] of refusals) {
          const refused = await request(server).get(valuesPath(businessIds, ["8101"])).set("cookie", cookie);
          expect(refused.status).toBe(403);
          expect(refused.headers["cache-control"]).toBe("private, no-store");
          expect(refused.body).not.toHaveProperty("businesses");
        }

        // 방식 id 형식이 틀리면 400이다. 계약 path builder는 틀린 query를 만들지 않으므로 손으로 붙인다.
        const invalid = await request(server).get(`${valuesPath([myBusiness], ["8101"])}&modelId=K2`).set("cookie", mine);
        expect(invalid.status).toBe(400);
        const anonymous = await request(server).get(valuesPath([myBusiness], ["8101"]));
        expect(anonymous.status).toBe(401);
        expect(anonymous.headers["cache-control"]).toBe("private, no-store");
      } finally {
        await runtime.shutdown();
      }
    });
    await modelDatabase.expectOwnedContainersCleanedUp();
  }, 300_000);
});
