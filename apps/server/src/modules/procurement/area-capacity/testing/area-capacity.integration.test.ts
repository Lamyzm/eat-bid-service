// docker PostgreSQL이 필요한 통합 시험이다. 여기서만 확인되는 것은 API 역할의 실제 transaction이다 — 자리로 세지 않는 코드 거절, 기본값과 같은 수는 기록하지
// 않기, 지역마다 앞 값을 이은 기록, 처음 정하는 지역에 동시에 들어온 두 요청(ADR 0146 결정 6).
import { describe, expect, test } from "bun:test";
import { drizzle } from "drizzle-orm/postgres-js";
import { Effect } from "effect";
import { maxAreaCapacity } from "@eatbid/contracts";
import { fixedClock, Temporal } from "@eatbid/domain";

import { disposableDatabase } from "../../../../../fixtures/disposable-database.fixture";
import { createUnitOfWork } from "../../../../platform/database/unit-of-work";
import { AdministerAreaCapacities, AreaCapacityTargetNotFound } from "../application/administer-area-capacities";
import { DrizzleAreaCapacityStore } from "../infrastructure/drizzle/drizzle-area-capacity-store";

const NORTH = 4901n;
const SOUTH = 4902n;
/** 참가제한지역이 아닌 체계의 같은 코드 글자다. 이 번호로 받을 수를 정하면 안 된다(AGENTS 6). */
const OTHER_SCHEME = 4911n;
/** 시군구로 나누는 시도의 `전체`다. 고객 사업장이 여기에 세어지지 않으므로 받을 수도 정할 수 없다(결정 7). */
const DIVIDED_WHOLE = 4903n;
/** 시도 하나가 한 자리인 부산의 구다. 부산의 받을 수는 `전체`에만 정한다. */
const BUSAN_GU = 4904n;

const areaDatabase = disposableDatabase({
  task: "issue1445-area-capacity",
  migrationApplyCount: 1,
  seed: async (owner) => {
    await owner.unsafe(`
      insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy)
      overriding system value values (4900, 'eat:eligibility-area', 'eat', 'immutable', 'open'),
                                     (4910, 'eat:auction-location-sido', 'eat', 'immutable', 'open');
      insert into core.code_value (code_value_id, code_scheme_id, code)
      overriding system value values (${NORTH}, 4900, '15653'), (${SOUTH}, 4900, '02000'), (${DIVIDED_WHOLE}, 4900, '15000'), (${BUSAN_GU}, 4900, '02100'),
                                     (${OTHER_SCHEME}, 4910, '15653');
    `);
  },
});

const at = "2026-12-25T04:00:00Z";
const run = <A, E>(effect: Effect.Effect<A, E>) => Effect.runPromise(effect);

