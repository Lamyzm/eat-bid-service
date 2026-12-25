// docker PostgreSQL이 필요한 통합 테스트다. `own-bid.fixture.ts`의 명단 위에 참가제한지역과 품목 코드만 얹는다(#1347).
// 여기서만 확인되는 것은 SQL이다 — 지역이 겹치는 지난 투찰만 세기, 품목은 양쪽을 다 알 때만 견주기, 창의 양끝, 지역을 모르는 공고 빼기.
import { describe, expect, test } from "bun:test";
import { CODE_SCHEME_NAMES } from "@eatbid/contracts";
import { Temporal } from "@eatbid/domain";
import { drizzle } from "drizzle-orm/postgres-js";

import { disposableDatabase, type TestSql } from "../../fixtures/disposable-database.fixture";
import { seedOwnBid } from "../../fixtures/own-bid.fixture";
import { DrizzleValueSplitStore } from "../modules/procurement/shared/value-split/infrastructure/drizzle/drizzle-value-split-store";
import { createUnitOfWork, type TransactionDriver } from "../platform/database/unit-of-work";

/** 7701은 9105(시 지역·수산물)와 9106(도 지역·품목 모름)에, 7702는 9102(시 지역·육류)에 넣었다. 8200~8203이 배정할 공고다. */
const codes = `
  insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy)
  overriding system value values (4900, 'eat:eligibility-area', 'eat', 'immutable', 'open'),
    (4950, '${CODE_SCHEME_NAMES.auctionItem}', 'eatbid', 'immutable', 'open');
  insert into core.code_value (code_value_id, code_scheme_id, code)
  overriding system value values (4901, 4900, '15653'), (4902, 4900, '15000'), (4951, 4950, '육류'), (4952, 4950, '수산물');
  insert into core.auction_revision_code_value (auction_revision_id, code_value_id, role)
  values (9102, 4901, 'eligibility_area'), (9102, 4951, 'item'),
    (9105, 4901, 'eligibility_area'), (9105, 4952, 'item'),
    (9106, 4902, 'eligibility_area'),
    (9200, 4901, 'eligibility_area'), (9200, 4951, 'item'),
    (9201, 4901, 'eligibility_area'),
    (9202, 4902, 'eligibility_area'), (9202, 4951, 'item'),
    (9203, 4951, 'item');
`;

const { withDatabase, expectOwnedContainersCleanedUp } = disposableDatabase({
  task: "value-split-recent",
  migrationApplyCount: 1,
  seed: async (owner) => {
    await seedOwnBid(owner);
    await owner.unsafe(codes);
  },
});

const at = (text: string) => Temporal.Instant.from(text);

async function recentOf(api: TestSql, openedFrom: string, openedBefore: string): Promise<object> {
  const transactions = createUnitOfWork(drizzle({ client: api }) as TransactionDriver);
  const bidders = await transactions.run((transaction) => new DrizzleValueSplitStore().recentBidders(transaction, {
    auctionAttemptIds: [8200n, 8201n, 8202n, 8203n], supplierPartyIds: [7701n, 7702n], openedFrom: at(openedFrom), openedBefore: at(openedBefore),
  }));
  return Object.fromEntries([...bidders].map(([auction, parties]) => [String(auction), [...parties].map(Number).sort()]));
}

describe("번호 순서에 쓰는 지난 투찰 PostgreSQL 조회", () => {
  test("지역이 겹치는 공고에 넣은 업체만 세고, 품목은 양쪽을 다 알 때만 견주며, 창은 시작을 넣고 끝을 뺀다", async () => {
    await withDatabase(async ({ api }) => {
      expect(await recentOf(api, "2025-09-10T00:00:00Z", "2026-09-10T06:00:00Z")).toEqual({ 8200: [7702], 8201: [7701, 7702], 8202: [7701] });
      // 9102는 창의 시작 시각에, 9105는 끝 시각에 개찰했다.
      expect(await recentOf(api, "2026-09-06T05:00:00Z", "2026-09-09T05:00:00Z")).toEqual({ 8200: [7702], 8201: [7702] });
    });
    await expectOwnedContainersCleanedUp();
  }, 300_000);
});
