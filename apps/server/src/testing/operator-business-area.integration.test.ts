// docker PostgreSQL이 필요한 통합 테스트다. `own-bid.fixture.ts`의 명단 위에 참가제한지역 코드만 얹는다(#482).
// 여기서만 확인되는 것은 API 역할의 실제 transaction이다 — 운영자 지역 통째 교체와 지우기, 다른 체계 코드 거절, 남의 고객 사업장 거절,
// 그리고 모든 고객을 가로질러 "지역 모름"을 넣을 공고 목록과 같은 규칙으로 세는지.
import { describe, expect, test } from "bun:test";
import { fixedClock, Temporal } from "@eatbid/domain";
import { drizzle } from "drizzle-orm/postgres-js";
import type postgres from "postgres";

import { DrizzleAccountRepository, type AccountDatabase } from "../modules/account/infrastructure/drizzle/drizzle-account-repository";
import {
  AdministerBusinessAreas,
  BusinessAreaTargetNotFound,
  NotEligibilityArea,
} from "../modules/procurement/application/administer-business-areas";
import { DrizzleBusinessAreaReader } from "../modules/procurement/infrastructure/drizzle/drizzle-business-area-reader";
import { DrizzleBusinessAreaStore } from "../modules/procurement/infrastructure/drizzle/drizzle-business-area-store";
import { createUnitOfWork } from "../platform/database/unit-of-work";
import { EffectRunner } from "../platform/effect/effect-runner";
import { disposableDatabase } from "../../fixtures/disposable-database.fixture";
import {
  conflictedBusinessNumber,
  myBusinessNumber,
  seedOwnBid,
  unobservedBusinessNumber,
} from "../../fixtures/own-bid.fixture";

const KIMHAE = 4901n;
const BUSAN = 4903n;
/** 참가제한지역이 아닌 체계의 같은 코드 글자다. 운영자 지역으로 저장되면 안 된다(AGENTS 6). */
const OTHER_SCHEME_CODE = 4911n;

/** 가나식품(7701)이 넣은 회차의 최신 개정본은 김해시 제한이다. 픽스처의 개찰은 모두 2026-09다. */
async function placeAreas(owner: ReturnType<typeof postgres>): Promise<void> {
  await owner.unsafe(`
    insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy)
    overriding system value values (4900, 'eat:eligibility-area', 'eat', 'immutable', 'open'),
                                   (4910, 'eat:auction-location-sido', 'eat', 'immutable', 'open');
    insert into core.code_value (code_value_id, code_scheme_id, code)
    overriding system value values (${KIMHAE}, 4900, '15653'), (${BUSAN}, 4900, '02000'), (${OTHER_SCHEME_CODE}, 4910, '15653');
    insert into core.code_label_observation (code_value_id, label, language, observed_at, observation_id)
    values (${KIMHAE}, '경남/김해시', 'und', '2026-09-05T00:00:00Z', 6101),
           (${BUSAN}, '부산/전체', 'und', '2026-09-05T00:00:00Z', 6101);
    insert into core.auction_revision_code_value (auction_revision_id, code_value_id, role)
    values (9111, ${KIMHAE}, 'eligibility_area'), (9104, ${KIMHAE}, 'eligibility_area');
  `);
}

const areaDatabase = disposableDatabase({
  task: "issue482-operator-business-area",
  migrationApplyCount: 1,
  seed: (owner) => seedOwnBid(owner, { beforeActivation: placeAreas }),
});

const kimhae = { codeValueId: KIMHAE, code: "15653", scheme: "eat:eligibility-area", label: "경남/김해시" };
const busan = { codeValueId: BUSAN, code: "02000", scheme: "eat:eligibility-area", label: "부산/전체" };

async function failure(effect: Promise<unknown>): Promise<unknown> {
  return await effect.then(() => null, (error: unknown) => error);
}

