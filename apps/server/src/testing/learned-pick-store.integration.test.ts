import { describe, expect, test } from "bun:test";
import { connectTestSql, disposableDatabase, expectDenied, type TestSql } from "../../fixtures/disposable-database.fixture";

const { withDatabase: withLearnedPickDatabase, expectOwnedContainersCleanedUp } = disposableDatabase({
  task: "eat254-learned-pick",
  migrationApplyCount: 1,
  seed: async () => undefined,
});

const builderVersion = "e".repeat(40);
const modelSha256 = "590c3a4bdb35a0486c3125159a22d27e4a4d629795637f0e5b05b0418ed899ba";
// 합성 업체 번호다. 실제 업체 번호·사업자번호는 fixture에 넣지 않는다(ADR 0067 결정 7과 같은 이유).
const supplierPartyId = 9007199254740995n;
const auctionAttemptId = 9007199254740993n;
const auctionRevisionId = 9007199254740994n;

type Sql = TestSql;
/** postgres.js는 int8을 문자열로 돌려줄 수 있다. 되돌려 끼우는 데만 쓰므로 숫자로 바꾸지 않는다. */
type Id = string | bigint;

/** 거부를 붙잡아 메시지를 돌려준다. 거부가 없으면 빈 문자열이라 기대 문자열을 담지 못해 test가 실패한다. */
async function rejection(work: () => Promise<unknown>): Promise<string> {
  try {
    await work();
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  return "";
}

async function openBuild(writer: Sql, releaseId: string, martName: string, calcVersion: string): Promise<Id> {
  const rows = await writer`
    insert into mart.build
      (mart_name, source_release_id, calc_version, builder_version, status, as_of, started_at)
    values (${martName}, ${releaseId}::uuid, ${calcVersion}, ${builderVersion}, 'building', now(), now())
    returning build_id
  `;
  return rows[0]?.build_id as Id;
}

async function activate(writer: Sql, buildId: Id, rowCount: number): Promise<void> {
  await writer`
    update mart.build set status = 'verified', computed_at = now(), row_count = ${rowCount}
     where build_id = ${buildId}
  `;
  await writer`update mart.build set status = 'active', activated_at = now() where build_id = ${buildId}`;
}

describe("학습 맞춤 저장소", () => {
  test("모형과 값은 build 하나만 활성이고 활성 build의 행은 더 쓰지 못한다", async () => {
    await withLearnedPickDatabase(async ({ owner, dataplaneUrl }) => {
      const dataplane = connectTestSql(dataplaneUrl, {
        max: 2,
        connect_timeout: 2,
        connection: { statement_timeout: 5_000, lock_timeout: 2_000 },
      });
      try {
        const releaseId = "7f1c0a2e-5d43-4b8e-9a01-2c6b7a8e9f02";
        await owner`
          insert into ingest.source_release
            (source_release_id, source, release_name, status, as_of)
          values (${releaseId}::uuid, 'eat', 'learned pick probe', 'planned', now())
        `;

        // 2026-12는 연구 PC 동결본을 올려 쓰는 달이라 학습 주체가 'research-freeze'다(ADR 0076 2026-12 한시 보완).
        const modelBuild = await openBuild(dataplane, releaseId, "learned_pick_model", "learned-pick-1");
        await dataplane`
          insert into mart.learned_pick_model
            (build_id, award_month_kst, weights, weights_format, model_sha256, trained_by,
             research_freeze_sha256, research_code_hash,
             train_from_month_kst, train_to_month_kst, validation_month_kst, validation_b0_ratio,
             lambda_value, chosen_step, train_unit_count, past_round_count,
             memory_window_months, memory_minimum_rounds, torch_version, torch_seed, numpy_seed)
          values (${modelBuild}, '2026-12-01', ${Buffer.from("npz-bytes")}, 'npz-v1', ${modelSha256},
             'research-freeze', ${modelSha256}, 'c31b5654dfefd367',
             '2025-06-01', '2026-10-01', '2026-11-01', 1.047613,
             1.0000, 600, 52194, 282436, 3, 70, '2.11.0+cpu', 7, 20261204)
        `;
        // 운영 학습이라고 적으면서 torch 판을 비우면 학습 대조를 할 수 없다.
        expect(await rejection(() => dataplane`
          update mart.learned_pick_model set trained_by = 'operational' where build_id = ${modelBuild}
        `)).toContain("learned_pick_model_research_origin_complete");
        // 달 열에 1일이 아닌 날이 들어오면 "개찰 달"이라는 단위가 깨진다.
        expect(await rejection(() => dataplane`
          update mart.learned_pick_model set award_month_kst = '2026-12-15' where build_id = ${modelBuild}
        `)).toContain("learned_pick_model_months_are_first_day");
        await activate(dataplane, modelBuild, 1);

        const valueBuild = await openBuild(dataplane, releaseId, "learned_pick_value", "learned-pick-1");
        await dataplane`
          insert into mart.learned_pick_value
            (build_id, supplier_party_id, auction_attempt_id, auction_revision_id,
             multiple_ten_thousandths, expected_position_wins, memory_round_count, model_build_id)
          values (${valueBuild}, ${supplierPartyId}, ${auctionAttemptId}, ${auctionRevisionId},
             9818, 0.531250, 118, ${modelBuild})
        `;
        // 격자 밖 배수와 기억 하한 미만은 값이 될 수 없다.
        expect(await rejection(() => dataplane`
          insert into mart.learned_pick_value
            (build_id, supplier_party_id, auction_attempt_id, auction_revision_id,
             multiple_ten_thousandths, expected_position_wins, memory_round_count, model_build_id)
          values (${valueBuild}, ${supplierPartyId}, ${auctionAttemptId + 1n}, ${auctionRevisionId},
             10041, 0.5, 118, ${modelBuild})
        `)).toContain("learned_pick_value_multiple_in_grid");
        expect(await rejection(() => dataplane`
          insert into mart.learned_pick_value
            (build_id, supplier_party_id, auction_attempt_id, auction_revision_id,
             multiple_ten_thousandths, expected_position_wins, memory_round_count, model_build_id)
          values (${valueBuild}, ${supplierPartyId}, ${auctionAttemptId + 2n}, ${auctionRevisionId},
             9818, 0.5, 69, ${modelBuild})
        `)).toContain("learned_pick_value_memory_at_least_minimum");
        await activate(dataplane, valueBuild, 1);

        // 활성 build에는 행을 더 쓰지 못한다(ADR 0034 trigger). 발행된 값을 뒤에서 고치는 길이 없어야 한다.
        expect(await rejection(() => dataplane`
          insert into mart.learned_pick_value
            (build_id, supplier_party_id, auction_attempt_id, auction_revision_id,
             multiple_ten_thousandths, expected_position_wins, memory_round_count, model_build_id)
          values (${valueBuild}, ${supplierPartyId}, ${auctionAttemptId + 3n}, ${auctionRevisionId},
             9820, 0.4, 118, ${modelBuild})
        `)).toContain("mart rows can only be written while the build is building");
        expect(await rejection(() => dataplane`
          update mart.learned_pick_model set chosen_step = 900 where build_id = ${modelBuild}
        `)).toContain("mart rows can only be written while the build is building");

        // 활성 build는 mart 이름마다 하나다. 학습 맞춤 둘이 각자 자기 이름으로 센다.
        const secondValueBuild = await openBuild(dataplane, releaseId, "learned_pick_value", "learned-pick-2");
        await dataplane`
          update mart.build set status = 'verified', computed_at = now(), row_count = 0
           where build_id = ${secondValueBuild}
        `;
        expect(await rejection(() => dataplane`
          update mart.build set status = 'active', activated_at = now() where build_id = ${secondValueBuild}
        `)).toContain("mart_build_active_key");
        expect(await owner`
          select mart_name, status from mart.build where status = 'active' order by mart_name
        `).toEqual<object[]>([
          { mart_name: "learned_pick_model", status: "active" },
          { mart_name: "learned_pick_value", status: "active" },
        ]);
      } finally {
        await dataplane.end({ timeout: 1 }).catch(() => undefined);
      }
    });
    await expectOwnedContainersCleanedUp();
  }, 180_000);

  test("스위치는 워크스페이스마다 하나만 켜지고 끈 줄을 지우지 않으며 역할마다 읽는 자리가 다르다", async () => {
    await withLearnedPickDatabase(async ({ owner, api, dataplaneUrl, grafanaUrl }) => {
      const dataplane = connectTestSql(dataplaneUrl, {
        max: 2,
        connect_timeout: 2,
        connection: { statement_timeout: 5_000, lock_timeout: 2_000 },
      });
      const grafana = connectTestSql(grafanaUrl, {
        max: 2,
        connect_timeout: 2,
        connection: { statement_timeout: 5_000, lock_timeout: 2_000 },
      });
      try {
        const [workspaceRow] = await api`insert into app.workspace (name) values ('청솔푸드') returning workspace_id`;
        const workspaceId = workspaceRow?.workspace_id as Id;
        const [otherWorkspaceRow] = await api`insert into app.workspace (name) values ('오뚜기축산') returning workspace_id`;
        const otherWorkspaceId = otherWorkspaceRow?.workspace_id as Id;
        const [operatorRow] = await api`insert into app.principal default values returning principal_id`;
        const operatorId = operatorRow?.principal_id as Id;

        await api`
          insert into app.learned_pick_enablement
            (workspace_id, supplier_party_id, enabled_at, enabled_by_principal_id)
          values (${workspaceId}, ${supplierPartyId}, now(), ${operatorId})
        `;
        // 한 워크스페이스에 둘을 켜면 한 공고에서 우리 값끼리 자리를 메운다(ADR 0076 결정 7).
        expect(await rejection(() => api`
          insert into app.learned_pick_enablement
            (workspace_id, supplier_party_id, enabled_at, enabled_by_principal_id)
          values (${workspaceId}, ${supplierPartyId + 2n}, now(), ${operatorId})
        `)).toContain("learned_pick_enablement_active_key");
        // 다른 워크스페이스는 자기 줄을 켠다 — 넓히는 일은 이 표의 한 줄이다.
        await api`
          insert into app.learned_pick_enablement
            (workspace_id, supplier_party_id, enabled_at, enabled_by_principal_id)
          values (${otherWorkspaceId}, ${supplierPartyId + 4n}, now(), ${operatorId})
        `;
        // 끈 시각만 적고 누가 껐는지를 비우면 기록이 반쪽이 된다.
        expect(await rejection(() => api`
          update app.learned_pick_enablement set disabled_at = now() where workspace_id = ${workspaceId}
        `)).toContain("learned_pick_enablement_disabled_complete");

        // 끄기는 UPDATE다. 줄을 지우지 않으므로 이력이 남고, 같은 워크스페이스를 다시 켤 수 있다.
        await api`
          update app.learned_pick_enablement
             set disabled_at = now(), disabled_by_principal_id = ${operatorId}
           where workspace_id = ${workspaceId}
        `;
        await api`
          insert into app.learned_pick_enablement
            (workspace_id, supplier_party_id, enabled_at, enabled_by_principal_id)
          values (${workspaceId}, ${supplierPartyId + 2n}, now(), ${operatorId})
        `;
        expect(await api`
          select count(*)::int as rows, count(disabled_at)::int as disabled
            from app.learned_pick_enablement where workspace_id = ${workspaceId}
        `).toEqual<object[]>([{ rows: 2, disabled: 1 }]);

        // dataplane이 app에서 읽는 자리는 이 한 표뿐이고 쓰지는 못한다(ADR 0076 결정 3).
        expect(await dataplane`
          select count(*)::int as count from app.learned_pick_enablement where disabled_at is null
        `).toEqual<object[]>([{ count: 2 }]);
        await expectDenied("dataplane app write", () => dataplane`
          update app.learned_pick_enablement set disabled_at = now() where workspace_id = ${workspaceId}
        `);
        await expectDenied("dataplane other app table", () => dataplane`select * from app.workspace`);
        await expectDenied("dataplane principal", () => dataplane`select * from app.principal`);

        // Grafana는 다른 mart는 읽고 학습 맞춤 둘은 읽지 못한다.
        expect(await grafana`select count(*)::int as count from mart.org_round_summary`).toEqual<object[]>([{ count: 0 }]);
        await expectDenied("grafana learned pick value", () =>
          grafana`select * from mart.learned_pick_value`);
        await expectDenied("grafana learned pick model", () =>
          grafana`select * from mart.learned_pick_model`);
        await expectDenied("grafana switch", () => grafana`select * from app.learned_pick_enablement`);
        // 거부가 다른 이유(usage 없음)로 난 것이 아니라 표 권한 자체가 없다는 것까지 본다.
        expect(await owner`
          select
            has_table_privilege('eatbid_grafana', 'mart.learned_pick_model', 'SELECT') as model,
            has_table_privilege('eatbid_grafana', 'mart.learned_pick_value', 'SELECT') as value,
            has_table_privilege('eatbid_grafana', 'mart.org_round_summary', 'SELECT') as other,
            has_table_privilege('eatbid_dataplane', 'app.learned_pick_enablement', 'SELECT') as switch_read,
            has_table_privilege('eatbid_dataplane', 'app.learned_pick_enablement', 'UPDATE') as switch_write
        `).toEqual<object[]>([{ model: false, value: false, other: true, switch_read: true, switch_write: false }]);
      } finally {
        await dataplane.end({ timeout: 1 }).catch(() => undefined);
        await grafana.end({ timeout: 1 }).catch(() => undefined);
      }
    });
    await expectOwnedContainersCleanedUp();
  }, 180_000);
});
