// docker PostgreSQL이 필요한 통합 테스트다. 가장 낮은 투찰 줄의 금액을 고르는 SQL 조각이 PostgreSQL의 배열 견줌에 기대는 순서를 확인한다(#1604).
import { describe, expect, test } from "bun:test";
import { sql, type SQL } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";

import { disposableDatabase } from "../../../../../../fixtures/disposable-database.fixture";
import { lowestBidAmount, lowestBidOrder } from "../infrastructure/drizzle/roster-amount-sql";

const { withDatabase, expectOwnedContainersCleanedUp } = disposableDatabase({ task: "1604-roster-amount", migrationApplyCount: 1, seed: async () => {} });

/** 명단 하나다. 줄마다 투찰률과 금액이고, 90 이상만 고른다. */
const rosters: readonly (readonly [name: string, rows: readonly (readonly [rate: string, amount: string | null])[], lowest: string | null])[] = [
  ["투찰률이 낮은 줄의 금액이다. 금액이 더 낮은 줄이 있어도 투찰률이 먼저다", [["90.100", "900.00"], ["90.000", "1000.00"]], "1000.00"],
  ["투찰률이 같으면 금액이 낮은 줄이다", [["90.000", "450502.00"], ["90.000", "450500.00"]], "450500.00"],
  ["투찰률이 같은 줄 가운데 금액이 없는 줄은 뒤로 간다", [["90.000", null], ["90.000", "450500.00"]], "450500.00"],
  ["가장 낮은 줄에 금액이 없으면 다음 줄의 금액을 대신 쓰지 않는다", [["90.000", null], ["90.100", "450500.00"]], null],
  ["조건에 맞지 않는 더 낮은 줄은 보지 않는다", [["89.999", "449999.00"], ["90.000", "450000.00"]], "450000.00"],
  ["조건에 맞는 줄이 없으면 없다", [["89.999", "449999.00"]], null],
  ["줄이 없으면 없다", [], null],
];

describe("명단에서 가장 낮은 투찰의 금액(PostgreSQL)", () => {
  test("고른 금액은 투찰률과 금액으로 세운 첫 줄의 금액과 같다", async () => {
    await withDatabase(async ({ api }) => {
      const database = drizzle({ client: api });
      const only = async (query: SQL) => ((await database.execute(query)) as unknown as readonly { amount: string | null }[])[0]?.amount ?? null;
      const valid = sql`bid.bid_rate >= 90`;
      const found: unknown[] = [];
      for (const [name, rows] of rosters) {
        const roster = sql`(select (row.value->>0)::numeric(15, 3) as bid_rate, (row.value->>1)::numeric(18, 2) as effective_amount
                              from jsonb_array_elements(${JSON.stringify(rows)}::text::jsonb) as row) bid`;
        const lowest = await only(sql`select ${lowestBidAmount(sql`bid`, valid)}::text as amount from ${roster}`);
        const first = await only(sql`select bid.effective_amount::text as amount from ${roster} where ${valid} order by ${lowestBidOrder(sql`bid`)} limit 1`);
        found.push([name, lowest, first]);
      }
      expect(found).toEqual(rosters.map(([name, , lowest]) => [name, lowest, lowest]));
    });
    await expectOwnedContainersCleanedUp();
  }, 300_000);
});
