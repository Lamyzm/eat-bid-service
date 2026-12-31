// docker PostgreSQL이 필요한 통합 테스트다. `own-bid.fixture.ts`의 회차 위에 개찰 시각·하한율·격리와 재생 성적 build 하나를 얹고, 실제 서버로
// 상세 eatbid 줄 operation(#1175)을 부른다. 여기서만 확인되는 것은 SQL과 HTTP다 — 활성 회차 요약을 PK로 읽어 장부와 같은 하한율·기초금액을
// 쓰는지, 같은 공고·같은 사업장에서 사업장별 장부 `include=replay`와 같은 값을 내는지, 남의 사업장을 403으로 막는지, 개인 응답 헤더가 붙는지.
import { describe, expect, test } from "bun:test";
import request from "supertest";
import { auctionLedgerV1Operations, meV1Operations, myAuctionReplayValuesV1Operations } from "@eatbid/contracts";

import { createApp } from "../bootstrap/create-app";
import { parseEnvironment } from "../platform/config/environment";
import { createBareAccount, createTestAuth, signInThroughAdapter, testAuthSecret } from "../../fixtures/auth-session.fixture";
import { disposableDatabase } from "../../fixtures/disposable-database.fixture";
import {
  ACTIVE_BUILD_ID,
  MY_SUPPLIER_PARTY_ID,
  myBusinessNumber,
  seedOwnBid,
  unobservedBusinessNumber,
} from "../../fixtures/own-bid.fixture";

const origin = "http://localhost:3000";
const SCORE_BUILD = 731n;
const RELEASE = "00000000-0000-0000-0000-000000000401";

/**
 * 회차 요약을 재생 값의 갈래마다 하나씩 맞춘다(합성 값). 명단(`bid_submission`)의 개찰 시각과 같아야 장부가 내 투찰을 붙인다.
 * - 8101·8104: 내 업체(7701)가 넣은 하한 90% 개찰 회차. 8104는 선정 모델(K2) 줄이 없어 B0로 내려간다.
 * - 8105: 내 업체가 넣었지만 하한 88%다. 8106: 내 업체가 넣었지만 격리된 회차다(장부에도 없다).
 * - 8102: 다른 업체만 넣은 지난 회차다(분석판에서 고른 회차). 8103: 요약에 개찰 시각이 없다.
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
`;

/**
 * 재생 작업이 K2 공고 줄에 함께 싣는 값 스무 개다(ADR 0148 결정 9). 첫 값만 고른 배수이고 나머지는 멀리 떨어진 값이다. 나누기 스위치가 꺼진
 * 서버가 목록의 다른 값을 쓰면 아래 기대 값이 달라진다.
 */
const ticketMultiples = `array[9937, ${Array.from({ length: 19 }, (_, index) => 10_200 - index).join(", ")}]::smallint[]`;

/**
 * 재생 성적 build 하나다. 달 성적은 2026-08 한 달뿐이라 9월 선정은 기록 부족으로 전국 1등 K2다(ADR 0124). 공고 줄은 dataplane이 업체가 넣은
 * 하한 90% 회차에만 쓰므로 8101(K2·B0), 8104(B0만), 8106(B0, 격리 회차)에만 둔다.
 */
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
  update mart.value_model_score_round set ticket_multiples = ${ticketMultiples} where build_id = ${SCORE_BUILD} and model_id = 'k2';
  update mart.build set status = 'verified', computed_at = '2026-12-19T00:55:00Z', row_count = 3 where build_id = ${SCORE_BUILD};
  update mart.build set status = 'active', activated_at = '2026-12-19T00:56:00Z' where build_id = ${SCORE_BUILD};
