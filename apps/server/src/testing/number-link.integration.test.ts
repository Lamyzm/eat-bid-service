// docker PostgreSQL이 필요한 통합 테스트다. `own-bid.fixture.ts`의 업체 둘(7701·7703)을 두 계정에 등록해, 옛 스위치 옮기기 마이그레이션,
// 학습 업체 정하기, 같은 번호의 연결 계정 정하기·바꾸기·취소를 API 역할의 실제 transaction으로 확인한다(ADR 0089 결정 3·4·8).
import { readFileSync } from "node:fs";
import { describe, expect, test } from "bun:test";
import { fixedClock, Temporal } from "@eatbid/domain";
import { drizzle } from "drizzle-orm/postgres-js";

import { DrizzleAccountRepository, type AccountDatabase } from "../modules/account/infrastructure/drizzle/drizzle-account-repository";
import { DrizzleRegisteredBusinessReader } from "../modules/account/infrastructure/drizzle/drizzle-registered-business-reader";
import { AccountLearnedFirmReader } from "../modules/procurement/application/account-learned-firm";
import { AdministerNumberLink, type NumberLinkOutcome } from "../modules/procurement/application/administer-number-link";
import { DesignateLearnedFirm } from "../modules/procurement/application/designate-learned-firm";
import { DrizzleLearnedPickDesignationStore } from "../modules/procurement/infrastructure/drizzle/drizzle-learned-pick-designation-store";
import { DrizzleNumberLinkStore } from "../modules/procurement/infrastructure/drizzle/drizzle-number-link-store";
import { createUnitOfWork } from "../platform/database/unit-of-work";
import { EffectRunner } from "../platform/effect/effect-runner";
import { disposableDatabase } from "../../fixtures/disposable-database.fixture";
import { conflictedBusinessNumber, MY_SUPPLIER_PARTY_ID, myBusinessNumber, seedOwnBid } from "../../fixtures/own-bid.fixture";

// 픽스처의 업체 둘이다. 해들 자리(7701)는 두 계정에 등록되고, 여우비 자리(7703)는 사용자 A 계정에만 있다.
const HAEDEUL = MY_SUPPLIER_PARTY_ID;
const YEOUBI = 7703n;

const migrationFile = new URL(
  "../../../../packages/db/drizzle/20261209060148_learned_pick_designation_and_number_link/migration.sql",
  import.meta.url,
);
/** 마이그레이션의 마지막 문장(옛 스위치 옮기기)이다. 스위치 줄을 심은 뒤 같은 문장을 다시 돌려 옮김을 본다. */
const carryOverStatement = readFileSync(migrationFile, "utf8").split("--> statement-breakpoint").at(-1)!;

const numberLinkDatabase = disposableDatabase({
  task: "issue399-number-link",
  migrationApplyCount: 1,
  seed: seedOwnBid,
});

function linked(outcome: NumberLinkOutcome) {
  if (outcome.kind === "rejected") throw new Error(`거절됨: ${outcome.rejection.reason}`);
  return outcome;
}

