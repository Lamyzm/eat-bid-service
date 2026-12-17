// docker PostgreSQL이 필요한 통합 테스트다. 운영자 연락 기록과 다시 연락할 날을 API 역할로 쓰고 읽어, 같은 요청 한 줄·날 고르기 규칙·
// 숨기기·고객과 업체 분리·고객 검색의 기록 글을 고정한다(#695, admin-ia spec §5 연락 기록·다시 연락할 날).
import { describe, expect, test } from "bun:test";
import { drizzle } from "drizzle-orm/postgres-js";
import { Effect } from "effect";
import { Temporal, type Clock } from "@eatbid/domain";

import { linkedSupplierPartyId, withAccountDatabase } from "../../fixtures/account.fixture";
import { BrowseOperatorCustomers } from "../modules/account/application/browse-operator-customers";
import {
  OperatorFollowUpChoiceRequired,
  OperatorNoteRequestConflict,
  OperatorNoteTargetNotFound,
  OperatorNotes,
  type OperatorNoteTarget,
} from "../modules/account/application/operator-notes";
import type { AccountDatabase } from "../modules/account/infrastructure/drizzle/account-sql";
import { DrizzleOperatorCustomerReader } from "../modules/account/infrastructure/drizzle/drizzle-operator-customer-reader";
import { DrizzleOperatorNoteStore } from "../modules/account/infrastructure/drizzle/drizzle-operator-note-store";

type Sql = { unsafe: (query: string) => Promise<Array<Record<string, unknown>>> };

class MovableClock implements Clock {
  constructor(private instant: Temporal.Instant) {}
  now(): Temporal.Instant {
    return this.instant;
  }
  set(value: string): void {
    this.instant = Temporal.Instant.from(value);
  }
}

const run = <A, E>(effect: Effect.Effect<A, E>) => Effect.runPromise(effect);
// 성공하면 flip이 실패로 바뀌어 runPromise가 거절된다 — 실패를 기대한 자리에서 성공하면 시험이 깨진다.
const failure = <A, E>(effect: Effect.Effect<A, E>) => Effect.runPromise(Effect.flip(effect));

async function principal(api: Sql): Promise<bigint> {
  const [row] = await api.unsafe(`insert into app.principal default values returning principal_id::text as id`);
  return BigInt(String(row!.id));
}

async function workspace(api: Sql): Promise<bigint> {
  const [row] = await api.unsafe(`insert into app.workspace (name, created_at) values ('연락 시험', now()) returning workspace_id::text as id`);
  return BigInt(String(row!.id));
}

const request = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

