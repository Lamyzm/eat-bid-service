// docker PostgreSQL이 필요한 통합 테스트다. `own-bid.fixture.ts`의 명단 위에 참가제한지역 코드와 남(7702)의 사업자번호만 얹는다(#707).
// 여기서만 확인되는 것은 SQL이다 — 투찰 집합이 업체 장부와 같은 공고를 세기, 같은 계정·같은 업체 쌍 빼기, 투찰이 없으면 넣을 지역으로
// 물러서기, 둘 다 없으면 셀 수 없음, 개정본이 여럿인 공고를 한 건으로 세기, 함께 넣은 공고 목록의 순서와 전체 수다. 업체 화면 판(#712)도
// 같은 집합을 업체 장부와 같은 공고로 세는지 여기서 확인한다.
import { describe, expect, test } from "bun:test";
import { Temporal } from "@eatbid/domain";
import { drizzle } from "drizzle-orm/postgres-js";
import type postgres from "postgres";

import { DrizzleAccountRepository, type AccountDatabase } from "../modules/account/infrastructure/drizzle/drizzle-account-repository";
import type { AuctionLedgerWindow } from "../modules/procurement/application/auction-ledger-reader";
import { DrizzleAuctionLedgerReader } from "../modules/procurement/infrastructure/drizzle/drizzle-auction-ledger-reader";
import { DrizzleSharedCustomerReader } from "../modules/procurement/infrastructure/drizzle/drizzle-shared-customer-reader";
import { createUnitOfWork } from "../platform/database/unit-of-work";
import { disposableDatabase } from "../../fixtures/disposable-database.fixture";
import {
  ACTIVE_BUILD_ID,
  conflictedBusinessNumber,
  MY_SUPPLIER_PARTY_ID,
  myBusinessNumber,
  seedOwnBid,
  unobservedBusinessNumber,
} from "../../fixtures/own-bid.fixture";

const KIMHAE = 4901n;
const GYEONGNAM_ALL = 4902n;
const OTHER_PARTY_ID = 7702n;
/** 업체도 넣을 지역도 없는 사업장의 번호다. 검증 숫자가 맞는 번호지만 원본에서 관측되지 않았다. */
const loneBusinessNumber = "9000000049";

/**
 * 픽스처 요약에는 개찰 시각이 비어 있다. 명단의 개찰 시각을 옮겨 장부와 이 판이 같은 창에서 같은 회차를 보게 한다. 남(7702)에게는 사업자번호를
 * 붙여 다른 고객의 사업장으로 등록할 수 있게 한다. 8101의 요약 개정본 9101은 경남 전체 제한이고, 9104·9105·9106·9109는 김해시 제한이다.
 */
async function prepare(owner: ReturnType<typeof postgres>): Promise<void> {
  await owner.unsafe(`
    update mart.org_round_summary summary
       set opened_at = coalesce(
             (select min(bid.opened_at) from core.bid_submission bid where bid.auction_revision_id = summary.auction_revision_id),
             revision.opened_at)
      from core.auction_revision revision
     where revision.auction_revision_id = summary.auction_revision_id
       and summary.build_id = ${ACTIVE_BUILD_ID};
    insert into core.code_value (code_value_id, code_scheme_id, code)
    overriding system value values (7504, 7500, '${unobservedBusinessNumber}');
    update core.supplier_party set business_number_code_value_id = 7504 where supplier_party_id = ${OTHER_PARTY_ID};
    insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy)
    overriding system value values (4900, 'eat:eligibility-area', 'eat', 'immutable', 'open');
    insert into core.code_value (code_value_id, code_scheme_id, code)
    overriding system value values (${KIMHAE}, 4900, '15653'), (${GYEONGNAM_ALL}, 4900, '15000');
    insert into core.auction_revision_code_value (auction_revision_id, code_value_id, role)
    values (9101, ${GYEONGNAM_ALL}, 'eligibility_area'), (9111, ${KIMHAE}, 'eligibility_area'),
           (9104, ${KIMHAE}, 'eligibility_area'), (9105, ${KIMHAE}, 'eligibility_area'),
           (9106, ${KIMHAE}, 'eligibility_area'), (9109, ${KIMHAE}, 'eligibility_area');
  `);
}

const sharedDatabase = disposableDatabase({
  task: "issue707-shared-customers",
  migrationApplyCount: 1,
  seed: (owner) => seedOwnBid(owner, { beforeActivation: prepare }),
});

/** 2026-12-11 요청의 열두 달 창이다(2026-01-01 KST부터). 픽스처의 개찰은 모두 2026-09다. */
const lastYear: AuctionLedgerWindow = {
  openedFrom: Temporal.Instant.from("2025-12-31T15:00:00Z"),
  openedBefore: Temporal.Instant.from("2026-12-11T03:00:00Z"),
};

