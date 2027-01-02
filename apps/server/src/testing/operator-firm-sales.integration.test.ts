// docker PostgreSQL이 필요한 통합 테스트다. 업체 `영업 안 함`과 운영자가 적은 업체 전화번호를 API 역할로 쓰고 읽어, 켜면 다시 연락할 날이 같은
// 거래로 비는 것·켜진 업체에 새 날을 받지 않는 것·같은 값은 줄을 남기지 않는 것·전화번호 비우기를 고정한다(#712, ADR 0094 결정 2·3).
import { describe, expect, test } from "bun:test";
import { drizzle } from "drizzle-orm/postgres-js";
import { Effect } from "effect";
import { Temporal, type Clock } from "@eatbid/domain";

import { linkedSupplierPartyId, withAccountDatabase } from "../../fixtures/account.fixture";
import { OperatorFirmNotFound, OperatorFirmSales } from "../modules/account/application/operator-firm-sales";
import { OperatorFirmDeclinedFollowUp, OperatorNotes, type OperatorNoteTarget } from "../modules/account/application/operator-notes";
import type { AccountDatabase } from "../modules/account/infrastructure/drizzle/account-sql";
import { DrizzleOperatorFirmSalesStore } from "../modules/account/infrastructure/drizzle/drizzle-operator-firm-sales-store";
import { DrizzleOperatorNoteStore } from "../modules/account/infrastructure/drizzle/drizzle-operator-note-store";
import { DrizzleOperatorTaskReader } from "../modules/account/infrastructure/drizzle/drizzle-operator-task-reader";

type Sql = { unsafe: (query: string) => Promise<Array<Record<string, unknown>>> };

const clock: Clock = { now: () => Temporal.Instant.from("2026-12-10T01:00:00Z") };
const run = <A, E>(effect: Effect.Effect<A, E>) => Effect.runPromise(effect);
// 성공하면 flip이 실패로 바뀌어 runPromise가 거절된다 — 실패를 기대한 자리에서 성공하면 시험이 깨진다.
const failure = <A, E>(effect: Effect.Effect<A, E>) => Effect.runPromise(Effect.flip(effect));
const request = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

async function principal(api: Sql): Promise<bigint> {
  const [row] = await api.unsafe(`insert into app.principal default values returning principal_id::text as id`);
  return BigInt(String(row!.id));
}

function setup(api: Sql) {
  const database = drizzle({ client: api as never }) as unknown as AccountDatabase;
  const sales = new OperatorFirmSales(
    new DrizzleOperatorFirmSalesStore(database),
    { ourCustomers: async () => ({ customers: [], count: 0 }) },
    clock,
  );
  return { sales, notes: new OperatorNotes(new DrizzleOperatorNoteStore(database), clock) };
}