describe("지역마다 받을 고객 사업장 수 PostgreSQL 저장", () => {
  test("정한 지역만 코드 순으로 주고, 지금 쓰는 수와 같은 요청은 기록하지 않으며, 다른 체계의 코드와 자리로 세지 않는 지역은 거절한다", async () => {
    await areaDatabase.withDatabase(async ({ api, owner }) => {
      const database = drizzle({ client: api });
      const unitOfWork = createUnitOfWork({ transaction: (work) => database.transaction((transaction) => work(transaction)) });
      const administer = new AdministerAreaCapacities(
        unitOfWork, unitOfWork, new DrizzleAreaCapacityStore(), fixedClock(Temporal.Instant.from(at)),
      );
      const [principal] = await owner<{ id: string }[]>`insert into app.principal default values returning principal_id::text as id`;
      const actorPrincipalId = BigInt(principal!.id);
      const set = (codeValueId: bigint, capacity: number) => administer.set({ codeValueId, capacity, actorPrincipalId });
      const brief = (view: Awaited<ReturnType<typeof list>>) => ({
        items: view.items.map((item) => [item.area.code, item.capacity]),
        changes: view.changes.map((change) => [change.area.code, change.previousCapacity, change.capacity]),
      });
      const list = () => run(administer.list());

      expect(await list()).toMatchObject({ defaultCapacity: 5, items: [], changes: [] });
      // 정한 적이 없는 지역은 이미 기본값 5를 쓴다. 5를 저장해도 바뀌는 것이 없다.
      expect(brief(await run(set(NORTH, 5)))).toEqual({ items: [], changes: [] });

      await run(set(NORTH, 7));
      await run(set(SOUTH, 3));
      await run(set(NORTH, 7));
      // 정했던 지역을 기본값과 같은 수로 되돌리는 것은 바뀐 것이라 남긴다.
      const last = await run(set(NORTH, 5));
      expect(brief(last)).toEqual({
        items: [["02000", 3], ["15653", 5]],
        changes: [["15653", 7, 5], ["02000", null, 3], ["15653", null, 7]],
      });
      expect(last.changes[0]).toMatchObject({ changedAt: Temporal.Instant.from(at), actorPrincipalId });
      expect(last.items[0]!.area).toEqual({ codeValueId: SOUTH, code: "02000", scheme: "eat:eligibility-area", label: null });
      expect(await list()).toEqual(last);

      for (const codeValueId of [OTHER_SCHEME, DIVIDED_WHOLE, BUSAN_GU, 999_999n]) {
        expect(await run(Effect.flip(set(codeValueId, 9)))).toBeInstanceOf(AreaCapacityTargetNotFound);
      }
      expect(await list()).toEqual(last);
    });
    await areaDatabase.expectOwnedContainersCleanedUp();
  }, 120_000);

  // 계약의 상한과 DB check가 같은 수를 따로 적는다. 한쪽만 바꾸면 여기서 드러난다.
  test("계약이 정한 가장 큰 수는 저장되고 하나 더 큰 수는 DB가 거절한다", async () => {
    await areaDatabase.withDatabase(async ({ api, owner }) => {
      const database = drizzle({ client: api });
      const unitOfWork = createUnitOfWork({ transaction: (work) => database.transaction((transaction) => work(transaction)) });
      const administer = new AdministerAreaCapacities(
        unitOfWork, unitOfWork, new DrizzleAreaCapacityStore(), fixedClock(Temporal.Instant.from(at)),
      );
      const [principal] = await owner<{ id: string }[]>`insert into app.principal default values returning principal_id::text as id`;
      const set = (capacity: number) => run(administer.set({ codeValueId: NORTH, capacity, actorPrincipalId: BigInt(principal!.id) }));
      expect((await set(maxAreaCapacity)).items.map((item) => item.capacity)).toEqual([maxAreaCapacity]);
      expect(await set(maxAreaCapacity + 1).then(() => "saved", () => "refused")).toBe("refused");
    });
    await areaDatabase.expectOwnedContainersCleanedUp();
  }, 120_000);

  test("처음 정하는 지역에 같은 수를 두 번 동시에 저장해도 기록은 한 줄이다", async () => {
    await areaDatabase.withDatabase(async ({ api, owner }) => {
      const database = drizzle({ client: api });
      const unitOfWork = createUnitOfWork({ transaction: (work) => database.transaction((transaction) => work(transaction)) });
      const administer = new AdministerAreaCapacities(
        unitOfWork, unitOfWork, new DrizzleAreaCapacityStore(), fixedClock(Temporal.Instant.from(at)),
      );
      const [principal] = await owner<{ id: string }[]>`insert into app.principal default values returning principal_id::text as id`;
      const set = () => run(administer.set({ codeValueId: NORTH, capacity: 8, actorPrincipalId: BigInt(principal!.id) }));
      await Promise.all([set(), set(), set(), set()]);
      expect(await owner`select capacity from app.eligibility_area_capacity_change`).toHaveLength(1);
    });
    await areaDatabase.expectOwnedContainersCleanedUp();
  }, 120_000);
});