describe("함께 넣은 고객 PostgreSQL 조회(#707)", () => {
  test("투찰 집합은 업체 장부와 같은 공고이고, 같은 계정·같은 업체 쌍은 빼며, 투찰이 없으면 넣을 지역, 둘 다 없으면 셀 수 없음이다", async () => {
    await sharedDatabase.withDatabase(async ({ api, owner }) => {
      const database = drizzle({ client: api });
      const accounts = new DrizzleAccountRepository(database as unknown as AccountDatabase);
      const open = (subject: string, workspaceName: string) => accounts.initializeAccount({ subject, workspaceName });
      const target = await open("cheongsol-707", "청솔");
      const rival = await open("busan-707", "부산 고객");
      const sameFirm = await open("cheongsol-second-707", "청솔 둘째 계정");
      const lone = await open("lone-707", "번호만 있는 고객");
      const register = async (account: typeof target, number: string, at: string) => {
        const [row] = await owner<{ registered_business_id: string }[]>`
          insert into app.registered_business (workspace_id, business_number, registered_by_principal_id, registered_at)
          values (${account.workspace.workspaceId.toString()}, ${number}, ${account.principalId.toString()}, ${at})
          returning registered_business_id`;
        return BigInt(row!.registered_business_id);
      };
      const mine = await register(target, myBusinessNumber, "2026-12-01T00:00:00Z");
      // 업체 7703은 투찰이 없다. 운영자가 김해시를 정했으므로 넣을 지역으로 센다.
      const byArea = await register(target, conflictedBusinessNumber, "2026-12-02T00:00:00Z");
      const theirs = await register(rival, unobservedBusinessNumber, "2026-12-03T00:00:00Z");
      const sameNumber = await register(sameFirm, myBusinessNumber, "2026-12-04T00:00:00Z");
      const nothing = await register(lone, loneBusinessNumber, "2026-12-05T00:00:00Z");
      await owner.unsafe(`
        insert into app.registered_business_eligibility_area (registered_business_id, eligibility_area_code_value_id, set_by_principal_id)
        values (${byArea}, ${KIMHAE}, ${target.principalId});
      `);

      const ledger = new DrizzleAuctionLedgerReader();
      const snapshot = createUnitOfWork({
        transaction: (work) => database.transaction((transaction) => work(transaction), { isolationLevel: "repeatable read", accessMode: "read only" }),
      });
      const ledgerSet = async (supplierPartyId: bigint) => new Set(
        (await snapshot.run((handle) => ledger.findBySupplier(handle, { ...lastYear, supplierPartyId }))).map((fact) => fact.auctionAttemptId),
      );
      const myLedger = await ledgerSet(MY_SUPPLIER_PARTY_ID);
      const theirLedger = await ledgerSet(OTHER_PARTY_ID);
      const sharedByLedger = [...myLedger].filter((attempt) => theirLedger.has(attempt));
      // 8101은 개정본이 둘이고(9101·9111) 내 업체가 9101에 두 줄을 냈다. 시도 전체(경남 전체) 제한 공고다. 그래도 한 건이다.
      expect(sharedByLedger).toContain(8101n);

      const reader = new DrizzleSharedCustomerReader(database as unknown as AccountDatabase);
      const workspaces = [target, rival, sameFirm, lone].map((account) => account.workspace.workspaceId);
      const comparison = await reader.compare({
        targetWorkspaceIds: [target.workspace.workspaceId],
        counterpartWorkspaceIds: workspaces,
        window: lastYear,
      });

      const business = (id: bigint) => comparison.businesses.find((row) => row.registeredBusinessId === id);
      expect(business(mine)).toMatchObject({ basis: "bids", supplierPartyId: MY_SUPPLIER_PARTY_ID, attemptCount: myLedger.size });
      expect(business(theirs)).toMatchObject({ basis: "bids", supplierPartyId: OTHER_PARTY_ID, attemptCount: theirLedger.size });
      expect(business(sameNumber)).toMatchObject({ basis: "bids", attemptCount: myLedger.size });
      // 김해시를 정한 사업장은 요약 개정본이 김해시인 네 공고다. 8101은 최신 해석(9111)이 김해시여도 요약이 고른 9101이 경남 전체라 들지 않는다.
      expect(business(byArea)).toMatchObject({ basis: "areas", attemptCount: 4 });
      expect(business(nothing)).toMatchObject({ basis: null, supplierPartyId: null, attemptCount: 0 });
      expect(comparison.businesses.map((row) => row.registeredBusinessId)).toEqual([mine, byArea, theirs, sameNumber, nothing]);

      const pairs = comparison.pairs
        .map((pair) => [pair.targetBusinessId, pair.counterpartBusinessId, pair.sharedCount] as const)
        .sort((left, right) => Number(left[0] - right[0]) || Number(left[1] - right[1]));
      // 같은 계정의 두 사업장(mine·byArea)끼리, 같은 업체(7701)가 든 둘째 계정과 mine 사이는 쌍이 없다. byArea(업체 7703)와 둘째 계정의
      // 7701은 다른 업체라 센다 — 김해시 네 공고 모두 7701이 넣었다.
      expect(pairs).toEqual([
        [mine, theirs, sharedByLedger.length],
        [byArea, theirs, 2],
        [byArea, sameNumber, 4],
      ]);
      const all = await reader.attempts({ registeredBusinessId: mine, counterpartWorkspaceId: rival.workspace.workspaceId, window: lastYear, limit: 500 });
      expect(all.total).toBe(sharedByLedger.length);
      expect(new Set(all.rows.map((row) => row.auctionAttemptId))).toEqual(new Set(sharedByLedger));
      const opened = all.rows.map((row) => row.openedAt.epochMilliseconds);
      expect(opened).toEqual([...opened].sort((left, right) => right - left));
      // 마지막으로 함께 넣은 시각은 목록 맨 앞 개찰 시각과 같다.
      expect(comparison.pairs.find((pair) => pair.targetBusinessId === mine)?.lastSharedAt.toString()).toBe(all.rows[0]?.openedAt.toString());
      // 기관 이름은 장부와 같은 관측 라벨이다.
      expect(all.rows[0]?.organizationLabel).toBe("남산초");
      const firstTwo = await reader.attempts({ registeredBusinessId: mine, counterpartWorkspaceId: rival.workspace.workspaceId, window: lastYear, limit: 2 });
      expect(firstTwo.total).toBe(sharedByLedger.length);
      expect(firstTwo.rows).toHaveLength(2);
      // 같은 업체 계정을 상대로 고르면 함께 넣은 공고가 없다.
      expect(await reader.attempts({ registeredBusinessId: mine, counterpartWorkspaceId: sameFirm.workspace.workspaceId, window: lastYear, limit: 500 }))
        .toEqual({ total: 0, rows: [] });

      // 업체 화면 판은 업체를 투찰 한 줄로 넣어 같은 쌍 규칙으로 센다. 같은 업체(7701)를 등록한 사업장과는 쌍이 없다(#712).
      const firm = await reader.compareFirm({
        supplierPartyId: MY_SUPPLIER_PARTY_ID,
        counterpartWorkspaceIds: [rival.workspace.workspaceId, sameFirm.workspace.workspaceId],
        window: lastYear,
      });
      expect(firm?.attemptCount).toBe(myLedger.size);
      expect(firm?.businesses.map((row) => row.registeredBusinessId)).toEqual([theirs, sameNumber]);
      expect(firm?.pairs.map((pair) => [pair.counterpartBusinessId, pair.sharedCount])).toEqual([[theirs, sharedByLedger.length]]);
      const firmAll = await reader.firmAttempts({
        supplierPartyId: MY_SUPPLIER_PARTY_ID,
        counterpartWorkspaceId: rival.workspace.workspaceId,
        window: lastYear,
        limit: 500,
      });
      expect(new Set(firmAll.rows.map((row) => row.auctionAttemptId))).toEqual(new Set(sharedByLedger));
      expect(firmAll.total).toBe(sharedByLedger.length);
      expect(await reader.compareFirm({ supplierPartyId: 999_999n, counterpartWorkspaceIds: [], window: lastYear })).toBeNull();

      // 창 밖이면 투찰이 없어 투찰 사업장은 셀 수 없음이 된다. 넣을 지역을 정한 사업장은 맞는 공고가 0건이어도 넣을 지역 기준이다.
      const afterSeptember = await reader.compare({
        targetWorkspaceIds: [target.workspace.workspaceId],
        counterpartWorkspaceIds: workspaces,
        window: { ...lastYear, openedFrom: Temporal.Instant.from("2026-10-01T00:00:00Z") },
      });
      expect(afterSeptember.pairs).toEqual([]);
      expect(afterSeptember.businesses.map((row) => [row.registeredBusinessId, row.basis, row.attemptCount]))
        .toEqual([[mine, null, 0], [byArea, "areas", 0], [theirs, null, 0], [sameNumber, null, 0], [nothing, null, 0]]);

      // 업체를 못 찾은 번호(업체 번호 null)를 두 계정이 함께 등록하고 같은 지역을 정해도 같은 업체라 쌍이 아니다.
      const loneTwin = await open("lone-twin-707", "같은 번호 다른 고객");
      const twin = await register(loneTwin, loneBusinessNumber, "2026-12-06T00:00:00Z");
      await owner.unsafe(`
        insert into app.registered_business_eligibility_area (registered_business_id, eligibility_area_code_value_id, set_by_principal_id)
        values (${nothing}, ${KIMHAE}, ${lone.principalId}), (${twin}, ${KIMHAE}, ${loneTwin.principalId});
      `);
      const twins = await reader.compare({
        targetWorkspaceIds: [lone.workspace.workspaceId],
        counterpartWorkspaceIds: [...workspaces, loneTwin.workspace.workspaceId],
        window: lastYear,
      });
      expect(twins.businesses.find((row) => row.registeredBusinessId === twin)).toMatchObject({ basis: "areas", supplierPartyId: null, attemptCount: 4 });
      const twinPairs = twins.pairs.map((pair) => [pair.targetBusinessId, pair.counterpartBusinessId] as const);
      expect(twinPairs).not.toContainEqual([nothing, twin]);
      // 다른 번호인 김해시 사업장과는 센다.
      expect(twinPairs).toContainEqual([nothing, byArea]);
    });
  }, 240_000);
});
