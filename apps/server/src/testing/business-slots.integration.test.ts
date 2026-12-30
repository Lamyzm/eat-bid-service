// docker PostgreSQL이 필요한 통합 시험이다. 여기서만 확인되는 것은 API 역할의 실제 transaction이다 — 이용권과 칸 수가 함께 저장되는지, 한쪽이 실패하면
// 둘 다 남지 않는지, 칸을 넘은 등록이 등록 결과를 바꾸지 않고 사건 한 줄만 남기는지(ADR 0146 결정 2·3·4).
import { describe, expect, test } from "bun:test";
import { drizzle } from "drizzle-orm/postgres-js";
import { Effect } from "effect";
import { maxRegisteredBusinesses } from "@eatbid/contracts";
import { fixedClock, Temporal } from "@eatbid/domain";

import { withAccountDatabase } from "../../fixtures/account.fixture";
import { DrizzleAccountRepository, type AccountDatabase } from "../modules/account/infrastructure/drizzle/drizzle-account-repository";
import type { AccountPassStore } from "../modules/entitlement/application/account-pass-store";
import { AdministerAccountPasses } from "../modules/entitlement/application/administer-account-passes";
import { AdministerBusinessSlots, BusinessSlotsWorkspaceNotFound } from "../modules/entitlement/business-slots/application/administer-business-slots";
import { DrizzleBusinessSlotStore } from "../modules/entitlement/business-slots/infrastructure/drizzle/drizzle-business-slot-store";
import { DrizzleAccountPassStore } from "../modules/entitlement/infrastructure/drizzle/drizzle-account-pass-store";
import type { SeatAssignmentDatabase } from "../modules/entitlement/infrastructure/drizzle/drizzle-seat-assignment-store";
import { createUnitOfWork } from "../platform/database/unit-of-work";

type Client = Parameters<Parameters<typeof withAccountDatabase>[0]>[0]["api"];

const run = <A, E>(effect: Effect.Effect<A, E>) => Effect.runPromise(effect);
const at = (text: string) => Temporal.Instant.from(text);
const months = (count: number) => ({ kind: "months", months: count }) as const;
/** 지어낸 번호다. 계정마다 다르게 써야 "이미 등록됨"과 섞이지 않는다. */
const numberOf = (index: number) => `22081625${index.toString().padStart(2, "0")}`;

function setup(api: Client, now: string) {
  const database = drizzle({ client: api });
  const clock = fixedClock(at(now));
  const passStore = new DrizzleAccountPassStore(database as unknown as SeatAssignmentDatabase);
  const unitOfWork = createUnitOfWork({ transaction: (work) => database.transaction((transaction) => work(transaction)) });
  return {
    accounts: new DrizzleAccountRepository(database as unknown as AccountDatabase),
    passStore,
    passes: new AdministerAccountPasses(passStore, clock),
    slots: new AdministerBusinessSlots(unitOfWork, unitOfWork, new DrizzleBusinessSlotStore(), clock),
    clock,
  };
}

type Setup = ReturnType<typeof setup>;

async function customer(accounts: Setup["accounts"], subject: string) {
  const account = await accounts.initializeAccount({ subject, workspaceName: "내 워크스페이스" });
  const workspaceId = account.workspace.workspaceId;
  const register = async (...indexes: readonly number[]) => {
    const kinds: string[] = [];
    for (const index of indexes) {
      kinds.push((await accounts.registerBusiness({ workspaceId, principalId: account.principalId, businessNumber: numberOf(index) })).kind);
    }
    return kinds;
  };
  return { workspaceId, principalId: account.principalId, register };
}

async function savedSlots(owner: Client, workspaceId: bigint): Promise<readonly number[]> {
  const rows = await owner<{ slots: number }[]>`
    select slots from app.account_business_slot_change where workspace_id = ${workspaceId.toString()} order by account_business_slot_change_id`;
  return rows.map((row) => row.slots);
}

async function exceeded(owner: Client, workspaceId: bigint): Promise<readonly (readonly [number, number])[]> {
  const rows = await owner<{ active_business_count: number; business_slots: number }[]>`
    select active_business_count, business_slots from app.operator_event
     where workspace_id = ${workspaceId.toString()} and kind = 'business_slots_exceeded' order by operator_event_id`;
  return rows.map((row) => [row.active_business_count, row.business_slots] as const);
}

