// docker PostgreSQL이 필요한 통합 테스트다. `own-bid.fixture.ts`의 업체 둘(7701·7703)을 두 계정에 등록해, 옛 스위치 옮기기 마이그레이션,
// 학습 업체 정하기, 번호의 연결 계정 정하기·바꾸기·취소를 API 역할의 실제 transaction으로 확인한다(ADR 0089 결정 3·4·8, ADR 0148 결정 4).
import { readFileSync } from "node:fs";
import { describe, expect, test } from "bun:test";
import { fixedClock, Temporal } from "@eatbid/domain";
import { drizzle } from "drizzle-orm/postgres-js";

import { DrizzleAccountRepository, type AccountDatabase } from "../modules/account/infrastructure/drizzle/drizzle-account-repository";
import { DrizzleRegisteredBusinessReader } from "../modules/account/infrastructure/drizzle/drizzle-registered-business-reader";
import { AccountLearnedFirmReader } from "../modules/procurement/application/account-learned-firm";
import { AdministerNumberLink, NumberLinkTargetNotFound, type NumberLinkOutcome, type NumberLinkSituation } from "../modules/procurement/application/administer-number-link";
import { DesignateLearnedFirm } from "../modules/procurement/application/designate-learned-firm";
import { DrizzleLearnedPickDesignationStore } from "../modules/procurement/infrastructure/drizzle/drizzle-learned-pick-designation-store";
import { DrizzleNumberLinkStore } from "../modules/procurement/infrastructure/drizzle/drizzle-number-link-store";
import { DrizzleNumberGroupReader } from "../modules/procurement/shared/value-split/infrastructure/drizzle/drizzle-number-group-reader";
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

/** 계정마다 묶음의 앞뒤다. */
const holdsOf = (situation: NumberLinkSituation) => situation.effects.map((effect) => [effect.workspaceId, effect.holdsBefore, effect.holdsAfter]);

