// docker PostgreSQL이 필요한 통합 테스트다. `own-bid.fixture.ts`의 업체 둘(7701·7703)을 두 계정에 등록해, 옛 스위치 옮기기 마이그레이션과
// 학습 업체 정하기를 API 역할의 실제 transaction으로 확인한다(ADR 0089 결정 4·8).
import { readFileSync } from "node:fs";
import { describe, expect, test } from "bun:test";
import { fixedClock, Temporal } from "@eatbid/domain";
import { drizzle } from "drizzle-orm/postgres-js";

import { DrizzleAccountRepository, type AccountDatabase } from "../../../../modules/account/infrastructure/drizzle/drizzle-account-repository";
import { DrizzleRegisteredBusinessReader } from "../../../../modules/account/infrastructure/drizzle/drizzle-registered-business-reader";
import { AccountLearnedFirmReader } from "../../../../modules/procurement/application/account-learned-firm";
import { DesignateLearnedFirm } from "../../../../modules/procurement/application/designate-learned-firm";
import { DrizzleLearnedPickDesignationStore } from "../../../../modules/procurement/infrastructure/drizzle/drizzle-learned-pick-designation-store";
import { createUnitOfWork } from "../../../../platform/database/unit-of-work";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { disposableDatabase } from "../../../../../fixtures/disposable-database.fixture";
import { conflictedBusinessNumber, MY_SUPPLIER_PARTY_ID, myBusinessNumber, seedOwnBid } from "../../../../../fixtures/own-bid.fixture";

// 픽스처의 업체 둘이다. 앞의 것은 두 계정에 등록되고, 뒤의 것은 사용자 A 계정에만 있다.
const SHARED_FIRM = MY_SUPPLIER_PARTY_ID;
const ONLY_A_FIRM = 7703n;

const migrationFile = new URL(
  "../../../../../../../packages/db/drizzle/20261209060148_learned_pick_designation_and_number_link/migration.sql",
  import.meta.url,
);
/** 마이그레이션의 마지막 문장(옛 스위치 옮기기)이다. 스위치 줄을 심은 뒤 같은 문장을 다시 돌려 옮김을 본다. */
const carryOverStatement = readFileSync(migrationFile, "utf8").split("--> statement-breakpoint").at(-1)!;

const designationDatabase = disposableDatabase({
  task: "issue399-learned-firm",
  migrationApplyCount: 1,
  seed: seedOwnBid,
});

