// docker PostgreSQL이 필요한 통합 테스트다. 마감 공고 찾기 SQL이 이 사업장이 넣었거나 확장이 본 공고에서만 찾는지, 다른 계정·다른 업체의 공고와 오래된
// 공고를 빼는지, 한 번호가 두 공고를 가리키면 둘 다 돌려주는지를 운영 최소 권한 역할(`api`)로 확인한다(#1389).
import { describe, expect, test } from "bun:test";
import { Temporal } from "@eatbid/domain";
import { drizzle } from "drizzle-orm/postgres-js";

import { MY_SUPPLIER_PARTY_ID, myBusinessNumber, ownBidDatabase, unobservedBusinessNumber } from "../../../../../fixtures/own-bid.fixture";
import { createUnitOfWork } from "../../../../platform/database/unit-of-work";
import { DrizzleAccountRepository, type AccountDatabase } from "../../../account/infrastructure/drizzle/drizzle-account-repository";
import { DrizzleClosedNoticeReader } from "../infrastructure/drizzle/drizzle-closed-notice-reader";

const bidNoOf = (attempt: number) => `E260905-00${attempt}-0`;
const SINCE = Temporal.Instant.from("2026-09-01T00:00:00Z");

describe("마감 공고 찾기 PostgreSQL 읽기(#1389)", () => {
  test("이 사업장이 명단에 있거나 확장이 본 공고만 번호로 찾는다", async () => {
    await ownBidDatabase.withDatabase(async ({ api, owner }) => {
      const database = drizzle({ client: api });
      const account = new DrizzleAccountRepository(database as unknown as AccountDatabase);
      const open = async (subject: string, businessNumber: string) => {
        const { workspace, principalId } = await account.initializeAccount({ subject, workspaceName: `${subject} 워크스페이스` });
        const registered = await account.registerBusiness({ workspaceId: workspace.workspaceId, principalId, businessNumber });
        if (registered.kind !== "registered") throw new Error("픽스처 사업장 등록이 실패했다");
        return { workspaceId: workspace.workspaceId, registeredBusinessId: registered.business.registeredBusinessId };
      };
      const mine = await open("panel-1389", myBusinessNumber);
      const other = await open("panel-1389-other", unobservedBusinessNumber);
      await owner.unsafe(`
        update core.auction_revision set display_bid_no = 'E260905-00' || auction_attempt_id || '-0' where auction_attempt_id between 8101 and 8109;
        update core.auction_revision set display_bid_no = '${bidNoOf(8106)}' where auction_attempt_id = 8105;`);
      const observe = (target: typeof mine, attempt: number, at: string) => owner`
        insert into app.business_eat_observation
          (workspace_id, registered_business_id, auction_attempt_id, bid_able, submitted_amount, first_observed_at, last_observed_at)
        values (${target.workspaceId}, ${target.registeredBusinessId}, ${attempt}, true, null, ${at}, ${at})`;
      await observe(mine, 8103, "2026-09-03T00:10:00Z");
      await observe(other, 8102, "2026-09-03T00:10:00Z");

      const snapshot = createUnitOfWork({
        transaction: (work) => database.transaction((transaction) => work(transaction), { isolationLevel: "repeatable read", accessMode: "read only" }),
      });
      const find = (attempt: number, input: Partial<Parameters<DrizzleClosedNoticeReader["findByBidNo"]>[1]> = {}) =>
        snapshot.run((handle) => new DrizzleClosedNoticeReader().findByBidNo(handle, {
          ...mine, supplierPartyId: MY_SUPPLIER_PARTY_ID, bidNo: bidNoOf(attempt), since: SINCE, ...input,
        }));

      // 개정본이 둘인 8101도 공고 하나다. 새 개정본의 명단에 내 업체가 없어도 넣은 공고다.
      expect(await find(8101)).toEqual([8101n]);
      // 명단이 없고 확장이 본 공고다.
      expect(await find(8103)).toEqual([8103n]);
      expect(await find(8103, { supplierPartyId: null })).toEqual([8103n]);
      // 다른 업체만 넣었고 다른 계정만 봤다.
      expect(await find(8102)).toEqual([]);
      expect(await find(8102, { workspaceId: mine.workspaceId, registeredBusinessId: other.registeredBusinessId, supplierPartyId: null })).toEqual([]);
      // 한 번호가 두 공고를 가리키면 고르는 일은 부른 쪽이 한다.
      expect([...await find(8106)].sort()).toEqual([8105n, 8106n]);
      expect(await find(8101, { since: Temporal.Instant.from("2026-09-05T05:00:01Z") })).toEqual([]);
    });
    await ownBidDatabase.expectOwnedContainersCleanedUp();
  }, 240_000);
});
