// docker PostgreSQL이 필요한 통합 테스트다. 번호표 자료(`ticket-database.fixture.ts`) 위에 로그인까지 켠 실제 서버를 띄우고, 운영 절차 문서의 SQL을 그대로
// 실행해 점검 계정을 만든다(ADR 0151). 여기서만 확인되는 것은 셋이다. 점검 계정이 고객의 번호를 똑같이 등록해도 고객 쪽 조회가 한 글자도 달라지지 않는지,
// 점검 세션으로 모든 읽기를 불러도 `app`에 아무것도 저장되지 않는지, 값이 실린 고객 응답에 다른 고객이 드러나지 않는지다. 새 조회나 새 읽기 operation이 생기면 이 시험이 함께 본다.
import { describe, expect, test } from "bun:test";
import { myBidBoardV1Operations, sessionV1Operations } from "@eatbid/contracts";
import { drizzle } from "drizzle-orm/postgres-js";

import {
  appContents, changedTables, customerSide, NUMBERS, operationOf, pathOf, procedureSql, read, READS, readStatuses, sampleContext, UNSEEN_NUMBER,
  withServer,
} from "../../fixtures/account-kind-server.fixture";
import { createBareAccount } from "../../fixtures/auth-session.fixture";
import type { TestSql } from "../../fixtures/disposable-database.fixture";
import { rewrite } from "../../fixtures/ticket-database.fixture";
import { DrizzleAccountRepository } from "../modules/account/infrastructure/drizzle/drizzle-account-repository";

/** 주소는 내 자료지만 운영자만 보는 읽기다. 고객도 403을 받는다. */
const OPERATOR_ONLY_MINE = ["getMyBidReview", "findMyFloorBids", "findMyFloorRegion"];

const PROCEDURE = "docs/operations/speed-probe.md";

/**
 * 고객의 번호를 그대로, 고객보다 먼저 등록한 꼴로 만든다. 번호의 주인을 정하는 규칙이 점검 계정을 고를 수 있는 가장 나쁜 경우다. 투찰 이력이 없는
 * 번호도 하나 더해, 지역을 정할 사업장 목록에 들 수 있게 한다.
 */
async function createProbeAccount(owner: TestSql): Promise<void> {
  await owner.unsafe(procedureSql(PROCEDURE, "speed-probe:create-account", NUMBERS));
  await owner.unsafe(procedureSql(PROCEDURE, "speed-probe:add-numbers", [UNSEEN_NUMBER]));
  await owner`update app.registered_business set registered_at = '2026-01-01T00:00:00Z'
               where workspace_id = (select workspace_id from app.workspace where kind = 'probe')`;
}

