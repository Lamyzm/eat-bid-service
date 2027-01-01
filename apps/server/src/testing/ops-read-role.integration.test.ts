import { describe, expect, test } from "bun:test";
import { connectTestSql, disposableDatabase, expectDenied } from "../../fixtures/disposable-database.fixture";

const { withDatabase, expectOwnedContainersCleanedUp } = disposableDatabase({
  task: "issue1622-ops-read-role",
  migrationApplyCount: 1,
  seed: async () => undefined,
});

const diagnosisMap = await Bun.file(new URL("../../../../docs/operations/diagnosis-map.md", import.meta.url)).text();
/** 진단 지도의 SQL 예시다. `<id>` 자리에는 아무 번호나 넣는다. */
const diagnosisQueries = [...diagnosisMap.matchAll(/```sql\r?\n([\s\S]*?)```/gu)].map(([, sql = ""]) =>
  sql.replaceAll("<id>", "1"));

/** 조사용 역할이 app에서 읽는 전부다. 열을 더하려면 고객을 알아볼 수 있는 값인지 먼저 확인한다. */
const readableAppColumns = [
  "account_pass.account_pass_id", "account_pass.canceled_at", "account_pass.created_at", "account_pass.ends_at",
  "account_pass.starts_at", "account_pass.workspace_id",
  "learned_pick_value_target.registered_business_id", "learned_pick_value_target.source",
  "learned_pick_value_target.supplier_party_id", "learned_pick_value_target.target_since", "learned_pick_value_target.workspace_id",
  "operator_event.kind", "operator_event.occurred_at", "operator_event.operator_event_id", "operator_event.workspace_id",
  "registered_business.registered_at", "registered_business.registered_business_id", "registered_business.revoked_at",
  "registered_business.workspace_id",
  "value_check_target.added_at", "value_check_target.period_months", "value_check_target.removed_at",
  "value_check_target.supplier_party_id", "value_check_target.value_check_target_id",
];

describe("운영 조사용 읽기 역할", () => {
  test("진단 지도의 질의는 모두 돌고, 고객의 개인정보 열과 모든 쓰기는 거절된다", async () => {
    await withDatabase(async ({ owner, opsReadUrl }) => {
      const opsRead = connectTestSql(opsReadUrl, { max: 1, connect_timeout: 2, connection: { statement_timeout: 5_000 } });
      try {
        expect(diagnosisQueries.length).toBeGreaterThan(5);
        for (const sql of diagnosisQueries) await opsRead.unsafe(sql);

        // `ops:status`와 `ops:status:sql`이 읽는 표는 모두 이 네 schema에 있다. 표가 늘어도 권한이 따라와야 한다.
        const unreadable = await owner<{ name: string }[]>`
          select c.oid::regclass::text as name from pg_class c
           where c.relnamespace::regnamespace::text in ('ingest', 'core', 'mart', 'monitoring')
             and c.relkind in ('r', 'p', 'v', 'm') and not has_table_privilege('eatbid_ops_read', c.oid, 'SELECT')`;
        expect(unreadable.map(({ name }) => name)).toEqual(["ingest.normalized_record"]);

        const columns = await owner<{ name: string }[]>`
          select c.relname || '.' || a.attname as name
            from pg_class c join pg_attribute a on a.attrelid = c.oid
           where c.relnamespace = 'app'::regnamespace and c.relkind in ('r', 'p', 'v', 'm') and a.attnum > 0 and not a.attisdropped
             and has_column_privilege('eatbid_ops_read', c.oid, a.attnum, 'SELECT')
           order by 1`;
        expect(columns.map(({ name }) => name)).toEqual(readableAppColumns);

        await expectDenied("계정 이메일", () => opsRead`select email from app.auth_user`);
        await expectDenied("등록 번호", () => opsRead`select business_number from app.registered_business`);
        await expectDenied("정규화 본문", () => opsRead`select normalized_payload from ingest.normalized_record`);

        const writes = await owner<{ name: string }[]>`
          select c.oid::regclass::text as name from pg_class c
           where c.relnamespace::regnamespace::text in ('ingest', 'core', 'mart', 'monitoring', 'app', 'drizzle', 'public')
             and c.relkind in ('r', 'p', 'v', 'm')
             and (has_table_privilege('eatbid_ops_read', c.oid, 'INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
                  or has_any_column_privilege('eatbid_ops_read', c.oid, 'INSERT, UPDATE, REFERENCES'))`;
        expect(writes.map(({ name }) => name)).toEqual([]);
        await expectDenied("감시 원장 쓰기", () => opsRead`delete from monitoring.round`);
        await expectDenied("표 만들기", () => opsRead`create table core.probe (id int)`);
      } finally {
        await opsRead.end({ timeout: 1 }).catch(() => undefined);
      }
    });
    await expectOwnedContainersCleanedUp();
  }, 180_000);
});
