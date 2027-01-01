import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { is } from "drizzle-orm";
import { getTableConfig, PgTable } from "drizzle-orm/pg-core";

import * as schema from "./schema/index";

const manifest = readFileSync(
  new URL("../../../infra/base/workflows/db-app-copy.yaml", import.meta.url),
  "utf8",
);

/** 사본 SQL의 `refs` 목록을 `표.열[]` 꼴로 읽는다. */
function listedReferences(): string[] {
  return [...manifest.matchAll(/\('(\w+)', '(\w+)', '(\w+)', (true|false)\)/g)].map(
    ([, , table, column, array]) => `${table}.${column}${array === "true" ? "[]" : ""}`,
  );
}

// `_id`로 끝나지만 `app` 밖을 가리키지 않는 열이다. 여기에 더하기 전에 정말 `core`·`ingest`·`mart`의 ID가 아닌지 확인한다.
const appOnlyColumns = new Set([
  "auction_amount_assignment.candidate_market_seat_ids",
  "operator_event.same_number_workspace_ids",
  // 요청을 두 번 쓰지 않게 하는 클라이언트 키다.
  "account_pass.request_id",
  "account_pass_event.request_id",
  "operator_note.request_id",
  // 인증 제공자가 정한 문자열이다.
  "auth_account.accountId",
  "auth_account.providerId",
]);

/** `app` 밖의 ID를 담을 수 있는 열이다. 자기 PK와 `app` 표로 가는 외래 키 열은 뺀다. */
function externalColumns(): string[] {
  const found: string[] = [];
  for (const table of Object.values(schema)) {
    if (!is(table, PgTable)) continue;
    const config = getTableConfig(table);
    if (config.schema !== "app") continue;
    const appForeignKeys = new Set(
      config.foreignKeys.flatMap((key) => {
        const reference = key.reference();
        return getTableConfig(reference.foreignTable).schema === "app"
          ? reference.columns.map((column) => column.name)
          : [];
      }),
    );
    for (const column of config.columns) {
      if (!/(_id|_ids|Id|Ids)$/.test(column.name)) continue;
      // 자기 identity PK만 뺀다. `operator_firm_phone.supplier_party_id`처럼 PK가 곧 바깥 ID인 표가 있다.
      if (column.primary && column.generatedIdentity !== undefined) continue;
      if (appForeignKeys.has(column.name) || appOnlyColumns.has(`${config.name}.${column.name}`)) continue;
      found.push(`${config.name}.${column.name}${(column as { dimensions?: number }).dimensions ? "[]" : ""}`);
    }
  }
  return found;
}

describe("app 사본 대응표의 참조 목록", () => {
  test("app 밖을 가리키는 열이 모두 사본 SQL의 목록에 있고 없는 열은 적혀 있지 않다", () => {
    expect(listedReferences().sort()).toEqual(externalColumns().sort());
  });
});
