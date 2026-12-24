import { describe, expect, test } from "bun:test";
import { Temporal } from "@eatbid/domain";
import { drizzle } from "drizzle-orm/postgres-js";

import { connectTestSql, disposableDatabase, type TestSql } from "../../fixtures/disposable-database.fixture";
import { createUnitOfWork } from "../platform/database/unit-of-work";
import { DrizzleValueCheckStore } from "../modules/procurement/infrastructure/drizzle/drizzle-value-check-store";
import {
  DrizzleValueCheckScoreReader,
  type ValueCheckScoreDatabase,
} from "../modules/procurement/infrastructure/drizzle/drizzle-value-check-score-reader";
import {
  DrizzleReplayValueReader,
  type ReplayValueDatabase,
} from "../modules/procurement/infrastructure/drizzle/drizzle-replay-value-reader";

const { withDatabase, expectOwnedContainersCleanedUp } = disposableDatabase({
  task: "444-value-check-score",
  migrationApplyCount: 1,
  seed: async () => undefined,
});

const builderVersion = "f".repeat(40);
const releaseId = "3b0e2a51-7c11-4d0e-8f2a-5e6a0c9d4b17";
// 합성 번호다. 실제 업체·사업자번호를 fixture에 넣지 않는다.
const supplierPartyId = 9007199254740991n;
const targetId = 9007199254740990n;

/** 같은 원본의 build 둘은 계산 버전으로 갈린다(`mart_build_idempotency_key`). */
async function openBuild(writer: TestSql, calcVersion: string): Promise<string> {
  const [row] = await writer`
    insert into mart.build (mart_name, source_release_id, calc_version, builder_version, status, as_of, started_at)
    values ('value_model_score', ${releaseId}::uuid, ${calcVersion}, ${builderVersion}, 'building', now(), now())
    returning build_id::text as build_id`;
  return String(row?.build_id);
}

/** 줄을 다 쓴 뒤에만 검증·활성으로 넘긴다. building이 아닌 build에는 mart 줄을 쓰지 못한다. */
async function closeBuild(writer: TestSql, id: string, rowCount: number, activate: boolean): Promise<void> {
  await writer`update mart.build set status = 'verified', computed_at = now(), row_count = ${rowCount} where build_id = ${id}::bigint`;
  if (activate) await writer`update mart.build set status = 'active', activated_at = now() where build_id = ${id}::bigint`;
}

async function score(writer: TestSql, buildId: string, month: string, modelId: "b0" | "k2" | "v6", computed: boolean): Promise<void> {
  await writer`
    insert into mart.value_model_score
      (build_id, supplier_party_id, award_month_kst, model_id, model_version, source, outcome,
       auction_count, expected_wins, replay_wins, expected_amount, replay_amount,
       actual_expected_wins, actual_replay_wins, actual_expected_amount, actual_replay_amount,
       wins_difference_low, wins_difference_high, amount_difference_low, amount_difference_high,
       computed_in_build_id, source_release_id, calc_version, computed_at)
    values (${buildId}::bigint, ${supplierPartyId}::bigint, ${month}::date, ${modelId},
       ${computed ? `${modelId}-v1` : null}, 'replay', ${computed ? "computed" : "no-model"},
       30, ${computed ? "3.250000" : null}, ${computed ? 3 : null}, ${computed ? "31000000.00" : null}, ${computed ? "30000000.00" : null},
       '2.000000', 2, '20000000.00', '19000000.00',
       ${computed ? "-0.500000" : null}, ${computed ? "2.750000" : null}, ${computed ? "-1500000.00" : null}, ${computed ? "23500000.00" : null},
       ${buildId}::bigint, ${releaseId}::uuid, 'value-check-replay-1', '2026-12-10T00:55:00Z')`;
}

