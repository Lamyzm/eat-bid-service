import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, test } from "bun:test";
import { sql } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";

import { firmRoundRelation } from "./firm-round-relation";

// 싣는 기간을 서버와 빌더가 언어마다 따로 적는다. 한쪽만 바꾸면 같은 회차가 다음 build에서 나타나거나 사라진다. 다른 상수는 회차 요약과 함께 쓰는 식이라
// `round-summary-rules.test.ts`가 견준다(ADR 0140).
const builderSql = readFileSync(resolve(import.meta.dir, "../../../../../../../fixtures/firm-round-entry-fill.sql"), "utf8");

const textOf = (query: ReturnType<typeof sql>) => new PgDialect().sqlToQuery(query).sql.replace(/\s+/g, " ");
const basis = { buildId: 1n, publicationsAfterBuild: 1, resultsThrough: null };

describe("업체 회차를 core에서 읽는 규칙", () => {
  test("줄을 싣는 기간이 빌더와 같다", () => {
    const months = /interval '(\d+) months'/.exec(builderSql)?.[1];
    expect(months).toBeDefined();
    const relation = firmRoundRelation({ ...basis, collected: { auctionAttemptIds: "{1}", openedFrom: null, openedThrough: "2026-12-14T00:00:00Z" } });
    expect(textOf(relation.ofFirm(sql`1`))).toContain(`interval '${months} months'`);
    expect(textOf(relation.ofOrganization(sql`1`))).toContain(`interval '${months} months'`);
  });

  test("build 뒤에 수집한 공고가 없으면 core를 읽지 않는다", () => {
    const relation = firmRoundRelation({ ...basis, collected: null });
    for (const text of [textOf(relation.ofFirm(sql`1`)), textOf(relation.ofOrganization(sql`1`))]) {
      expect(text).toContain("mart.firm_round_entry");
      expect(text).not.toContain("core.");
    }
  });
});