describe("운영자 사업장 지역 PostgreSQL 저장(#482)", () => {
  test("지역 모르는 사업장을 모든 고객에서 세고, 운영자가 정하면 목록에서 빠지며, 다른 체계·남의 사업장은 쓰지 않는다", async () => {
    await areaDatabase.withDatabase(async ({ api, owner }) => {
      const database = drizzle({ client: api }) as unknown as AccountDatabase;
      const accounts = new DrizzleAccountRepository(database);
      const first = await accounts.initializeAccount({ subject: "issue482-first", workspaceName: "고객 가" });
      const second = await accounts.initializeAccount({ subject: "issue482-second", workspaceName: "고객 나" });
      const register = async (workspace: typeof first, businessNumber: string, at: string) => {
        const [row] = await owner<{ registered_business_id: string }[]>`
          insert into app.registered_business (workspace_id, business_number, registered_by_principal_id, registered_at)
          values (${workspace.workspace.workspaceId.toString()}, ${businessNumber}, ${workspace.principalId.toString()}, ${at})
          returning registered_business_id`;
        return BigInt(row!.registered_business_id);
      };
      const mine = await register(first, myBusinessNumber, "2026-12-01T00:00:00Z");
      const newcomer = await register(first, unobservedBusinessNumber, "2026-12-03T00:00:00Z");
      const quietLinked = await register(second, conflictedBusinessNumber, "2026-12-02T00:00:00Z");

      const unitOfWork = createUnitOfWork({
        transaction: (work) => (database as unknown as ReturnType<typeof drizzle>).transaction((transaction) => work(transaction)),
      });
      const administer = new AdministerBusinessAreas(
        unitOfWork,
        new DrizzleBusinessAreaStore(),
        new DrizzleBusinessAreaReader(database),
        fixedClock(Temporal.Instant.from("2026-12-09T05:00:00Z")),
      );
      const runner = new EffectRunner();
      const unsetIds = async () => (await runner.run(administer.listUnset(200))).items.map((item) => item.registeredBusinessId);

      // 지난 12달 투찰이 있는 사업장은 빠지고, 오래 기다린 줄(등록 이른 순)이 먼저다. 업체에 이어졌어도 지난 투찰이 없으면(7703) 할 일이고, 명단에 없는 번호도 사업장으로 받는다.
      const before = await runner.run(administer.listUnset(200));
      expect(before.items.map((item) => [item.registeredBusinessId, item.workspaceId, item.supplier, item.label]))
        .toEqual([
          [quietLinked, second.workspace.workspaceId, "linked", null],
          [newcomer, first.workspace.workspaceId, "unobserved", null],
        ]);
      expect(before.truncated).toBe(false);
      expect((await runner.run(administer.listUnset(1))).truncated).toBe(true);
      // 할 일 묶음은 넘긴 계정의 사업장만 보고, 쪽과 상관없이 전체 수를 준다(#701).
      const asOf = Temporal.Instant.from("2026-12-09T05:00:00Z");
      const scoped = await administer.unsetForTasks({ workspaceIds: [second.workspace.workspaceId], asOf, page: { offset: 0, limit: 50 } });
      expect([scoped.count, scoped.rows.map((row) => row.registeredBusinessId)]).toEqual([1, [quietLinked]]);
      const paged = await administer.unsetForTasks({
        workspaceIds: [first.workspace.workspaceId, second.workspace.workspaceId],
        asOf,
        page: { offset: 1, limit: 1 },
      });
      expect([paged.count, paged.rows.map((row) => row.registeredBusinessId)]).toEqual([2, [newcomer]]);
      expect((await administer.unsetForTasks({ workspaceIds: [], asOf, page: { offset: 0, limit: 50 } })).count).toBe(0);

      // 처음 들어오는 업체에 운영자가 김해시를 정하면 넣을 공고 목록과 같은 출처(`operator`)로 읽히고 할 일에서 빠진다.
      const saved = await runner.run(administer.set({
        workspaceId: first.workspace.workspaceId,
        registeredBusinessId: newcomer,
        codeValueIds: [KIMHAE, KIMHAE],
        actorPrincipalId: first.principalId,
      }));
      expect(saved.businesses).toEqual([
        { registeredBusinessId: mine, source: "past-bids", areas: [kimhae] },
        { registeredBusinessId: newcomer, source: "operator", areas: [kimhae] },
      ]);
      expect(await unsetIds()).toEqual([quietLinked]);

      // 통째로 바꾼다 — 옛 김해시 줄이 남지 않는다.
      const replaced = await runner.run(administer.set({
        workspaceId: first.workspace.workspaceId,
        registeredBusinessId: newcomer,
        codeValueIds: [BUSAN],
        actorPrincipalId: first.principalId,
      }));
      expect(replaced.businesses[1]).toEqual({ registeredBusinessId: newcomer, source: "operator", areas: [busan] });

      // 다른 체계의 코드가 하나라도 섞이면 아무것도 쓰지 않는다.
      expect(await failure(runner.run(administer.set({
        workspaceId: first.workspace.workspaceId,
        registeredBusinessId: newcomer,
        codeValueIds: [KIMHAE, OTHER_SCHEME_CODE],
        actorPrincipalId: first.principalId,
      })))).toBeInstanceOf(NotEligibilityArea);
      expect((await runner.run(administer.get(first.workspace.workspaceId))).businesses[1]?.areas).toEqual([busan]);

      // 다른 고객의 사업장을 경로에 넣어도 바꾸지 않는다. 없는 고객은 404다.
      expect(await failure(runner.run(administer.set({
        workspaceId: first.workspace.workspaceId,
        registeredBusinessId: quietLinked,
        codeValueIds: [KIMHAE],
        actorPrincipalId: first.principalId,
      })))).toBeInstanceOf(BusinessAreaTargetNotFound);
      expect(await failure(runner.run(administer.get(999_999n)))).toBeInstanceOf(BusinessAreaTargetNotFound);

      // 빈 목록은 지우기다. 지난 투찰이 없는 사업장은 다시 할 일로 돌아온다. 정한 행위자가 남는다.
      const actors = await owner<{ set_by_principal_id: string }[]>`
        select set_by_principal_id::text from app.registered_business_eligibility_area where registered_business_id = ${newcomer.toString()}`;
      expect(actors.map((row) => row.set_by_principal_id)).toEqual([first.principalId.toString()]);
      await runner.run(administer.set({
        workspaceId: first.workspace.workspaceId,
        registeredBusinessId: newcomer,
        codeValueIds: [],
        actorPrincipalId: first.principalId,
      }));
      expect(await unsetIds()).toEqual([quietLinked, newcomer]);

      // 바꿀 때마다 더한 코드·뺀 코드가 이력 한 줄로 남는다(ADR 0094 결정 4). 같은 값으로 다시 저장하거나 거절된 저장은 줄을 남기지 않는다.
      await runner.run(administer.set({
        workspaceId: first.workspace.workspaceId,
        registeredBusinessId: newcomer,
        codeValueIds: [],
        actorPrincipalId: first.principalId,
      }));
      const history = await owner<{ added: string; removed: string; changed_by: string }[]>`
        select added_code_value_ids::text as added, removed_code_value_ids::text as removed, changed_by_principal_id::text as changed_by
          from app.registered_business_area_change
         where registered_business_id = ${newcomer.toString()}
         order by registered_business_area_change_id`;
      expect(history.map((row) => [row.added, row.removed])).toEqual([
        [`{${KIMHAE}}`, "{}"],
        [`{${BUSAN}}`, `{${KIMHAE}}`],
        ["{}", `{${BUSAN}}`],
      ]);
      expect(new Set(history.map((row) => row.changed_by))).toEqual(new Set([first.principalId.toString()]));
    });
  }, 240_000);
});