describe("점검 계정과 고객", () => {
  test("점검 계정이 고객의 번호를 먼저 등록해도 고객 쪽 조회는 달라지지 않는다", async () => {
    await withServer(async (running) => {
      const before = await customerSide(running);
      expect(before.valueTargets).toHaveLength(NUMBERS.length);

      await createProbeAccount(running.owner);
      expect(await customerSide(running)).toEqual(before);

      // 점검 계정에는 자리도 이용권도 주지 않는다. 잘못 주었더라도 고객의 공고에 끼지 않는다. 값을 계산할 사업장 목록만 이용권을 그대로 따른다.
      await running.owner`
        insert into app.account_seat (workspace_id, region_code_value_id, item_code_value_id, added_at, added_by_principal_id)
        select workspace_id, 411, 1402, '2026-09-01T00:00:00Z', 1 from app.workspace where kind = 'probe'`;
      await running.owner`
        insert into app.account_pass (workspace_id, starts_at, ends_at, reason, created_by_principal_id, created_at)
        select workspace_id, '2026-09-01T00:00:00Z', now() + interval '1 year', 'pilot', 1, '2026-09-01T00:00:00Z' from app.workspace where kind = 'probe'`;
      const misplaced = await customerSide(running);
      expect(Object.keys(before).filter((key) => !Bun.deepEquals(before[key], misplaced[key]))).toEqual(["valueTargets"]);

      // 같은 계정이 고객이었다면 달라졌을 조회다.
      await rewrite(running.owner, "update app.workspace set kind = 'customer' where kind = 'probe'");
      const asCustomer = await customerSide(running);
      expect(Object.keys(before).filter((key) => !Bun.deepEquals(before[key], asCustomer[key])))
        .toEqual(["customers", "customer", "tasks", "unsetAreas", "seatCandidates", "accountSeats", "customerSeats", "warmedWorkspaces", "numberOwners", "seatAccounts", "valueTargets"]);
    });
  }, 180_000);

  test("점검 계정과 같은 번호로 가입한 고객의 새 고객 사건에 점검 계정이 남지 않는다", async () => {
    await withServer(async ({ owner, api }) => {
      await createProbeAccount(owner);
      await rewrite(owner, "delete from app.registered_business where workspace_id <> (select workspace_id from app.workspace where kind = 'probe')");
      const register = async (subject: string) => {
        const { principalId, workspace } = await createBareAccount(api, subject);
        await new DrizzleAccountRepository(drizzle({ client: api })).registerBusiness({ workspaceId: workspace.workspaceId, principalId, businessNumber: NUMBERS[0]! });
        const [event] = await owner<{ same: string }[]>`
          select same_number_workspace_ids::text as same from app.operator_event where workspace_id = ${workspace.workspaceId.toString()} and kind = 'customer_registered'`;
        return { workspaceId: workspace.workspaceId, same: event!.same };
      };

      const first = await register("first-customer");
      expect(first.same).toBe("{}");
      // 같은 번호의 고객은 그대로 남는다.
      expect((await register("second-customer")).same).toBe(`{${first.workspaceId}}`);
    });
  }, 180_000);

  test("점검 세션은 화면이 쓰는 읽기를 모두 열되 app에 아무것도 저장하지 않는다", async () => {
    await withServer(async (running) => {
      const { server, owner, customer } = running;
      await createProbeAccount(owner);
      const probe = await running.probeCookie();
      expect((await read(server, probe, sessionV1Operations.getCurrentSession.buildPath({ path: undefined }))).body).toMatchObject({ state: "active" });
      const [business] = await owner<{ id: string }[]>`
        select min(registered_business_id)::text as id from app.registered_business
         where workspace_id = (select workspace_id from app.workspace where kind = 'probe')`;
      // 세션을 내준 뒤에 권한 줄이 잘못 붙은 경우다. 이래도 운영자만 보는 읽기는 열리지 않아야 한다.
      await owner`insert into app.operator_grant (principal_id, granted_by_principal_id, reason)
                    select principal_id, 1, '점검 계정 시험' from app.workspace_membership
                     where workspace_id = (select workspace_id from app.workspace where kind = 'probe')`;

      const before = await appContents(owner);
      const probeStatuses = await readStatuses(server, probe, BigInt(business!.id));
      expect(changedTables(before, await appContents(owner))).toEqual([]);

      const customerStatuses = await readStatuses(server, customer, 21n);
      expect(changedTables(before, await appContents(owner))).toEqual(["bid_display_record", "firm_search_usage", "value_split_assignment"]);
      // 응답이 다른 것은 운영자만 보는 읽기뿐이다. 나머지는 고객이 여는 화면과 같은 답을 받아야 화면의 속도를 잴 수 있다.
      const different = READS.filter(({ operationId }) => probeStatuses[operationId] !== customerStatuses[operationId]);
      expect(different.map(({ operationId }) => probeStatuses[operationId])).toEqual(different.map(() => 403));
      expect(different.filter(({ openApiPath }) => !openApiPath.includes("/operator/")).map(({ operationId }) => operationId)).toEqual(OPERATOR_ONLY_MINE);

      // 주소는 모두가 쓰지만 조건 하나가 운영자 권한을 묻는 두 읽기다.
      const operatorSession = sessionV1Operations.getCurrentSession.buildPath({ path: undefined, query: { include: "operator" } });
      const browsedFirm = myBidBoardV1Operations.getMyBidBoard.buildPath({ path: undefined, query: { firm: "501" } });
      expect((await read(server, probe, operatorSession)).body).toMatchObject({ state: "active", operator: false });
      expect((await read(server, customer, operatorSession)).body).toMatchObject({ state: "active", operator: true });
      expect((await read(server, probe, browsedFirm)).status).toBe(403);
      expect((await read(server, customer, browsedFirm)).status).toBe(200);

      // 이용권 안내가 아니라 값 화면이 열리고, 값 칸은 모두 계산 전이다. 고객의 같은 칸에는 값이 있다.
      const cellStates = async (cookie: string, businessId: bigint) => {
        const response = await read(server, cookie, pathOf(operationOf("getMyNoticeValues"), sampleContext(businessId)));
        const { rows } = response.body as { rows: { businesses: { cell: { state: string } }[] }[] };
        return [...new Set(rows.flatMap((row) => row.businesses.map(({ cell }) => cell.state)))];
      };
      expect(await cellStates(probe, BigInt(business!.id))).toEqual(["not-computed"]);
      expect(await cellStates(customer, 21n)).toContain("value");
    });
  }, 180_000);

  test("점검 계정이 정한 꼴이 아니면 세션을 내주지 않는다", async () => {
    await withServer(async ({ owner, requestSession }) => {
      const status = async () => (await requestSession()).status;
      expect(await status()).toBe(409);

      await createProbeAccount(owner);
      expect(await status()).toBe(204);

      const probeWorkspace = "(select workspace_id from app.workspace where kind = 'probe')";
      const probePrincipal = `(select principal_id from app.principal_default_workspace where workspace_id = ${probeWorkspace})`;
      const broken = [
        ["고객이 함께 들어 있다", `insert into app.workspace_membership (workspace_id, principal_id, role) values (${probeWorkspace}, 1, 'owner')`,
          `delete from app.workspace_membership where workspace_id = ${probeWorkspace} and principal_id = 1`],
        ["기본 계정이 고객 계정이다", `update app.principal_default_workspace set workspace_id = 1 where principal_id = ${probePrincipal}`,
          "update app.principal_default_workspace set workspace_id = (select workspace_id from app.workspace where kind = 'probe') where principal_id <> 1"],
        ["운영자 권한이 있다", `insert into app.operator_grant (principal_id, granted_by_principal_id, reason) values (${probePrincipal}, 1, '점검 계정 시험')`,
          `delete from app.operator_grant where principal_id = ${probePrincipal}`],
        ["이용권이 있다", `update app.account_pass set workspace_id = ${probeWorkspace} where workspace_id = 1`,
          `update app.account_pass set workspace_id = 1 where workspace_id = ${probeWorkspace}`],
        ["Google 계정이 이어져 있다", `insert into app.auth_account (id, "accountId", "providerId", "userId", "createdAt", "updatedAt")
            select 'probe-google', 'probe-google', 'google', id, now(), now() from app.auth_user where id = 'speed-probe'`,
          "delete from app.auth_account where id = 'probe-google'"],
      ] as const;
      for (const [reason, breakIt, restore] of broken) {
        await rewrite(owner, breakIt);
        expect([reason, await status()]).toEqual([reason, 409]);
        await rewrite(owner, restore);
        expect([reason, await status()]).toEqual([reason, 204]);
      }
    });
  }, 180_000);
});