describe("운영자 연락 기록 PostgreSQL 경계", () => {
  test("같은 요청은 한 줄이고, 날을 바꾼 기록만 날 변경을 남기며, 고객 기록과 업체 기록은 섞이지 않는다", async () => {
    await withAccountDatabase(async ({ api }) => {
      const clock = new MovableClock(Temporal.Instant.from("2026-12-10T01:00:00Z"));
      const notes = new OperatorNotes(new DrizzleOperatorNoteStore(drizzle({ client: api as never }) as unknown as AccountDatabase), clock);
      const actor = await principal(api);
      const customer: OperatorNoteTarget = { kind: "customer", workspaceId: await workspace(api) };
      const firm: OperatorNoteTarget = { kind: "firm", supplierPartyId: linkedSupplierPartyId };
      const add = (target: OperatorNoteTarget, n: number, followUp: Parameters<OperatorNotes["add"]>[0]["followUp"], body = `기록 ${n}`) =>
        notes.add({ target, requestId: request(n), channel: "phone", body, followUp, actorPrincipalId: actor });

      const first = await run(add(customer, 1, { kind: "set", on: Temporal.PlainDate.from("2026-12-12") }));
      expect(first.nextContactOn?.toString()).toBe("2026-12-12");
      expect(first.today.toString()).toBe("2026-12-10");
      // 같은 요청을 다시 보내도 한 줄이다.
      const again = await run(add(customer, 1, { kind: "set", on: Temporal.PlainDate.from("2026-12-12") }));
      expect(again.items).toHaveLength(1);
      // 같은 요청 번호로 글을 고쳐 보내면 고친 글을 버리지 않고 거절한다.
      expect(await failure(add(customer, 1, { kind: "keep" }, "고친 기록"))).toBeInstanceOf(OperatorNoteRequestConflict);
      // 미래 날이 잡힌 채로 `그대로`면 날도 줄도 바뀌지 않는다.
      const kept = await run(add(customer, 2, { kind: "keep" }));
      expect(kept.nextContactOn?.toString()).toBe("2026-12-12");
      expect(kept.items.map((note) => note.followUp)).toEqual([
        { changed: false },
        { changed: true, nextContactOn: Temporal.PlainDate.from("2026-12-12") },
      ]);

      // 업체 기록은 고객 판에 없고 고객 날을 바꾸지 않는다.
      const firmBoard = await run(add(firm, 3, { kind: "set", on: Temporal.PlainDate.from("2026-12-20") }));
      expect(firmBoard.items.map((note) => note.body)).toEqual(["기록 3"]);
      expect((await run(notes.read(customer))).nextContactOn?.toString()).toBe("2026-12-12");

      // 같은 요청 번호를 다른 대상에 쓰면 충돌이다.
      expect(await failure(add(firm, 1, { kind: "keep" }))).toBeInstanceOf(OperatorNoteRequestConflict);
      expect(await failure(notes.read({ kind: "customer", workspaceId: 999_999n }))).toBeInstanceOf(OperatorNoteTargetNotFound);
      expect(await failure(notes.read({ kind: "firm", supplierPartyId: 999_999n }))).toBeInstanceOf(OperatorNoteTargetNotFound);
    });
  }, 300_000);

  test("잡힌 날이 오늘이거나 지났으면 새 날이나 날 비우기를 골라야 하고, 숨겨도 날은 그대로다", async () => {
    await withAccountDatabase(async ({ api }) => {
      const clock = new MovableClock(Temporal.Instant.from("2026-12-10T01:00:00Z"));
      const notes = new OperatorNotes(new DrizzleOperatorNoteStore(drizzle({ client: api as never }) as unknown as AccountDatabase), clock);
      const actor = await principal(api);
      const target: OperatorNoteTarget = { kind: "customer", workspaceId: await workspace(api) };
      const add = (n: number, followUp: Parameters<OperatorNotes["add"]>[0]["followUp"]) =>
        notes.add({ target, requestId: request(n), channel: "memo", body: `메모 ${n}`, followUp, actorPrincipalId: actor });

      await run(add(1, { kind: "set", on: Temporal.PlainDate.from("2026-12-12") }));
      // 지난 날은 언제나 고를 수 없다.
      expect(await failure(add(2, { kind: "set", on: Temporal.PlainDate.from("2026-12-09") }))).toBeInstanceOf(OperatorFollowUpChoiceRequired);

      // KST로 12-12가 되면 그날이 오늘이다. 그대로 남길 수 없고, 아무 줄도 남지 않는다.
      clock.set("2026-12-11T15:30:00Z");
      expect(await failure(add(3, { kind: "keep" }))).toBeInstanceOf(OperatorFollowUpChoiceRequired);
      // 오늘로 다시 잡는 것도 그대로 두기와 같아 거절한다.
      expect(await failure(add(3, { kind: "set", on: Temporal.PlainDate.from("2026-12-12") }))).toBeInstanceOf(OperatorFollowUpChoiceRequired);
      expect((await run(notes.read(target))).items).toHaveLength(1);

      const ended = await run(add(4, { kind: "clear" }));
      expect(ended.nextContactOn).toBeNull();
      expect(ended.items[0]!.followUp).toEqual({ changed: true, nextContactOn: null });
      // 잡힌 날이 없으면 그대로 남겨도 된다.
      const plain = await run(add(5, { kind: "keep" }));
      expect(plain.items[0]!.followUp).toEqual({ changed: false });

      const retracted = await run(notes.retract({ noteId: ended.items[0]!.noteId, actorPrincipalId: actor }));
      expect(retracted.items.map((note) => note.body)).toEqual(["메모 5", "메모 1"]);
      expect(retracted.retracted).toHaveLength(1);
      expect(retracted.retracted[0]!.retractedByPrincipalId).toBe(actor);
      expect(retracted.nextContactOn).toBeNull();
      // 다시 숨겨도 처음 숨긴 시각이 남는다.
      clock.set("2026-12-11T16:00:00Z");
      const twice = await run(notes.retract({ noteId: ended.items[0]!.noteId, actorPrincipalId: actor }));
      expect(twice.retracted[0]!.retractedAt).toEqual(retracted.retracted[0]!.retractedAt);
      expect(await failure(notes.retract({ noteId: 999_999n, actorPrincipalId: actor }))).toBeInstanceOf(OperatorNoteTargetNotFound);
    });
  }, 300_000);

  test("고객 목록 검색은 숨기지 않은 연락 기록 글로 고객을 찾고, 기록 글로만 걸린 고객에게만 걸린 최근 줄을 붙인다", async () => {
    await withAccountDatabase(async ({ api }) => {
      const clock = new MovableClock(Temporal.Instant.from("2026-12-10T01:00:00Z"));
      const database = drizzle({ client: api as never }) as unknown as AccountDatabase;
      const notes = new OperatorNotes(new DrizzleOperatorNoteStore(database), clock);
      const browse = new BrowseOperatorCustomers(new DrizzleOperatorCustomerReader(database), clock);
      const actor = await principal(api);
      const shown = await workspace(api);
      const hidden = await workspace(api);
      await run(notes.add({
        target: { kind: "customer", workspaceId: shown }, requestId: request(1), channel: "phone",
        body: "김철수 이름으로 입금하신다고 함", followUp: { kind: "keep" }, actorPrincipalId: actor,
      }));
      const secret = await run(notes.add({
        target: { kind: "customer", workspaceId: hidden }, requestId: request(2), channel: "phone",
        body: "김철수 잘못 적음", followUp: { kind: "keep" }, actorPrincipalId: actor,
      }));
      await run(notes.retract({ noteId: secret.items[0]!.noteId, actorPrincipalId: actor }));
      // 이름으로도 걸리는 고객이다. 목록에는 나오지만 왜 나왔는지 이미 보이므로 조각을 붙이지 않는다.
      const named = await workspace(api);
      await api.unsafe(`update app.workspace set operator_name = '김철수 식당' where workspace_id = ${named}`);
      await run(notes.add({
        target: { kind: "customer", workspaceId: named }, requestId: request(3), channel: "memo",
        body: "김철수 사장님 메모", followUp: { kind: "keep" }, actorPrincipalId: actor,
      }));
      clock.set("2026-12-10T02:00:00Z");
      const latest = await run(notes.add({
        target: { kind: "customer", workspaceId: shown }, requestId: request(4), channel: "message",
        body: "김철수 입금 확인 문자", followUp: { kind: "keep" }, actorPrincipalId: actor,
      }));

      const found = await run(browse.list({ state: "all", changed: "all", sort: "number", page: 1, q: "김철수" }));
      expect(found.items.map((item) => item.workspaceId)).toEqual([shown, named]);
      const matches = await run(browse.noteMatches(" 김철수 ", 200));
      expect(matches.map((match) => [match.workspaceId, match.noteId, match.channel, match.body])).toEqual([
        [shown, latest.items[0]!.noteId, "message", "김철수 입금 확인 문자"],
      ]);
      expect(await run(browse.noteMatches("   ", 200))).toEqual([]);
    });
  }, 300_000);
});