describe("학습 지정 PostgreSQL 저장", () => {
  test("옛 스위치를 지정으로 옮기고, 학습 업체를 바꾸면 앞 지정을 닫고 새 줄 하나만 남는다", async () => {
    await designationDatabase.withDatabase(async ({ api, owner }) => {
      const runner = new EffectRunner();
      const database = drizzle({ client: api });
      const account = new DrizzleAccountRepository(database as unknown as AccountDatabase);
      const userA = await account.initializeAccount({ subject: "issue399-user-a", workspaceName: "고객 1" });
      const userB = await account.initializeAccount({ subject: "issue399-user-b", workspaceName: "고객 5" });
      const userAId = userA.workspace.workspaceId;
      const userBId = userB.workspace.workspaceId;
      // 사용자 A는 자기만 가진 업체를 먼저, 함께 가진 업체를 나중에 등록했다. 사용자 B는 함께 가진 업체를 가장 늦게 등록했다.
      await account.registerBusiness({ workspaceId: userAId, principalId: userA.principalId, businessNumber: conflictedBusinessNumber });
      await account.registerBusiness({ workspaceId: userAId, principalId: userA.principalId, businessNumber: myBusinessNumber });
      await account.registerBusiness({ workspaceId: userBId, principalId: userB.principalId, businessNumber: myBusinessNumber });

      // 옛 스위치(사용자 A → 함께 가진 업체)를 심고 마이그레이션의 옮기기 문장을 돌린다. 켠 시각·켠 운영자를 그대로 잇는다.
      await owner`
        insert into app.learned_pick_enablement (workspace_id, supplier_party_id, enabled_at, enabled_by_principal_id)
        values (${userAId}, ${SHARED_FIRM}, '2026-12-06T01:00:00Z', ${userA.principalId})`;
      await owner.unsafe(carryOverStatement);
      const carried = await owner<{ supplier_party_id: string; cause: string; same_time: boolean; same_actor: boolean }[]>`
        select supplier_party_id::text, cause,
               designated_at = '2026-12-06T01:00:00Z'::timestamptz as same_time,
               designated_by_principal_id = ${userA.principalId} as same_actor
          from app.learned_pick_designation where workspace_id = ${userAId}`;
      expect(carried.map((row) => [row.supplier_party_id, row.cause, row.same_time, row.same_actor]))
        .toEqual([[SHARED_FIRM.toString(), "switch-migration", true, true]]);
      // 옛 줄은 그대로다. 값 판정을 바꾸는 배포까지 옛 경로가 읽는다.
      expect(await owner`select 1 from app.learned_pick_enablement where disabled_at is null`).toHaveLength(1);

      const unitOfWork = createUnitOfWork({ transaction: (work) => database.transaction((transaction) => work(transaction)) });
      const designations = new DrizzleLearnedPickDesignationStore();
      const accounts = new AccountLearnedFirmReader(new DrizzleRegisteredBusinessReader(), designations);
      const today = Temporal.Instant.from("2026-12-09T05:00:00Z");
      const designate = new DesignateLearnedFirm(unitOfWork, accounts, designations, fixedClock(today));
      const learnedFirms = async () => Promise.all([userAId, userBId].map(async (workspaceId) =>
        (await unitOfWork.run((transaction) => accounts.readDesignated(transaction, workspaceId))).learnedFirm));

      // 같은 번호를 늦게 등록한 사용자 B 계정도 그 업체가 학습 업체다(#473).
      expect(await learnedFirms()).toEqual([{ supplierPartyId: SHARED_FIRM, source: "designated" }, { supplierPartyId: SHARED_FIRM, source: "first-business" }]);
      expect(await runner.run(designate.designate({
        workspaceId: userBId, supplierPartyId: ONLY_A_FIRM, actorPrincipalId: userB.principalId,
      }))).toEqual({ kind: "rejected", rejection: { reason: "firm-not-registered" } });
      // 같은 업체를 다시 정하면 새 줄을 쓰지 않는다.
      const same = await runner.run(designate.designate({
        workspaceId: userAId, supplierPartyId: SHARED_FIRM, actorPrincipalId: userA.principalId,
      }));
      expect(same.kind === "designated" && same.designation.cause).toBe("switch-migration");

      // 사용자 A가 이미 지정한 업체도 사용자 B 계정에 지정할 수 있다(#473).
      const userBDesignation = await runner.run(designate.designate({
        workspaceId: userBId, supplierPartyId: SHARED_FIRM, actorPrincipalId: userB.principalId,
      }));
      expect(userBDesignation.kind === "designated" && userBDesignation.designation.cause).toBe("operator");

      // 학습 업체를 바꾸면 앞 지정을 닫고 새 줄 하나만 지금 지정으로 남는다.
      const changed = await runner.run(designate.designate({
        workspaceId: userAId, supplierPartyId: ONLY_A_FIRM, actorPrincipalId: userB.principalId,
      }));
      expect(changed.kind).toBe("designated");
      const history = await owner<{ firm: string; current: boolean; ended_by: string | null }[]>`
        select supplier_party_id::text as firm, ended_at is null as current, ended_by_principal_id::text as ended_by
          from app.learned_pick_designation where workspace_id = ${userAId} order by learned_pick_designation_id`;
      expect([...history]).toEqual([
        { firm: SHARED_FIRM.toString(), current: false, ended_by: userB.principalId.toString() },
        { firm: ONLY_A_FIRM.toString(), current: true, ended_by: null },
      ]);
    });
    await designationDatabase.expectOwnedContainersCleanedUp();
  }, 240_000);
});