describe("학습 지정과 연결 계정 PostgreSQL 저장", () => {
  test("옛 스위치를 지정으로 옮기고, 연결 계정이 바뀌면 지정 업체를 잃은 계정은 남은 첫 사업장으로, 취소하면 되살린다", async () => {
    await numberLinkDatabase.withDatabase(async ({ api, owner }) => {
      const runner = new EffectRunner();
      const database = drizzle({ client: api });
      const account = new DrizzleAccountRepository(database as unknown as AccountDatabase);
      const userA = await account.initializeAccount({ subject: "issue399-user-a", workspaceName: "고객 1" });
      const userB = await account.initializeAccount({ subject: "issue399-user-b", workspaceName: "고객 5" });
      const userAId = userA.workspace.workspaceId;
      const userBId = userB.workspace.workspaceId;
      // 사용자 A는 여우비를 먼저, 해들을 나중에 등록했다. 사용자 B는 해들을 가장 늦게 등록했다.
      await account.registerBusiness({ workspaceId: userAId, principalId: userA.principalId, businessNumber: conflictedBusinessNumber });
      await account.registerBusiness({ workspaceId: userAId, principalId: userA.principalId, businessNumber: myBusinessNumber });
      const late = await account.registerBusiness({
        workspaceId: userBId,
        principalId: userB.principalId,
        businessNumber: myBusinessNumber,
      });
      if (late.kind !== "registered") throw new Error("사용자 B 등록이 실패했다");

      // 옛 스위치(사용자 A → 해들)를 심고 마이그레이션의 옮기기 문장을 돌린다. 켠 시각·켠 운영자를 그대로 잇는다.
      await owner`
        insert into app.learned_pick_enablement (workspace_id, supplier_party_id, enabled_at, enabled_by_principal_id)
        values (${userAId}, ${HAEDEUL}, '2026-12-06T01:00:00Z', ${userA.principalId})`;
      await owner.unsafe(carryOverStatement);
      const carried = await owner<{ supplier_party_id: string; cause: string; same_time: boolean; same_actor: boolean }[]>`
        select supplier_party_id::text, cause,
               designated_at = '2026-12-06T01:00:00Z'::timestamptz as same_time,
               designated_by_principal_id = ${userA.principalId} as same_actor
          from app.learned_pick_designation where workspace_id = ${userAId}`;
      expect(carried.map((row) => [row.supplier_party_id, row.cause, row.same_time, row.same_actor]))
        .toEqual([[HAEDEUL.toString(), "switch-migration", true, true]]);
      // 옛 줄은 그대로다. 값 판정을 바꾸는 배포까지 옛 경로가 읽는다.
      expect(await owner`select 1 from app.learned_pick_enablement where disabled_at is null`).toHaveLength(1);

      const unitOfWork = createUnitOfWork({ transaction: (work) => database.transaction((transaction) => work(transaction)) });
      const links = new DrizzleNumberLinkStore();
      const designations = new DrizzleLearnedPickDesignationStore();
      const accounts = new AccountLearnedFirmReader(new DrizzleRegisteredBusinessReader(), links, designations);
      const today = Temporal.Instant.from("2026-12-09T05:00:00Z");
      const administer = (at: Temporal.Instant) =>
        new AdministerNumberLink(unitOfWork, links, designations, accounts, links, fixedClock(at));
      const designate = new DesignateLearnedFirm(unitOfWork, accounts, designations, fixedClock(today));
      const read = (workspaceId: bigint) => unitOfWork.run((transaction) => accounts.read(transaction, workspaceId));

      // 결정 전: 연결 계정 규칙으로는 먼저 등록한 사용자 A가 해들을 가진다.
      expect((await read(userAId)).learnedFirm).toEqual({ supplierPartyId: HAEDEUL, source: "designated" });
      // 값 판정은 번호 연결을 보지 않는다(#473): 같은 번호를 늦게 등록한 사용자 B 계정도 해들 값을 받는다.
      const forValues = (workspaceId: bigint) => unitOfWork.run((transaction) => accounts.readForValues(transaction, workspaceId));
      expect((await forValues(userAId)).learnedFirm).toEqual({ supplierPartyId: HAEDEUL, source: "designated" });
      expect((await forValues(userAId)).businesses.map((business) => business.holds)).toEqual([true, true]);
      expect((await forValues(userBId)).learnedFirm).toEqual({ supplierPartyId: HAEDEUL, source: "first-business" });
      expect(await runner.run(designate.designate({
        workspaceId: userBId, supplierPartyId: YEOUBI, actorPrincipalId: userB.principalId,
      }))).toEqual({ kind: "rejected", rejection: { reason: "firm-not-registered" } });
      // 같은 업체를 다시 정하면 새 줄을 쓰지 않는다.
      const same = await runner.run(designate.designate({
        workspaceId: userAId, supplierPartyId: HAEDEUL, actorPrincipalId: userA.principalId,
      }));
      expect(same.kind === "designated" && same.designation.cause).toBe("switch-migration");

      // 미리 보기는 쓰지 않고, 단추 위에 보일 일(사용자 A 해들 값이 멈추고 학습 업체가 여우비로)을 돌려준다.
      const preview = await runner.run(administer(today).preview(late.business.registeredBusinessId));
      expect(preview.currentDecision).toBeNull();
      expect(preview.effects.map((effect) => ({
        workspaceId: effect.workspaceId,
        firm: effect.firm?.supplierPartyId,
        holds: [effect.holdsBefore, effect.holdsAfter],
        learned: [effect.learnedFirmBefore?.supplierPartyId ?? null, effect.learnedFirmAfter?.supplierPartyId ?? null],
      }))).toEqual([
        { workspaceId: userAId, firm: HAEDEUL, holds: [true, false], learned: [HAEDEUL, YEOUBI] },
        { workspaceId: userBId, firm: HAEDEUL, holds: [false, true], learned: [null, HAEDEUL] },
      ]);
      expect(await owner`select 1 from app.business_number_link`).toHaveLength(0);

      // 연결: 결정 줄이 남고, 사용자 A 지정은 그 결정으로 닫혀 남은 첫 사업장(여우비)이 학습 업체가 된다. 등록은 지우지 않는다.
      const first = linked(await runner.run(administer(today).link({
        registeredBusinessId: late.business.registeredBusinessId, actorPrincipalId: userA.principalId,
      })));
      expect(first.situation.effects.map((effect) => effect.learnedFirmAfter?.supplierPartyId ?? null)).toEqual([YEOUBI, HAEDEUL]);
      expect((await read(userAId)).learnedFirm).toEqual({ supplierPartyId: YEOUBI, source: "first-business" });
      expect((await read(userBId)).learnedFirm).toEqual({ supplierPartyId: HAEDEUL, source: "first-business" });
      expect(await owner`select 1 from app.registered_business where revoked_at is null`).toHaveLength(3);
      expect(await owner`
        select 1 from app.learned_pick_designation
         where workspace_id = ${userAId} and ended_by_business_number_link_id = ${first.decision.businessNumberLinkId}`)
        .toHaveLength(1);

      // 정해진 번호에 다시 정하기는 거절, 같은 계정으로 바꾸기도 거절이다.
      const again = await runner.run(administer(today).link({
        registeredBusinessId: late.business.registeredBusinessId, actorPrincipalId: userA.principalId,
      }));
      expect(again).toEqual({ kind: "rejected", rejection: { reason: "already-decided", decidedWorkspaceId: userBId } });
      expect(await runner.run(administer(today).relink({
        registeredBusinessId: late.business.registeredBusinessId, actorPrincipalId: userA.principalId,
      }))).toEqual({ kind: "rejected", rejection: { reason: "already-linked-here" } });

      // 오늘 안 취소: 결정은 남고 취소 시각이 찍히며, 사용자 A 해들 지정이 새 줄로 되살아난다.
      const cancelled = linked(await runner.run(administer(today.add({ hours: 1 })).cancel({
        businessNumberLinkId: first.decision.businessNumberLinkId, actorPrincipalId: userA.principalId,
      })));
      expect(cancelled.kind).toBe("cancelled");
      expect(cancelled.situation.currentDecision).toBeNull();
      expect(cancelled.situation.effects.map((effect) => [effect.holdsBefore, effect.holdsAfter])).toEqual([[false, true], [true, false]]);
      const restored = await read(userAId);
      expect(restored.learnedFirm).toEqual({ supplierPartyId: HAEDEUL, source: "designated" });
      expect(restored.designation?.cause).toBe("link-cancelled");
      expect(await runner.run(administer(today.add({ hours: 2 })).cancel({
        businessNumberLinkId: first.decision.businessNumberLinkId, actorPrincipalId: userA.principalId,
      }))).toEqual({ kind: "rejected", rejection: { reason: "already-cancelled" } });

      // 다시 정한 결정은 다음 날(KST)이면 무르지 못하고, 바꾸기로 새 결정을 남긴다. 그 뒤 앞 결정은 가장 나중 줄이 아니다.
      const second = linked(await runner.run(administer(today).link({
        registeredBusinessId: late.business.registeredBusinessId, actorPrincipalId: userA.principalId,
      })));
      const tomorrow = Temporal.Instant.from("2026-12-09T15:00:00Z");
      expect(await runner.run(administer(tomorrow).cancel({
        businessNumberLinkId: second.decision.businessNumberLinkId, actorPrincipalId: userA.principalId,
      }))).toEqual({ kind: "rejected", rejection: { reason: "past-deadline", deadline: tomorrow } });
      const userARegistration = (await owner<{ id: string }[]>`
        select registered_business_id::text as id from app.registered_business
         where workspace_id = ${userAId} and business_number = ${myBusinessNumber}`)[0]!;
      const back = linked(await runner.run(administer(tomorrow).relink({
        registeredBusinessId: BigInt(userARegistration.id), actorPrincipalId: userA.principalId,
      })));
      expect(back.decision).toMatchObject({ cause: "relink", workspaceId: userAId });
      expect((await read(userAId)).learnedFirm?.supplierPartyId).toBe(YEOUBI);
      expect(await runner.run(administer(tomorrow).cancel({
        businessNumberLinkId: second.decision.businessNumberLinkId, actorPrincipalId: userA.principalId,
      }))).toEqual({ kind: "rejected", rejection: { reason: "not-latest" } });

      // 운영자는 사용자 A 학습 업체를 다시 해들로 정할 수 있다(연결 계정이 사용자 A로 돌아왔다).
      const redesignated = await runner.run(designate.designate({
        workspaceId: userAId, supplierPartyId: HAEDEUL, actorPrincipalId: userA.principalId,
      }));
      expect(redesignated.kind === "designated" && redesignated.designation.cause).toBe("operator");
      expect(await owner`select 1 from app.learned_pick_designation where workspace_id = ${userAId} and ended_at is null`)
        .toHaveLength(1);

      // 연결 계정이 사용자 A여도 사용자 B 계정에 해들을 지정할 수 있고, 두 계정 모두 해들 값을 받는다(#473).
      const userBDesignation = await runner.run(designate.designate({
        workspaceId: userBId, supplierPartyId: HAEDEUL, actorPrincipalId: userB.principalId,
      }));
      expect(userBDesignation.kind).toBe("designated");
      expect((await forValues(userBId)).learnedFirm).toEqual({ supplierPartyId: HAEDEUL, source: "designated" });
      expect((await forValues(userAId)).learnedFirm).toEqual({ supplierPartyId: HAEDEUL, source: "designated" });
    });
    await numberLinkDatabase.expectOwnedContainersCleanedUp();
  }, 240_000);
});