describe("학습 지정과 연결 계정 PostgreSQL 저장", () => {
  test("옛 스위치를 지정으로 옮기고, 번호의 연결 계정을 정하고 바꾸고 물러도 등록과 학습 업체는 그대로다", async () => {
    await numberLinkDatabase.withDatabase(async ({ api, owner }) => {
      const runner = new EffectRunner();
      const database = drizzle({ client: api });
      const account = new DrizzleAccountRepository(database as unknown as AccountDatabase);
      const userA = await account.initializeAccount({ subject: "issue399-user-a", workspaceName: "고객 1" });
      const userB = await account.initializeAccount({ subject: "issue399-user-b", workspaceName: "고객 5" });
      const userAId = userA.workspace.workspaceId;
      const userBId = userB.workspace.workspaceId;
      // 기본 묶음은 이용권이 있는 계정에서 고르므로 두 계정 모두 이용권을 둔다.
      await owner`
        insert into app.account_pass (workspace_id, starts_at, ends_at, reason, created_by_principal_id, created_at)
        select workspace_id, '2026-12-01T00:00:00Z', '2027-01-01T00:00:00Z', 'pilot', ${userA.principalId}, '2026-12-01T00:00:00Z'
          from app.workspace where workspace_id in (${userAId}, ${userBId})`;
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
      const accounts = new AccountLearnedFirmReader(new DrizzleRegisteredBusinessReader(), designations);
      const today = Temporal.Instant.from("2026-12-09T05:00:00Z");
      const administer = (at: Temporal.Instant) => new AdministerNumberLink(unitOfWork, links, new DrizzleNumberGroupReader(), fixedClock(at));
      const designate = new DesignateLearnedFirm(unitOfWork, accounts, designations, fixedClock(today));
      const learnedFirms = async () => Promise.all([userAId, userBId].map(async (workspaceId) =>
        (await unitOfWork.run((transaction) => accounts.readForValues(transaction, workspaceId))).learnedFirm));

      // 값 판정은 번호 연결을 보지 않는다(#473): 같은 번호를 늦게 등록한 사용자 B 계정도 해들 값을 받는다. 아래에서 번호를 옮기는 동안 이 답은 바뀌지 않는다.
      const untouched = [{ supplierPartyId: HAEDEUL, source: "designated" }, { supplierPartyId: HAEDEUL, source: "first-business" }] as const;
      expect(await learnedFirms()).toEqual([...untouched]);
      expect(await runner.run(designate.designate({
        workspaceId: userBId, supplierPartyId: YEOUBI, actorPrincipalId: userB.principalId,
      }))).toEqual({ kind: "rejected", rejection: { reason: "firm-not-registered" } });
      // 같은 업체를 다시 정하면 새 줄을 쓰지 않는다.
      const same = await runner.run(designate.designate({
        workspaceId: userAId, supplierPartyId: HAEDEUL, actorPrincipalId: userA.principalId,
      }));
      expect(same.kind === "designated" && same.designation.cause).toBe("switch-migration");

      // 미리 보기는 쓰지 않고, 해들 번호가 사용자 A의 묶음에서 사용자 B의 묶음으로 옮겨 간다고 돌려준다.
      const haedeulTo = (workspaceId: bigint) => ({ registeredBusinessId: late.business.registeredBusinessId, workspaceId });
      const actorPrincipalId = userA.principalId;
      const preview = await runner.run(administer(today).preview(haedeulTo(userBId)));
      expect(preview.currentDecision).toBeNull();
      expect(preview.effects.map((effect) => effect.firm?.supplierPartyId)).toEqual([HAEDEUL, HAEDEUL]);
      expect(holdsOf(preview)).toEqual([[userAId, true, false], [userBId, false, true]]);
      expect(await owner`select 1 from app.business_number_link`).toHaveLength(0);

      // 연결: 결정 줄만 남는다. 등록도 학습 지정도 닫지 않는다.
      const first = linked(await runner.run(administer(today).link({ ...haedeulTo(userBId), actorPrincipalId })));
      expect(first.situation.effects).toEqual(preview.effects);
      expect(await learnedFirms()).toEqual([...untouched]);
      expect(await owner`select 1 from app.registered_business where revoked_at is null`).toHaveLength(3);
      expect(await owner`select 1 from app.learned_pick_designation where ended_at is not null`).toHaveLength(0);

      // 정해진 번호에 다시 정하기는 거절, 같은 계정으로 바꾸기도 거절이다.
      expect(await runner.run(administer(today).link({ ...haedeulTo(userAId), actorPrincipalId })))
        .toEqual({ kind: "rejected", rejection: { reason: "already-decided", decidedWorkspaceId: userBId } });
      expect(await runner.run(administer(today).relink({ ...haedeulTo(userBId), actorPrincipalId })))
        .toEqual({ kind: "rejected", rejection: { reason: "already-linked-here" } });

      // 오늘 안 취소: 결정은 남고 취소 시각이 찍히며, 기본 규칙대로 먼저 등록한 사용자 A의 묶음으로 돌아온다.
      const cancelled = linked(await runner.run(administer(today.add({ hours: 1 })).cancel({
        businessNumberLinkId: first.decision.businessNumberLinkId, actorPrincipalId,
      })));
      expect(cancelled.kind).toBe("cancelled");
      expect(cancelled.situation.currentDecision).toBeNull();
      expect(holdsOf(cancelled.situation)).toEqual([[userAId, false, true], [userBId, true, false]]);
      expect(await runner.run(administer(today.add({ hours: 2 })).cancel({
        businessNumberLinkId: first.decision.businessNumberLinkId, actorPrincipalId,
      }))).toEqual({ kind: "rejected", rejection: { reason: "already-cancelled" } });

      // 다시 정한 결정은 다음 날(KST)이면 무르지 못하고, 바꾸기로 새 결정을 남긴다. 그 뒤 앞 결정은 가장 나중 줄이 아니다.
      const second = linked(await runner.run(administer(today).link({ ...haedeulTo(userBId), actorPrincipalId })));
      const tomorrow = Temporal.Instant.from("2026-12-09T15:00:00Z");
      expect(await runner.run(administer(tomorrow).cancel({
        businessNumberLinkId: second.decision.businessNumberLinkId, actorPrincipalId,
      }))).toEqual({ kind: "rejected", rejection: { reason: "past-deadline", deadline: tomorrow } });
      const back = linked(await runner.run(administer(tomorrow).relink({ ...haedeulTo(userAId), actorPrincipalId })));
      expect(back.decision).toMatchObject({ cause: "relink", workspaceId: userAId });
      expect(await runner.run(administer(tomorrow).cancel({
        businessNumberLinkId: second.decision.businessNumberLinkId, actorPrincipalId,
      }))).toEqual({ kind: "rejected", rejection: { reason: "not-latest" } });
      expect(await learnedFirms()).toEqual([...untouched]);

      // 등록한 계정이 하나뿐인 번호(여우비)도, 그 번호를 등록하지 않은 계정(사용자 B)의 묶음으로 옮길 수 있다.
      const [onlyA] = await owner<{ id: string }[]>`
        select registered_business_id::text as id from app.registered_business where business_number = ${conflictedBusinessNumber}`;
      const alone = { registeredBusinessId: BigInt(onlyA!.id), workspaceId: userBId };
      expect(await runner.run(administer(today).relink({ ...alone, actorPrincipalId }))).toEqual({ kind: "rejected", rejection: { reason: "not-decided" } });
      const moved = linked(await runner.run(administer(today).link({ ...alone, actorPrincipalId })));
      expect(moved.situation.effects.map((effect) => ({
        workspaceId: effect.workspaceId, name: effect.workspaceName, registered: effect.registeredBusinessId, after: effect.holdsAfter,
      }))).toEqual([
        { workspaceId: userAId, name: "고객 1", registered: alone.registeredBusinessId, after: false },
        { workspaceId: userBId, name: "고객 5", registered: null, after: true },
      ]);

      // 없는 계정으로는 옮기지 않고 결정도 남기지 않는다.
      const decisions = await owner`select 1 from app.business_number_link`;
      const missing = await runner.run(administer(today).relink({ ...alone, workspaceId: 999_999n, actorPrincipalId })).then(() => null, (error: unknown) => error);
      expect(missing).toBeInstanceOf(NumberLinkTargetNotFound);
      expect(await owner`select 1 from app.business_number_link`).toHaveLength(decisions.length);

      // 연결 계정이 사용자 A여도 사용자 B 계정에 해들을 지정할 수 있다(#473).
      const userBDesignation = await runner.run(designate.designate({
        workspaceId: userBId, supplierPartyId: HAEDEUL, actorPrincipalId: userB.principalId,
      }));
      expect(userBDesignation.kind === "designated" && userBDesignation.designation.cause).toBe("operator");

      // 학습 업체를 바꾸면 앞 지정을 닫고 새 줄 하나만 지금 지정으로 남는다.
      const changed = await runner.run(designate.designate({
        workspaceId: userAId, supplierPartyId: YEOUBI, actorPrincipalId: userB.principalId,
      }));
      expect(changed.kind).toBe("designated");
      const history = await owner<{ firm: string; current: boolean; ended_by: string | null; ended_by_link: string | null }[]>`
        select supplier_party_id::text as firm, ended_at is null as current, ended_by_principal_id::text as ended_by,
               ended_by_business_number_link_id::text as ended_by_link
          from app.learned_pick_designation where workspace_id = ${userAId} order by learned_pick_designation_id`;
      expect([...history]).toEqual([
        { firm: HAEDEUL.toString(), current: false, ended_by: userB.principalId.toString(), ended_by_link: null },
        { firm: YEOUBI.toString(), current: true, ended_by: null, ended_by_link: null },
      ]);
    });
    await numberLinkDatabase.expectOwnedContainersCleanedUp();
  }, 240_000);
});
