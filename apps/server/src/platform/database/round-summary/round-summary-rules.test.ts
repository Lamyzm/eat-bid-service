import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, test } from "bun:test";
import { Temporal } from "@eatbid/domain";
import { PgDialect } from "drizzle-orm/pg-core";

import { roundSummaryRelation } from "./round-summary-relation";
import { collectedAfterBuildQuery, RESULT_COLLECTION_MODES } from "./round-summary-source";

// 서버와 빌더가 같은 상수를 언어마다 따로 적는다. 한쪽만 바꾸면 같은 회차가 다음 build에서 다른 값이 되므로 여기서 견준다(ADR 0140).
const repository = resolve(import.meta.dir, "../../../../../..");
const builderSql = readFileSync(resolve(repository, "apps/server/fixtures/org-round-summary-fill.sql"), "utf8");
const plausibility = readFileSync(resolve(repository, "apps/dataplane/src/eatbid/mart/plausibility.py"), "utf8");

function first(text: string, pattern: RegExp): string {
  const found = pattern.exec(text)?.[1];
  if (found === undefined) throw new Error(`빌더에서 찾지 못했다: ${pattern}`);
  return found;
}

describe("회차 요약을 core에서 읽는 규칙", () => {
  test("결과를 싣는 수집 모드와 build 경계의 여유 시간이 빌더와 같다", () => {
    const modes = [...first(builderSql, /run\.mode in \(([^)]+)\)/).matchAll(/'([^']+)'/g)].map((match) => match[1]);
    expect<readonly (string | undefined)[]>(RESULT_COLLECTION_MODES).toEqual(modes);
    const margin = Temporal.Duration.from({ minutes: Number(first(builderSql, /previous\.read_at - interval '(\d+) minutes'/)) });
    expect(new PgDialect().sqlToQuery(collectedAfterBuildQuery("2026-12-01T00:00:00Z")).params).toContain(margin.toString());
  });

  test("개찰 간격, 두 금액을 견줄 수 있는 배수, 낙찰률 상한이 빌더와 같다", () => {
    const relation = roundSummaryRelation({
      buildId: 1n, regionTranslation: null, publicationsAfterBuild: 1, resultsThrough: null, collected: { auctionAttemptIds: "{1}", resultPublishedAt: "{NULL}" },
    });
    const server = new PgDialect().sqlToQuery(relation.rows).sql;
    expect(server).toContain(`make_interval(days => ${first(plausibility, /^IMPLAUSIBLE_OPENING_GAP_DAYS = (\d+)$/m)})`);
    expect(server).toContain(`latest.base_amount * ${first(plausibility, /^COMPARABLE_PLANNED_TO_BASE_MIN = Decimal\("([\d.]+)"\)$/m)}`);
    expect(server).toContain(`latest.base_amount * ${first(plausibility, /^COMPARABLE_PLANNED_TO_BASE_MAX = Decimal\((\d+)\)$/m)}`);
    expect(server).toContain(`abs(award.awarded_rate) < ${first(plausibility, /^PLAUSIBLE_BID_RATE_LIMIT = (\d+)$/m)}`);
    expect(server).toContain(`'${first(plausibility, /^OPENING_GAP_QUARANTINE_REASON = "([^"]+)"$/m)}'`);
  });
});