describe("업체 영업 안 함과 업체 전화번호 PostgreSQL 경계", () => {
  test("켜면 다시 연락할 날이 같은 거래로 비고, 켜진 동안 새 날을 받지 않으며, 같은 값은 줄을 남기지 않는다", async () => {
    await withAccountDatabase(async ({ api }) => {
      const { sales, notes } = setup(api);
      const actor = await principal(api);
      const firm: OperatorNoteTarget = { kind: "firm", supplierPartyId: linkedSupplierPartyId };
      const add = (n: number, followUp: Parameters<OperatorNotes["add"]>[0]["followUp"]) =>
        notes.add({ target: firm, requestId: request(n), channel: "phone", body: `통화 ${n}`, followUp, actorPrincipalId: actor });

      await run(add(1, { kind: "set", on: Temporal.PlainDate.from("2026-12-20") }));
      const declined = await run(sales.setDecline(linkedSupplierPartyId, { declined: true, reason: "  거래처가 정해져 있음 " }, actor));
      expect(declined.declineChanges).toEqual([
        { declined: true, reason: "거래처가 정해져 있음", changedAt: expect.any(Temporal.Instant), changedByPrincipalId: actor },
      ]);
      expect((await run(notes.read(firm))).nextContactOn).toBeNull();
      // 할 일 reader는 켜진 업체를 따로 거르지 않는다 — 날이 비었으므로 날이 지난 뒤에도 다시 연락에 뜨지 않아야 한다.
      const tasks = new DrizzleOperatorTaskReader(drizzle({ client: api as never }) as unknown as AccountDatabase);
      const due = await tasks.followUps(Temporal.PlainDate.from("2026-12-31"), { offset: 0, limit: 50 });
      expect(due.rows.filter((row) => row.target.kind === "firm")).toEqual([]);

      // 켠 채 다시 켜도 줄이 늘지 않는다. 사유를 바꾸려면 끄고 다시 켠다.
      expect((await run(sales.setDecline(linkedSupplierPartyId, { declined: true, reason: "다른 사유" }, actor))).declineChanges).toHaveLength(1);

      // 켜진 업체에 새 날은 거절하고 줄도 남기지 않는다. 날 없이 남기는 기록은 된다.
      expect(await failure(add(2, { kind: "set", on: Temporal.PlainDate.from("2026-12-24") }))).toBeInstanceOf(OperatorFirmDeclinedFollowUp);
      expect((await run(add(3, { kind: "keep" }))).items.map((note) => note.body)).toEqual(["통화 3", "통화 1"]);

      // 끄면 다시 날을 잡을 수 있다. 이력은 최근 순이다.
      const reopened = await run(sales.setDecline(linkedSupplierPartyId, { declined: false }, actor));
      expect(reopened.declineChanges.map((change) => change.declined)).toEqual([false, true]);
      expect((await run(add(4, { kind: "set", on: Temporal.PlainDate.from("2026-12-24") }))).nextContactOn?.toString()).toBe("2026-12-24");

      // 잡힌 날이 없을 때 켜면 날 비우기 줄을 따로 남기지 않는다.
      await run(add(5, { kind: "clear" }));
      const [before] = await api.unsafe(`select count(*)::int as n from app.operator_follow_up_change`);
      // 켜면 연락할 업체 목록과 맡은 사람에서도 함께 빠진다(ADR 0158).
      await api.unsafe(`insert into app.operator_call_list_entry (supplier_party_id, position, added_by_principal_id, added_at) values (${linkedSupplierPartyId}, 1, ${actor}, now())`);
      await api.unsafe(`insert into app.operator_firm_hold (supplier_party_id, principal_id, held_at) values (${linkedSupplierPartyId}, ${actor}, now())`);
      await run(sales.setDecline(linkedSupplierPartyId, { declined: true, reason: "다시 보류" }, actor));
      const [left] = await api.unsafe(`select (select count(*) from app.operator_call_list_entry)::int + (select count(*) from app.operator_firm_hold)::int as n`);
      expect(left!.n).toBe(0);
      const [after] = await api.unsafe(`select count(*)::int as n from app.operator_follow_up_change`);
      expect(after!.n).toBe(before!.n);

      // 켠 줄의 사유가 NULL이면 DB check가 막는다(NULL은 check를 통과하므로 식이 따로 거른다).
      const nullReason = await api.unsafe(
        `insert into app.sales_decline_change (supplier_party_id, declined, reason, changed_by_principal_id) values (${linkedSupplierPartyId}, true, null, ${actor})`,
      ).then(() => "inserted", () => "rejected");
      expect(nullReason).toBe("rejected");
    });
  }, 300_000);

  test("전화번호는 현재값 한 줄이고 비우면 줄이 지워지며, 없는 업체는 NotFound다", async () => {
    await withAccountDatabase(async ({ api }) => {
      const { sales } = setup(api);
      const actor = await principal(api);
      expect((await run(sales.read(linkedSupplierPartyId))).phone).toBeNull();
      await run(sales.setPhone(linkedSupplierPartyId, { phoneNumber: "0551234567", source: { kind: "procurement-registry" } }, actor));
      const sources = async () => (await api.unsafe(`select source, source_text from app.operator_firm_phone`)).map((row) => [row.source, row.source_text]);
      expect(await sources()).toEqual([["procurement-registry", null]]);
      // 저장한 날을 번호를 확인한 날로 적는다.
      expect(await api.unsafe(`select confirmed_on = (now() at time zone 'Asia/Seoul')::date as today from app.operator_firm_phone`)).toEqual([{ today: true }] as never);
      const writtenAt = async () => (await api.unsafe(`select updated_at::text as at from app.operator_firm_phone`))[0]?.at;
      const firstWrittenAt = await writtenAt();
      await run(sales.setPhone(linkedSupplierPartyId, { phoneNumber: "0551234567", source: { kind: "other", text: "예시 명부" } }, actor));
      expect(await sources()).toEqual([["other", "예시 명부"]]);
      // 찾은 곳만 고쳤으면 번호를 적은 시각은 그대로다.
      expect(await writtenAt()).toBe(firstWrittenAt);
      // 찾은 곳을 밝히지 않고 번호를 바꾸면 앞 번호의 찾은 곳이 남지 않는다.
      const changed = await run(sales.setPhone(linkedSupplierPartyId, { phoneNumber: "01012345678", source: null }, actor));
      expect(await sources()).toEqual([[null, null]]);
      expect(await writtenAt()).not.toBe(firstWrittenAt);
      expect(changed.phone?.phoneNumber).toBe("01012345678");
      const [stored] = await api.unsafe(`select count(*)::int as n from app.operator_firm_phone`);
      expect(stored!.n).toBe(1);

      expect((await run(sales.clearPhone(linkedSupplierPartyId))).phone).toBeNull();
      const [cleared] = await api.unsafe(`select count(*)::int as n from app.operator_firm_phone`);
      expect(cleared!.n).toBe(0);
      // 이미 비어 있으면 그대로다.
      expect((await run(sales.clearPhone(linkedSupplierPartyId))).phone).toBeNull();

      expect(await failure(sales.read(999_999n))).toBeInstanceOf(OperatorFirmNotFound);
      expect(await failure(sales.setPhone(999_999n, { phoneNumber: "0551234567", source: null }, actor))).toBeInstanceOf(OperatorFirmNotFound);
      expect(await failure(sales.clearPhone(999_999n))).toBeInstanceOf(OperatorFirmNotFound);
      expect(await failure(sales.setDecline(999_999n, { declined: false }, actor))).toBeInstanceOf(OperatorFirmNotFound);
    });
  }, 300_000);

  test("화면에 보이던 번호가 그사이 바뀌었으면 저장하지도 지우지도 않고 지금 번호를 돌려준다", async () => {
    await withAccountDatabase(async ({ api }) => {
      const { sales } = setup(api);
      const firm = linkedSupplierPartyId;
      const first = await principal(api);
      const second = await principal(api);
      const source = { kind: "website" } as const;
      const save = async (phoneNumber: string, actor: bigint, seen?: Temporal.Instant | null) =>
        (await run(sales.setPhone(firm, { phoneNumber, source }, actor, seen))).phone;

      // 둘 다 번호가 없는 화면을 보고 있었다. 먼저 저장한 번호가 남는다.
      const saved = await save("0551234567", first, null);
      expect(await save("0557654321", second, null)).toEqual(saved);
      // 같은 번호를 찾았으면 덮을 것이 없어 그대로 저장한다.
      expect(await save("0551234567", second, null)).toEqual(saved);
      // 지금 번호를 보고 바꾸는 것은 저장한다.
      const changed = await save("0557654321", second, saved!.updatedAt);
      expect(changed?.phoneNumber).toBe("0557654321");

      // 앞 번호를 보고 누른 지우기는 새 번호를 지우지 않는다.
      expect((await run(sales.clearPhone(firm, saved!.updatedAt))).phone).toEqual(changed);
      expect((await run(sales.clearPhone(firm, changed!.updatedAt))).phone).toBeNull();
      // 번호가 지워진 것을 모르고 고친 번호도 저장하지 않는다.
      expect(await save("0551112222", first, changed!.updatedAt)).toBeNull();
      // 무엇을 보았는지 보내지 않는 옛 화면은 예전처럼 저장한다.
      expect((await save("0551112222", first))?.phoneNumber).toBe("0551112222");
    });
  }, 300_000);

  test("두 사람이 같은 때에 저장해도 한 사람의 번호만 저장되고 둘 다 그 번호를 받는다", async () => {
    await withAccountDatabase(async ({ api }) => {
      const { sales } = setup(api);
      const actor = await principal(api);
      const save = (phoneNumber: string) =>
        run(sales.setPhone(linkedSupplierPartyId, { phoneNumber, source: null }, actor, null));
      const [one, other] = await Promise.all([save("0551234567"), save("0557654321")]);
      expect(one.phone).toEqual(other.phone);
    });
  }, 300_000);
});