describe("값이 실린 고객 응답", () => {
  test("같은 공고의 번호를 나눠 받은 다른 고객과 번호의 순서, 배정 규칙의 버전이 드러나지 않는다", async () => {
    await withServer(async ({ server, owner, customer }) => {
      // 첫 사업장(업체 501)을 다른 고객의 것으로 바꾼다. 투찰이 가장 많아 첫 번호를 받고, 나머지는 그 업체의 목록에서 값을 받는다.
      await rewrite(owner, "update app.registered_business set workspace_id = 3 where registered_business_id = 21");
      for (const operationId of ["getMyBidBoard", "getMyNoticeValues", "listMyNoticeValueStates", "getMyAuctionBidValues", "getMyBusinessBidValue", "getMyHome", "getMyPanelNotice"]) {
        const { status, text } = await read(server, customer, pathOf(operationOf(operationId), sampleContext(22n)));
        const told = [`"501"`, NUMBERS[0]!, "split-", "equence", "assigned", "asisSupplier"].filter((word) => text.includes(word));
        expect([operationId, status, told]).toEqual([operationId, 200, []]);
      }
      // 이 고객의 값이 다른 고객 업체의 목록에서 나온 공고가 실제로 있어야 위의 확인에 뜻이 있다.
      const [shared] = await owner<{ notices: number }[]>`
        select count(distinct mine.auction_attempt_id)::integer as notices
          from app.value_split_assignment mine
          join app.value_split_assignment other on other.auction_attempt_id = mine.auction_attempt_id and other.workspace_id = 3
         where mine.workspace_id = 1 and mine.basis_supplier_party_id = 501 and mine.assignment_sequence > 1`;
      expect(shared!.notices).toBeGreaterThan(0);
    });
  }, 180_000);
});