`;

const replayDatabase = disposableDatabase({
  task: "1175-auction-replay-values",
  migrationApplyCount: 1,
  seed: async (owner) => {
    await seedOwnBid(owner, { beforeActivation: async (client) => { await client.unsafe(roundSeed); } });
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

const businessesPath = meV1Operations.listMyBusinesses.buildPath({ path: undefined });
const valuesPath = (businessId: string, auctionId: readonly string[]) =>
  myAuctionReplayValuesV1Operations.getMyAuctionReplayValues.buildPath({ path: undefined, query: { businessId, auctionId: [...auctionId] } });

const value = (rate: string, amount: string) => ({ rate: { value: rate, unit: "percentage-points" }, amount: { amount, currency: "KRW" } });

describe("상세 eatbid 줄 재생 값 HTTP(PostgreSQL)", () => {
  test("기준 사업장의 공고마다 장부와 같은 재생 값을 내고, 남의 사업장은 403이며, 응답은 개인 응답 헤더를 단다", async () => {
    await replayDatabase.withDatabase(async ({ api, apiUrl }) => {
      const { auth } = createTestAuth(api);
      const signIn = async (email: string): Promise<string> => {
        const session = await signInThroughAdapter(auth, { email });
        await createBareAccount(api, session.userId);
        return session.headers.get("cookie")!;
      };
      const mine = await signIn("replay-mine@example.com");
      const stranger = await signIn("replay-stranger@example.com");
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
        const myBusiness = await register(mine, myBusinessNumber);
        const myUnlinked = await register(mine, unobservedBusinessNumber);
        // 다른 계정도 같은 번호를 등록할 수 있다. 그래도 내 사업장 id로는 읽지 못한다.
        const strangerBusiness = await register(stranger, myBusinessNumber);

        const asked = ["8101", "8104", "8105", "8106", "8102", "8103", "9999", "8101"];
        const response = await request(server).get(valuesPath(myBusiness, asked)).set("cookie", mine);
        expect(response.status).toBe(200);
        expect(response.headers["cache-control"]).toBe("private, no-store");
        expect(response.body.businessId).toBe(myBusiness);
        expect(response.body.basis).toEqual({
          roundSummaryBuildId: ACTIVE_BUILD_ID.toString(10),
          // 산출 시각은 성적 줄이 계산된 시각이다(장부와 같은 reader).
          replayBuild: { buildId: SCORE_BUILD.toString(10), computedAt: "2026-12-19T00:50:00Z" },
        });
        // 손으로 센 값(기초금액 500,000원, 하한 90.000%): 8101은 9월 선정 K2 0.9937 → 89.4330%·447,165원, 8104는 K2 줄이 없어 B0 0.9940
        // → 89.4600%·447,300원. 8105는 88% 공고, 8106은 격리, 8102는 내 업체가 넣지 않은 회차, 8103은 개찰 시각 없음, 9999는 없는 회차다.
        expect(response.body.values).toEqual([
          { auctionId: "8101", replay: { state: "value", value: value("89.4330", "447165.00"), modelId: "k2", won: false, inSample: false } },
          { auctionId: "8104", replay: { state: "value", value: value("89.4600", "447300.00"), modelId: "b0", won: true, inSample: false } },
          { auctionId: "8105", replay: { state: "none", reason: "not-offered" } },
          { auctionId: "8106", replay: { state: "none", reason: "not-computed" } },
          { auctionId: "8102", replay: { state: "none", reason: "not-computed" } },
          { auctionId: "8103", replay: { state: "none", reason: "not-computed" } },
          { auctionId: "9999", replay: { state: "none", reason: "not-computed" } },
        ]);

        // 같은 공고·같은 사업장의 사업장별 장부 `include=replay`와 같은 값이다(ADR 0128 결정 3).
        const ledger = await request(server)
          .get(auctionLedgerV1Operations.getBusinessAuctionLedger.buildPath({
            path: { businessId: myBusiness },
            query: { fromMonth: "2026-09", throughMonth: "2026-09", include: ["replay"] },
          }))
          .set("cookie", mine);
        expect(ledger.status).toBe(200);
        const ledgerReplay = new Map<string, unknown>(ledger.body.rows.map((row: { auctionId: string; replay: unknown }) => [row.auctionId, row.replay]));
        expect([...ledgerReplay.keys()].sort()).toEqual(["8101", "8104", "8105"]);
        for (const entry of response.body.values as { auctionId: string; replay: unknown }[]) {
          if (ledgerReplay.has(entry.auctionId)) expect(entry.replay).toEqual(ledgerReplay.get(entry.auctionId));
        }
        expect(ledger.body.basis.replayBuild).toEqual(response.body.basis.replayBuild);

        // 원본 업체로 이어지지 않은 내 사업장은 재생 성적을 읽지 않는다. 88% 공고만 드리지 않는 값이다.
        const unlinked = await request(server).get(valuesPath(myUnlinked, ["8101", "8105"])).set("cookie", mine);
        expect(unlinked.status).toBe(200);
        expect(unlinked.body.basis.replayBuild).toBeNull();
        expect(unlinked.body.values.map((entry: { replay: unknown }) => entry.replay)).toEqual([
          { state: "none", reason: "not-computed" },
          { state: "none", reason: "not-offered" },
        ]);

        // 남의 사업장 id는 있든 없든 403이고 값을 싣지 않는다 — 그 업체가 성적 대상(우리 고객)인지가 새지 않는다(PDR-0032 결정 7).
        for (const [cookie, businessId] of [[mine, strangerBusiness], [stranger, myBusiness], [mine, "9223372036854775807"]] as const) {
          const refused = await request(server).get(valuesPath(businessId, ["8101"])).set("cookie", cookie);
          expect(refused.status).toBe(403);
          expect(refused.headers["cache-control"]).toBe("private, no-store");
          expect(refused.body).not.toHaveProperty("values");
        }

        const invalid = await request(server).get(`${valuesPath(myBusiness, ["8101"]).split("&")[0]}`).set("cookie", mine);
        expect(invalid.status).toBe(400);
        const anonymous = await request(server).get(valuesPath(myBusiness, ["8101"]));
        expect(anonymous.status).toBe(401);
        expect(anonymous.headers["cache-control"]).toBe("private, no-store");
      } finally {
        await runtime.shutdown();
      }
    });
    await replayDatabase.expectOwnedContainersCleanedUp();
  }, 300_000);
});