describe("확인 대상 성적 reader(PostgreSQL)", () => {
  test("확인 대상의 업체로 활성 성적 build 줄만 달·모델 순으로 읽고, 값을 못 낸 줄은 모델 숫자 없이 옮긴다", async () => {
    await withDatabase(async ({ owner, api, dataplaneUrl }) => {
      const dataplane = connectTestSql(dataplaneUrl, { max: 2, connect_timeout: 2 });
      try {
        await owner`
          insert into ingest.source_release (source_release_id, source, release_name, status, as_of)
          values (${releaseId}::uuid, 'eat', 'value check probe', 'planned', now())`;
        // 성적은 업체 키다(ADR 0123). 확인 대상 번호는 그 업체를 찾는 길이다.
        const [principal] = await owner`insert into app.principal default values returning principal_id::text as id`;
        await owner`
          insert into app.value_check_target
            (value_check_target_id, business_number, supplier_party_id, reason, added_at, added_by_principal_id)
          overriding system value
          values (${targetId}::bigint, '1234567890', ${supplierPartyId}::bigint, '시험', now(), ${String(principal?.id)}::bigint)`;
        const old = await openBuild(dataplane, "value-check-replay-0");
        await score(dataplane, old, "2026-09-01", "b0", true);
        await closeBuild(dataplane, old, 1, false);
        const live = await openBuild(dataplane, "value-check-replay-1");
        await score(dataplane, live, "2026-11-01", "k2", false);
        await score(dataplane, live, "2026-10-01", "b0", true);
        await score(dataplane, live, "2026-10-01", "v6", true);
        // 끝 달에서 열네 달 앞 줄이다. 확인 대상 읽기에는 있지만 선정 읽기(끝 12달)에는 없다(#1041).
        await score(dataplane, live, "2025-10-01", "b0", true);
        await dataplane`
          insert into mart.value_model_score_target
            (build_id, supplier_party_id, computed_in_build_id, from_month_kst, to_month_kst,
             read_seconds, compute_seconds, source_release_id, calc_version, computed_at)
          values (${live}::bigint, ${supplierPartyId}::bigint, ${live}::bigint, '2025-10-01', '2026-11-01',
                  1, 1, ${releaseId}::uuid, 'value-check-replay-1', now())`;
        // 공고 줄은 달 성적과 같은 build에 든다(ADR 0128). 묻지 않은 공고(7102)는 읽히지 않아야 한다.
        for (const [buildId, auction, model, multiple, awarded] of [
          [live, 7101n, "b0", 9925, true],
          [live, 7101n, "v6", 9940, false],
          [live, 7102n, "b0", 9925, false],
        ] as const) {
          await dataplane`
            insert into mart.value_model_score_round
              (build_id, supplier_party_id, auction_attempt_id, auction_revision_id, award_month_kst, model_id,
               multiple_ten_thousandths, replay_awarded, in_sample, computed_in_build_id, source_release_id, calc_version, computed_at)
            values (${buildId}::bigint, ${supplierPartyId}::bigint, ${auction}::bigint, ${auction}::bigint, '2026-10-01', ${model},
                    ${multiple}, ${awarded}, false, ${buildId}::bigint, ${releaseId}::uuid, 'value-check-replay-1', now())`;
        }
        await closeBuild(dataplane, live, 4, true);

        const reader = new DrizzleValueCheckScoreReader(drizzle({ client: api }) as unknown as ValueCheckScoreDatabase);
        // 장부의 다시 계산한 값은 API 자격으로 그 build의 물은 공고 줄만 읽고, 선정 입력(끝 12달 성적)을 함께 낸다(PDR-0034).
        const replays = new DrizzleReplayValueReader(drizzle({ client: api }) as unknown as ReplayValueDatabase, reader);
        const replayed = await replays.read({ supplierPartyIds: [supplierPartyId, supplierPartyId - 2n], auctionAttemptIds: [7101n] });
        expect(replayed.build?.buildId).toBe(BigInt(live));
        const firmReplay = replayed.byParty.get(supplierPartyId);
        expect([...(firmReplay?.rounds.keys() ?? [])]).toEqual([7101n]);
        expect(firmReplay?.rounds.get(7101n)?.get("b0")).toEqual({ modelId: "b0", multipleTenThousandths: 9925, won: true, inSample: false });
        expect(firmReplay?.months.map((row) => `${row.month}:${row.modelId}`)).toEqual(["2026-10:b0", "2026-10:v6", "2026-11:k2"]);
        expect(replayed.byParty.has(supplierPartyId - 2n)).toBe(false);
        const record = await reader.readActive(targetId);
        expect(record?.buildId).toBe(BigInt(live));
        expect(record?.calculationVersion).toBe("value-check-replay-1");
        expect(record?.computedAt.toString()).toBe("2026-12-10T00:55:00Z");
        expect(record?.rows.map((row) => [row.month, row.modelId, row.model === null])).toEqual([
          ["2025-10", "b0", false],
          ["2026-10", "b0", false],
          ["2026-10", "v6", false],
          ["2026-11", "k2", true],
        ]);
        const [, october] = record?.rows ?? [];
        expect(october?.model).toMatchObject({
          modelVersion: "b0-v1",
          expectedWins: "3.250000",
          replayWins: 3,
          amountDifference: { low: -1_500_000, high: 23_500_000 },
        });
        expect(String(october?.actual.replayAmount.amount)).toBe("19000000.00");
        expect(await reader.readActive(targetId + 1n)).toBeNull();
        // 값 받는 업체의 이번 달 선정은 업체 번호로 같은 줄을 읽는다(ADR 0124).
        const byFirm = await reader.readActiveForFirm(supplierPartyId);
        expect(byFirm?.buildId).toBe(BigInt(live));
        expect(byFirm?.rows.map((row) => row.month)).toEqual(["2026-10", "2026-10", "2026-11"]);
        expect(await reader.readActiveForFirm(supplierPartyId - 2n)).toBeNull();
        // 업체 묶음 읽기는 한 문장이고, 성적 없는 업체도 열쇠로 남는다(ADR 0125). 선정 읽기는 끝 12달만이다.
        const firms = await reader.readActiveForFirms([supplierPartyId, supplierPartyId - 2n]);
        expect(firms.get(supplierPartyId)).toMatchObject({ buildId: BigInt(live), rows: [{}, {}, {}] });
        expect(firms.get(supplierPartyId - 2n)).toBeNull();
        // 확인 대상 상태: 활성 성적이 2025-10~2026-11(14달)을 담으므로 1년은 끝이고, 3년으로 고르면 아직 끝이 아니다(#1041).
        const store = new DrizzleValueCheckStore();
        const unit = createUnitOfWork({ transaction: (work) => drizzle({ client: owner }).transaction((transaction) => work(transaction)) });
        const before = await unit.run((transaction) => store.listActive(transaction, 10));
        expect(before.map((entry) => entry.inActiveScore)).toEqual([true]);
        await owner`update app.value_check_target set period_months = 36 where value_check_target_id = ${targetId}::bigint`;
        const after = await unit.run((transaction) => store.listActive(transaction, 10));
        expect(after.map((entry) => entry.inActiveScore)).toEqual([false]);
        // 다시 계산하기(빼고 기간 없이 다시 넣기)는 골라 둔 3년을 잇는다. 1년으로 줄지 않는다.
        const at = Temporal.Instant.from("2026-12-17T00:00:00Z");
        const again = await unit.run(async (transaction) => {
          await store.remove(transaction, { valueCheckTargetId: targetId, actorPrincipalId: BigInt(String(principal?.id)), at });
          return await store.add(transaction, {
            businessNumber: "1234567890",
            supplierPartyId,
            reason: "다시 계산",
            periodMonths: null,
            actorPrincipalId: BigInt(String(principal?.id)),
            at,
          });
        });
        const [kept] = await owner`select period_months from app.value_check_target where value_check_target_id = ${again}::bigint`;
        expect(Number(kept?.period_months)).toBe(36);
      } finally {
        await dataplane.end({ timeout: 1 }).catch(() => undefined);
      }
    });
  });

  test("시험이 띄운 컨테이너를 남기지 않는다", async () => {
    await expectOwnedContainersCleanedUp();
  });
});