describe("계정 사업장 칸 수 PostgreSQL 저장", () => {
  test("이용권을 새로 줄 때 칸 수를 함께 정하고, 이용 중인 계정의 연장·취소·해지는 칸 수를 건드리지 않는다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      const { accounts, passes, slots } = setup(api, "2026-12-25T04:00:00Z");
      const operator = await customer(accounts, "slots-operator");
      const base = { actorPrincipalId: operator.principalId, reason: "payment" as const, payerName: null, memo: null };

      // 값을 보내지 않으면 등록된 사업장 수다. 등록한 사업장이 없는 계정은 1칸이다.
      const three = await customer(accounts, "slots-three");
      await three.register(1, 2, 3);
      await run(passes.grant({ ...base, workspaceId: three.workspaceId, length: months(1) }));
      expect(await savedSlots(owner, three.workspaceId)).toEqual([3]);
      const none = await customer(accounts, "slots-none");
      await run(passes.grant({ ...base, workspaceId: none.workspaceId, length: months(1) }));
      expect(await savedSlots(owner, none.workspaceId)).toEqual([1]);

      // 운영자가 정한 값은 그대로다. 이용 중인 계정에 다시 주는 요청은 거절되고 칸 수도 바뀌지 않는다.
      const five = await customer(accounts, "slots-five");
      await five.register(1, 2);
      await run(passes.grant({ ...base, workspaceId: five.workspaceId, length: months(1), businessSlots: 5 }));
      expect((await run(passes.grant({ ...base, workspaceId: five.workspaceId, length: months(1), businessSlots: 9 }))).kind).toBe("rejected");
      // 네 가지가 실제로 저장된 뒤에도 칸 수가 그대로여야 한다. 거절된 요청은 칸 수를 지킨 증거가 아니다.
      const extended = await run(passes.extend({ ...base, workspaceId: five.workspaceId, length: months(3) }));
      if (extended.kind !== "saved") throw new Error("연장이 저장되지 않음");
      const latest = extended.accountPass.passes.at(-1)!;
      expect((await run(passes.cancel({
        actorPrincipalId: operator.principalId, workspaceId: five.workspaceId, accountPassId: latest.accountPassId,
      }))).kind).toBe("saved");
      expect((await run(passes.bulkExtend({
        ...base, requestId: "8f9d6a52-1d2e-4a43-9a7e-6c3f7a0d0b14", workspaceIds: [five.workspaceId], months: 1,
      }))).map((item) => item.kind)).toEqual(["extended"]);
      expect((await run(passes.terminate({
        actorPrincipalId: operator.principalId, workspaceId: five.workspaceId, confirmWorkspaceId: five.workspaceId,
        point: { kind: "now" }, reason: "refund", memo: null,
      }))).kind).toBe("saved");
      expect(await savedSlots(owner, five.workspaceId)).toEqual([5]);

      // 기록은 정한 사람과 때를 싣고, 이용권을 준 사람과 같다.
      const view = await run(slots.get(five.workspaceId));
      expect(view).toMatchObject({ slots: 5, activeBusinessCount: 2 });
      expect(view.changes).toEqual([
        { slots: 5, previousSlots: null, changedAt: at("2026-12-25T04:00:00Z"), actorPrincipalId: operator.principalId },
      ]);
    });
  }, 120_000);

  test("칸 수를 정한 적 없이 이용 중인 계정은 연장해도 정하지 않은 채이고, 끝난 계정을 다시 켤 때 정한다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      const { accounts, passes } = setup(api, "2026-12-25T04:00:00Z");
      const operator = await customer(accounts, "slots-operator");
      const base = { actorPrincipalId: operator.principalId, reason: "payment" as const, payerName: null, memo: null };
      const pass = (workspaceId: bigint, startsAt: string, endsAt: string) => owner`
        insert into app.account_pass (workspace_id, starts_at, ends_at, reason, created_at)
        values (${workspaceId.toString()}, ${startsAt}, ${endsAt}, 'payment', ${startsAt})`;

      // 이 기능 전에 켜진 계정이다. 칸 수 줄이 없다.
      const active = await customer(accounts, "slots-active");
      await active.register(1, 2);
      await pass(active.workspaceId, "2026-12-01T00:00:00Z", "2027-01-31T15:00:00Z");
      await run(passes.extend({ ...base, workspaceId: active.workspaceId, length: months(1) }));
      expect(await savedSlots(owner, active.workspaceId)).toEqual([]);
      // 정하지 않은 계정은 더 등록해도 칸 초과가 아니다.
      expect(await active.register(3)).toEqual(["registered"]);
      expect(await exceeded(owner, active.workspaceId)).toEqual([]);

      const ended = await customer(accounts, "slots-ended");
      await ended.register(1, 2);
      await pass(ended.workspaceId, "2026-10-01T00:00:00Z", "2026-11-30T15:00:00Z");
      await run(passes.extend({ ...base, workspaceId: ended.workspaceId, length: months(1) }));
      expect(await savedSlots(owner, ended.workspaceId)).toEqual([2]);
    });
  }, 120_000);

  test("이용권과 칸 수는 함께 저장되거나 함께 남지 않는다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      const { accounts, passStore, clock } = setup(api, "2026-12-25T04:00:00Z");
      const account = await customer(accounts, "slots-atomic");
      const grant = (store: AccountPassStore) => run(new AdministerAccountPasses(store, clock).grant({
        actorPrincipalId: account.principalId, workspaceId: account.workspaceId, length: months(1),
        reason: "payment", payerName: null, memo: null, businessSlots: 4,
      })).then(() => "saved", () => "failed");
      // 칸 수까지 쓴 뒤에 거래가 실패하는 저장소다.
      const failing: AccountPassStore = {
        read: (workspaceId) => passStore.read(workspaceId),
        change: (workspaceIds, work) => passStore.change(workspaceIds, async (locked) => {
          await work(locked);
          throw new Error("거래가 끝나기 전에 끊김");
        }),
      };
      const counts = async () => {
        const [row] = await owner<{ passes: number; slots: number }[]>`
          select (select count(*)::int from app.account_pass where workspace_id = ${account.workspaceId.toString()}) as passes,
                 (select count(*)::int from app.account_business_slot_change where workspace_id = ${account.workspaceId.toString()}) as slots`;
        return row;
      };
      expect(await grant(failing)).toBe("failed");
      expect(await counts()).toEqual({ passes: 0, slots: 0 });
      expect(await grant(passStore)).toBe("saved");
      expect(await counts()).toEqual({ passes: 1, slots: 1 });
    });
  }, 120_000);

  test("칸을 넘어도 등록은 그대로 되고, 넘은 등록마다 그 순간의 두 수를 사건으로 남긴다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      const { accounts, passes, slots } = setup(api, "2026-12-25T04:00:00Z");
      const operator = await customer(accounts, "slots-operator");
      const account = await customer(accounts, "slots-over");
      await account.register(1);
      await run(passes.grant({
        actorPrincipalId: operator.principalId, workspaceId: account.workspaceId, length: months(1),
        reason: "payment", payerName: null, memo: null, businessSlots: 2,
      }));

      // 칸을 다 채울 때까지는 사건이 없다. 이미 등록된 번호를 다시 넣어도 없다.
      expect(await account.register(2, 2)).toEqual(["registered", "already-registered"]);
      expect(await exceeded(owner, account.workspaceId)).toEqual([]);
      expect(await account.register(3, 4, 4)).toEqual(["registered", "registered", "already-registered"]);
      expect(await exceeded(owner, account.workspaceId)).toEqual([[3, 2], [4, 2]]);
      expect((await accounts.listBusinesses(account.workspaceId)).length).toBe(4);
      // 텔레그램으로 나갈 줄이라 사업자번호 앞자리도 상호도 같은 번호의 고객도 담지 않는다. 배열 열은 비울 수 없어 기본값인 빈 배열이다.
      const [event] = await owner`
        select business_number_prefix, eat_firm_name, same_number_workspace_ids, account_pass_ends_at from app.operator_event
         where workspace_id = ${account.workspaceId.toString()} and kind = 'business_slots_exceeded' limit 1`;
      expect({ ...event }).toEqual({
        business_number_prefix: null, eat_firm_name: null, same_number_workspace_ids: [], account_pass_ends_at: null,
      });

      // 칸 수를 늘리면 넘지 않은 등록은 사건이 없다. 줄여서 넘은 것도 운영자가 스스로 한 일이라 사건이 없다.
      const set = (count: number) => run(slots.set({ workspaceId: account.workspaceId, slots: count, actorPrincipalId: operator.principalId }));
      expect((await set(6)).changes.map((change) => [change.previousSlots, change.slots])).toEqual([[2, 6], [null, 2]]);
      expect(await account.register(5)).toEqual(["registered"]);
      await set(3);
      expect(await exceeded(owner, account.workspaceId)).toEqual([[3, 2], [4, 2]]);
      // 같은 수를 다시 저장하면 기록이 늘지 않는다.
      expect((await set(3)).changes.map((change) => change.slots)).toEqual([3, 6, 2]);
      // 넘은 채로 한 곳을 더 등록하면 다시 한 줄이다.
      expect(await account.register(6)).toEqual(["registered"]);
      expect(await exceeded(owner, account.workspaceId)).toEqual([[3, 2], [4, 2], [6, 3]]);
    });
  }, 120_000);

  test("칸 수를 바꾸는 요청은 같은 계정을 잠근 거래가 끝나길 기다렸다가 그 뒤의 칸 수로 판단한다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      const { accounts, slots } = setup(api, "2026-12-25T04:00:00Z");
      const { workspaceId, principalId } = await customer(accounts, "slots-lock");
      let pending: Promise<unknown> = Promise.resolve();
      await owner.begin(async (transaction) => {
        await transaction`select 1 from app.workspace where workspace_id = ${workspaceId.toString()} for update`;
        pending = run(slots.set({ workspaceId, slots: 4, actorPrincipalId: principalId }));
        const first = await Promise.race([
          pending.then(() => "저장함"), new Promise((resolve) => setTimeout(resolve, 500, "기다림")),
        ]);
        expect(first).toBe("기다림");
        await transaction`
          insert into app.account_business_slot_change (workspace_id, slots, changed_by_principal_id, changed_at)
          values (${workspaceId.toString()}, 4, ${principalId.toString()}, now())`;
      });
      // 앞 거래가 이미 4칸으로 정했으므로 같은 수를 다시 적지 않는다.
      await pending;
      expect(await savedSlots(owner, workspaceId)).toEqual([4]);
    });
  }, 120_000);

  // 이 줄은 텔레그램으로 나간다. 서버가 실수로 상호나 번호를 실어도 DB가 막는지 본다.
  test("칸 초과 사건에 상호나 번호가 실리거나 두 수가 빠지거나 넘지 않은 수면 DB가 거절한다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      const { accounts } = setup(api, "2026-12-25T04:00:00Z");
      const { workspaceId } = await customer(accounts, "slots-event");
      const refusedBy = (columns: string, values: string) => owner.unsafe(`
        insert into app.operator_event (workspace_id, kind, occurred_at, ${columns}) values (${workspaceId}, 'business_slots_exceeded', now(), ${values})`)
        .then(() => "저장함", (error: { readonly constraint_name?: string }) => error.constraint_name);
      const noBusiness = "operator_event_slots_exceeded_has_no_business";
      const counts = "operator_event_slot_counts_only_on_exceeded";
      expect(await refusedBy("active_business_count, business_slots, eat_firm_name", "3, 2, '가나푸드'")).toBe(noBusiness);
      expect(await refusedBy("active_business_count, business_slots, business_number_prefix", "3, 2, '220'")).toBe(noBusiness);
      expect(await refusedBy("active_business_count, business_slots, same_number_workspace_ids", "3, 2, '{1}'")).toBe(noBusiness);
      expect(await refusedBy("active_business_count", "3")).toBe(counts);
      expect(await refusedBy("active_business_count, business_slots", "2, 2")).toBe(counts);
      expect(await refusedBy("active_business_count, business_slots", "3, 2")).toBe("저장함");
    });
  }, 120_000);

  // 계약의 상한과 DB check가 같은 수를 따로 적는다. 한쪽만 바꾸면 여기서 드러난다.
  test("계약이 정한 가장 큰 칸 수는 저장되고 하나 더 큰 수는 DB가 거절한다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      const { accounts, slots } = setup(api, "2026-12-25T04:00:00Z");
      const account = await customer(accounts, "slots-limit");
      const set = (count: number) => run(slots.set({ workspaceId: account.workspaceId, slots: count, actorPrincipalId: account.principalId }));
      expect((await set(maxRegisteredBusinesses)).slots).toBe(maxRegisteredBusinesses);
      expect(await set(maxRegisteredBusinesses + 1).then(() => "saved", () => "refused")).toBe("refused");
      expect(await savedSlots(owner, account.workspaceId)).toEqual([maxRegisteredBusinesses]);
    });
  }, 120_000);

  test("없는 계정의 칸 수는 보지도 바꾸지도 못한다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      const { accounts, slots } = setup(api, "2026-12-25T04:00:00Z");
      const operator = await customer(accounts, "slots-operator");
      const failure = (effect: Effect.Effect<unknown, unknown>) => run(Effect.flip(effect));
      expect(await failure(slots.get(999_999n))).toBeInstanceOf(BusinessSlotsWorkspaceNotFound);
      expect(await failure(slots.set({ workspaceId: 999_999n, slots: 3, actorPrincipalId: operator.principalId })))
        .toBeInstanceOf(BusinessSlotsWorkspaceNotFound);
      expect(await owner`select 1 from app.account_business_slot_change`).toHaveLength(0);
      expect(await run(slots.get(operator.workspaceId))).toMatchObject({ slots: null, activeBusinessCount: 0, changes: [] });
    });
  }, 120_000);
});
