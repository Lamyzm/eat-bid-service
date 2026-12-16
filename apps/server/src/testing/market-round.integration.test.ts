// docker PostgreSQL이 필요한 통합 테스트다. `own-bid.fixture.ts`의 명단 위에 하한율·예정가격만 얹어 맞춤 시장 회차를 만든다.
// 여기서만 확인되는 것은 업체 묶음 SQL(#1046)이다 — `lateral`로 업체마다 돌린 한 문장이 업체 하나씩 물은 시장과 같은지, 다른 업체의
// 투찰이 그 업체의 경쟁 배치에 남는지.
import { describe, expect, test } from "bun:test";
import { bidRate, canonicalDecimal, Temporal } from "@eatbid/domain";
import { drizzle } from "drizzle-orm/postgres-js";
import type postgres from "postgres";

import type { MarketRoundQuery } from "../modules/procurement/application/market-round-reader";
import { DrizzleMarketRoundReader } from "../modules/procurement/infrastructure/drizzle/drizzle-market-round-reader";
import { createUnitOfWork } from "../platform/database/unit-of-work";
import { disposableDatabase } from "../../fixtures/disposable-database.fixture";
import { MY_SUPPLIER_PARTY_ID, seedOwnBid } from "../../fixtures/own-bid.fixture";

const RIVAL = 7702n;
const UNSEEN = 7703n;

/** 픽스처의 9월 회차를 모두 하한 90으로 두고 예정가격을 기초금액과 같게 둔다. 7701과 7702가 함께 넣은 회차(8101·8104)가 생긴다. */
async function marketRounds(owner: ReturnType<typeof postgres>): Promise<void> {
  await owner.unsafe(`
    update core.auction_revision set floor_rate = 90.000, planned_amount = base_amount where base_amount > 0;
  `);
}

const marketDatabase = disposableDatabase({
  task: "issue1046-market-round",
  migrationApplyCount: 1,
  seed: (owner) => seedOwnBid(owner, { beforeActivation: marketRounds }),
});

const september = (supplierPartyIds: readonly bigint[]): MarketRoundQuery => ({
  supplierPartyIds,
  floorRate: bidRate(canonicalDecimal("90.000", 3)),
  openedFrom: Temporal.Instant.from("2026-08-31T15:00:00Z"),
  openedBefore: Temporal.Instant.from("2026-09-30T15:00:00Z"),
});

describe("맞춤 시장 회차 PostgreSQL 읽기", () => {
  test("업체 묶음을 한 문장으로 읽어도 업체 하나씩 물은 시장과 같고, 시장이 없는 업체는 빈 목록이다(#1046)", async () => {
    await marketDatabase.withDatabase(async ({ api }) => {
      const database = drizzle({ client: api });
      const snapshot = createUnitOfWork({
        transaction: (work) => database.transaction((transaction) => work(transaction), { isolationLevel: "repeatable read", accessMode: "read only" }),
      });
      const reader = new DrizzleMarketRoundReader();
      const firms = [MY_SUPPLIER_PARTY_ID, RIVAL, UNSEEN];

      const together = await snapshot.run((handle) => reader.findRoundsByFirm(handle, september(firms)));
      expect([...together.keys()]).toEqual(firms);
      for (const firm of firms) {
        expect(together.get(firm)).toEqual(await snapshot.run((handle) => reader.findRounds(handle, september([firm]))));
      }
      // 두 업체가 함께 넣은 회차가 있어야 이 대조가 "다른 업체의 투찰이 경쟁 배치에 남는다"를 가른다.
      expect(together.get(MY_SUPPLIER_PARTY_ID)?.length).toBeGreaterThan(0);
      expect(together.get(RIVAL)?.length).toBeGreaterThan(0);
      expect(together.get(UNSEEN)).toEqual([]);
      // 묶음 시장(`findRounds`)은 두 업체의 투찰을 함께 빼므로 업체 하나씩의 시장과 다르다.
      const pooled = await snapshot.run((handle) => reader.findRounds(handle, september([MY_SUPPLIER_PARTY_ID, RIVAL])));
      expect(pooled).not.toEqual(together.get(MY_SUPPLIER_PARTY_ID));
      expect(await snapshot.run((handle) => reader.findRoundsByFirm(handle, september([])))).toEqual(new Map());
    });
  }, 240_000);
});
