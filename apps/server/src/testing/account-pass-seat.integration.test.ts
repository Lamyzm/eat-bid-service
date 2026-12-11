import { describe, expect, test } from "bun:test";
import { drizzle } from "drizzle-orm/postgres-js";
import { Effect } from "effect";
import { Temporal, type Clock } from "@eatbid/domain";

import { withAccountDatabase } from "../../fixtures/account.fixture";
import { AdministerAccountPassSeats, type AccountPassSeatCommandOutcome } from "../modules/entitlement/application/administer-account-pass-seats";
import { AdministerAccountPasses, type AccountPassCommandOutcome } from "../modules/entitlement/application/administer-account-passes";
import { DrizzleAccountPassStore } from "../modules/entitlement/infrastructure/drizzle/drizzle-account-pass-store";
import type { SeatAssignmentDatabase } from "../modules/entitlement/infrastructure/drizzle/drizzle-seat-assignment-store";

type Sql = { unsafe: (query: string) => Promise<Array<Record<string, unknown>>> };

const YANGSAN = 9500000000000011n;
const GIMHAE = 9500000000000012n;
const NOT_AN_AREA = 9500000000000013n;

// fixture는 시드를 돌리지 않는다. 저장소가 이름공간으로 체계를 찾으므로 실제 이름 그대로 만든다.
const seed = `
  insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy)
  overriding system value values
    (9500000000000001, 'eat:eligibility-area', 'aT', 'source-managed', 'effective-dated'),
    (9500000000000002, 'eatbid:auction-item', 'eatbid', 'source-managed', 'effective-dated'),
    (9500000000000003, 'eat:main-item-restriction', 'aT', 'source-managed', 'effective-dated'),
    (9500000000000004, 'eat:planned-price-type', 'aT', 'source-managed', 'effective-dated');
  insert into core.code_value (code_value_id, code_scheme_id, code) overriding system value values
    (${YANGSAN}, 9500000000000001, '15659'), (${GIMHAE}, 9500000000000001, '15653'),
    (${NOT_AN_AREA}, 9500000000000004, '002'),
    (9500000000000021, 9500000000000002, '육류'), (9500000000000022, 9500000000000002, '가금류'),
    (9500000000000031, 9500000000000003, 'N');
`;

const meat = { kind: "atom" as const, atom: "육류" as const };
const poultry = { kind: "atom" as const, atom: "가금류" as const };
const noRestriction = { kind: "no-main-item-restriction" as const };

async function principal(api: Sql): Promise<bigint> {
  const [row] = await api.unsafe(`insert into app.principal default values returning principal_id::text as id`);
  return BigInt(String(row!.id));
}

async function workspace(api: Sql, name: string): Promise<bigint> {
  const [row] = await api.unsafe(`insert into app.workspace (name, operator_name) values ('${name}', '${name}') returning workspace_id::text as id`);
  return BigInt(String(row!.id));
}

class MovableClock implements Clock {
  constructor(private instant: Temporal.Instant) {}
  now(): Temporal.Instant {
    return this.instant;
  }
  set(value: string): void {
    this.instant = Temporal.Instant.from(value);
  }
}

const at = (text: string) => Temporal.Instant.from(text);
const run = <A, E>(effect: Effect.Effect<A, E>) => Effect.runPromise(effect);

function saved(outcome: AccountPassCommandOutcome) {
  if (outcome.kind !== "saved") throw new Error(`저장되지 않음: ${JSON.stringify(outcome.rejection, (_, value) => typeof value === "bigint" ? String(value) : value)}`);
  return outcome.accountPass;
}

function savedSeats(outcome: AccountPassSeatCommandOutcome) {
  if (outcome.kind !== "saved") throw new Error(`저장되지 않음: ${outcome.rejection.reason}`);
  return outcome.seats;
}

function setup(api: Sql, clock: Clock) {
  const store = new DrizzleAccountPassStore(drizzle({ client: api as never }) as unknown as SeatAssignmentDatabase);
  return { passes: new AdministerAccountPasses(store, clock), seats: new AdministerAccountPassSeats(store, clock) };
}

/** 살아 있는(빈 기간이 아닌) 자리 줄의 지역 id와 끝이다. */
async function seatRows(api: Sql, workspaceId: bigint): Promise<Array<[string, string, string]>> {
  const found = await api.unsafe(`
    select region_code_value_id::text as region, item_code_value_id::text as item,
           to_char(ends_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as ends_at
      from app.market_seat where workspace_id = ${workspaceId} and starts_at < ends_at
     order by market_seat_id`);
  return found.map((row) => [String(row.region), String(row.item), String(row.ends_at)]);
}

async function passCount(api: Sql, workspaceId: bigint): Promise<number> {
  const [row] = await api.unsafe(`select count(*)::int as n from app.account_pass where workspace_id = ${workspaceId} and canceled_at is null`);
  return Number(row!.n);
}

describe("이용권과 같은 transaction에서 쓰는 자리", () => {
  test("찬 자리가 섞인 발급은 이용권 줄도 남기지 않고, 걸린 자리와 주인을 알려 준다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      await owner.unsafe(seed);
      const operator = await principal(api);
      const dongwon = await workspace(api, "동원축산");
      const odd = await workspace(api, "오뚜기축산");
      const clock = new MovableClock(at("2026-12-11T03:00:00Z"));
      const admin = setup(api, clock);
      const base = { actorPrincipalId: operator, length: { kind: "months" as const, months: 3 }, reason: "payment" as const, payerName: null, memo: null };

      saved(await run(admin.passes.grant({ ...base, workspaceId: dongwon, seats: [{ regionCodeValueId: YANGSAN, item: meat }] })));
      const rejected = await run(admin.passes.grant({
        ...base, workspaceId: odd, seats: [{ regionCodeValueId: YANGSAN, item: poultry }, { regionCodeValueId: YANGSAN, item: meat }],
      }));
      expect(rejected).toEqual({
        kind: "rejected",
        rejection: {
          reason: "seat-taken",
          conflicts: [{
            seat: { regionCodeValueId: YANGSAN, itemCodeValueId: 9500000000000021n, item: meat },
            regionLabel: null,
            holder: { workspaceId: dongwon, name: "동원축산" },
            holderEndsAt: at("2027-03-10T15:00:00Z"),
          }],
        },
      });
      expect(await passCount(api, odd)).toBe(0);
      expect(await seatRows(api, odd)).toEqual([]);

      // 다른 체계의 값은 지역으로 받지 않는다. 자리 없이 주는 발급(빈 목록)은 받는다 — 운영자·시험 계정용이다.
      expect(await run(admin.passes.grant({ ...base, workspaceId: odd, seats: [{ regionCodeValueId: NOT_AN_AREA, item: meat }] })))
        .toEqual({ kind: "rejected", rejection: { reason: "region-not-eligibility-area", regionCodeValueId: NOT_AN_AREA } });
      saved(await run(admin.passes.grant({ ...base, workspaceId: odd, seats: [] })));
      expect(await seatRows(api, odd)).toEqual([]);

      // 새 줄은 `active`만 쓰고, 사업자번호 claim은 쓰지 않으며, 바뀐 줄마다 기록을 남긴다.
      const [shape] = await owner.unsafe(`
        select (select array_agg(distinct state) from app.market_seat)::text as states,
               (select count(*) from app.seat_business_claim)::int as claims,
               (select array_agg(kind || ':' || reason_code) from app.market_seat_event)::text as events`);
      expect(shape as unknown).toEqual({ states: "{active}", claims: 0, events: "{activated:payment}" });
    });
  }, 120_000);

  test("같은 자리 동시 발급 둘 중 하나만 들어간다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      await owner.unsafe(seed);
      const operator = await principal(api);
      const first = await workspace(api, "첫째 계정");
      const second = await workspace(api, "둘째 계정");
      const admin = setup(api, new MovableClock(at("2026-12-11T03:00:00Z")));
      const grant = (workspaceId: bigint) => run(admin.passes.grant({
        actorPrincipalId: operator, workspaceId, length: { kind: "months", months: 1 }, reason: "payment", payerName: null, memo: null,
        seats: [{ regionCodeValueId: GIMHAE, item: noRestriction }],
      }));
      const outcomes = await Promise.all([grant(first), grant(second)]);
      expect(outcomes.map((outcome) => outcome.kind).sort()).toEqual(["rejected", "saved"]);
      const loser = outcomes.find((outcome) => outcome.kind === "rejected");
      expect(loser).toMatchObject({ rejection: { reason: "seat-taken" } });
      const [counts] = await owner.unsafe(`
        select (select count(*) from app.account_pass)::int as passes, (select count(*) from app.market_seat)::int as seats`);
      expect(counts as unknown).toEqual({ passes: 1, seats: 1 });
    });
  }, 120_000);

  test("미리 읽은 뒤 다른 쓰기가 같은 자리를 먼저 커밋하면 23P01로 이용권 줄까지 되돌리고 걸린 자리 전부를 알린다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      await owner.unsafe(seed);
      const operator = await principal(api);
      const rival = await workspace(api, "먼저 잡은 고객");
      const late = await workspace(api, "늦은 고객");
      const admin = setup(api, new MovableClock(at("2026-12-11T03:00:00Z")));
      let release!: () => void;
      const held = new Promise<void>((resolve) => { release = resolve; });
      // 다른 연결이 같은 자리 둘을 넣고 커밋을 미룬다. 발급의 미리 읽기는 커밋 전 줄을 보지 못해 통과하고, insert는 제약에서 기다린다.
      const rivalWrite = owner.begin(async (transaction) => {
        for (const item of ["9500000000000021", "9500000000000022"]) {
          await transaction.unsafe(`
            insert into app.market_seat (workspace_id, region_code_value_id, item_code_value_id, state, starts_at, ends_at, priority_started_at)
            values (${rival}, ${YANGSAN}, ${item}, 'active', '2026-12-01T00:00:00Z', '2027-06-01T00:00:00Z', '2026-12-01T00:00:00Z')`);
        }
        await held;
      });
      await new Promise((resolve) => setTimeout(resolve, 300));
      const grant = run(admin.passes.grant({
        actorPrincipalId: operator, workspaceId: late, length: { kind: "months", months: 1 }, reason: "payment", payerName: null, memo: null,
        seats: [{ regionCodeValueId: YANGSAN, item: poultry }, { regionCodeValueId: YANGSAN, item: meat }],
      }));
      await new Promise((resolve) => setTimeout(resolve, 500));
      release();
      await rivalWrite;
      const outcome = await grant;
      expect(outcome.kind).toBe("rejected");
      if (outcome.kind !== "rejected" || outcome.rejection.reason !== "seat-taken") throw new Error("seat-taken이 아님");
      expect(outcome.rejection.conflicts.map((conflict) => conflict.seat.item)).toEqual([meat, poultry]);
      expect(outcome.rejection.conflicts.every((conflict) => conflict.holder.workspaceId === rival)).toBe(true);
      expect(await passCount(api, late)).toBe(0);
      expect(await seatRows(api, late)).toEqual([]);
    });
  }, 120_000);

  test("연장·취소·해지 뒤 자리 끝이 이용권 끝과 같고, 쓰는 도중 더하고 뺄 수 있다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      await owner.unsafe(seed);
      const operator = await principal(api);
      const household = await workspace(api, "아버님 계정");
      const other = await workspace(api, "다른 고객");
      const clock = new MovableClock(at("2026-12-11T03:00:00Z"));
      const admin = setup(api, clock);
      const base = { actorPrincipalId: operator, reason: "payment" as const, payerName: null, memo: null };
      const lastEnd = async () => {
        const view = await run(admin.passes.read(household));
        return view.passes.filter((pass) => pass.canceledAt === null).map((pass) => pass.endsAt.toString()).sort().at(-1);
      };

      saved(await run(admin.passes.grant({
        ...base, workspaceId: household, length: { kind: "months", months: 1 }, seats: [{ regionCodeValueId: YANGSAN, item: meat }],
      })));
      // 쓰는 도중 자리 더하기는 지금부터 이용권 끝까지다. 이미 가진 자리는 쓰지 않고 그렇다고 답한다.
      clock.set("2026-12-15T03:00:00Z");
      const added = savedSeats(await run(admin.seats.add({ actorPrincipalId: operator, workspaceId: household, seat: { regionCodeValueId: GIMHAE, item: meat }, memo: null })));
      expect(added.seats.map((seat) => [seat.startsAt.toString(), seat.endsAt.toString()])).toEqual([
        ["2026-12-11T03:00:00Z", "2027-01-10T15:00:00Z"],
        ["2026-12-15T03:00:00Z", "2027-01-10T15:00:00Z"],
      ]);
      expect(await run(admin.seats.add({ actorPrincipalId: operator, workspaceId: household, seat: { regionCodeValueId: YANGSAN, item: meat }, memo: null })))
        .toEqual({ kind: "rejected", rejection: { reason: "seat-already-held" } });

      // 연장: 살아 있는 자리 둘이 새 이용권 끝까지 는다.
      saved(await run(admin.passes.extend({ ...base, workspaceId: household, length: { kind: "months", months: 3 } })));
      expect(await seatRows(api, household)).toEqual([
        [String(YANGSAN), "9500000000000021", "2027-04-10T15:00:00Z"],
        [String(GIMHAE), "9500000000000021", "2027-04-10T15:00:00Z"],
      ]);
      expect(await lastEnd()).toBe("2027-04-10T15:00:00Z");

      // 취소(연장 줄을 시작 전에 무름): 자리 끝이 남는 이용권 끝으로 돌아간다.
      const view = await run(admin.passes.read(household));
      const extension = view.passes.find((pass) => pass.cancelableUntil !== null)!;
      saved(await run(admin.passes.cancel({ actorPrincipalId: operator, workspaceId: household, accountPassId: extension.accountPassId })));
      expect((await seatRows(api, household)).map((row) => row[2])).toEqual(["2027-01-10T15:00:00Z", "2027-01-10T15:00:00Z"]);
      expect(await lastEnd()).toBe("2027-01-10T15:00:00Z");

      // 빼기: 그 줄만 지금 끝난다. 뺀 자리는 다른 고객이 바로 받을 수 있다.
      clock.set("2026-12-16T03:00:00Z");
      const gimhae = added.seats[1]!;
      savedSeats(await run(admin.seats.remove({
        actorPrincipalId: operator, workspaceId: household, marketSeatId: gimhae.marketSeatId, reason: "customer-request", memo: null,
      })));
      saved(await run(admin.passes.grant({
        ...base, workspaceId: other, length: { kind: "months", months: 1 }, seats: [{ regionCodeValueId: GIMHAE, item: meat }],
      })));

      // 해지: 남은 자리가 해지 시각에 잘리고, 이미 뺀 줄은 늘지 않는다.
      clock.set("2026-12-20T03:00:00Z");
      saved(await run(admin.passes.terminate({
        actorPrincipalId: operator, workspaceId: household, confirmWorkspaceId: household, point: { kind: "now" }, reason: "refund", memo: null,
      })));
      expect(await seatRows(api, household)).toEqual([
        [String(YANGSAN), "9500000000000021", "2026-12-20T03:00:00Z"],
        [String(GIMHAE), "9500000000000021", "2026-12-16T03:00:00Z"],
      ]);
      expect(await lastEnd()).toBe("2026-12-20T03:00:00Z");
      const [events] = await owner.unsafe(`
        select array_agg(event.kind || ':' || event.reason_code order by event.market_seat_event_id)::text as kinds
          from app.market_seat_event event join app.market_seat seat using (market_seat_id)
         where seat.workspace_id = ${household}`);
      expect(events!.kinds).toBe(
        "{activated:payment,activated:seat-added,extended:payment,extended:payment,corrected:pass-canceled,corrected:pass-canceled,revoked:customer-request,revoked:refund}",
      );
    });
  }, 120_000);

  test("끝난 고객 재발급은 지난 자리를 고른 채 새 줄을 쓰고, 일괄 연장은 자리가 걸린 계정만 빼고 연장한다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      await owner.unsafe(seed);
      const operator = await principal(api);
      const returning = await workspace(api, "돌아온 고객");
      const holder = await workspace(api, "그사이 받은 고객");
      const blocked = await workspace(api, "자리가 걸린 고객");
      const clean = await workspace(api, "걸린 자리 없는 고객");
      const clock = new MovableClock(at("2026-10-01T03:00:00Z"));
      const admin = setup(api, clock);
      const base = { actorPrincipalId: operator, reason: "payment" as const, payerName: null, memo: null, length: { kind: "months" as const, months: 1 } };

      saved(await run(admin.passes.grant({
        ...base, workspaceId: returning,
        seats: [{ regionCodeValueId: YANGSAN, item: meat }, { regionCodeValueId: YANGSAN, item: noRestriction }],
      })));
      clock.set("2026-12-11T03:00:00Z");
      // 고르지 않으면 지난 자리 둘을 새 기간으로 다시 잡는다. 지난 줄은 그대로 남는다.
      saved(await run(admin.passes.grant({ ...base, workspaceId: returning })));
      expect(await seatRows(api, returning)).toEqual([
        [String(YANGSAN), "9500000000000021", "2026-10-31T15:00:00Z"],
        [String(YANGSAN), "9500000000000031", "2026-10-31T15:00:00Z"],
        [String(YANGSAN), "9500000000000021", "2027-01-10T15:00:00Z"],
        [String(YANGSAN), "9500000000000031", "2027-01-10T15:00:00Z"],
      ]);

      // 자리가 걸린 계정: 연장할 구간에 다른 고객이 미리 잡아 둔 줄을 넣는다(잠금을 거치지 않은 옛 자리 쓰기를 흉내 낸다).
      saved(await run(admin.passes.grant({ ...base, workspaceId: blocked, seats: [{ regionCodeValueId: GIMHAE, item: poultry }] })));
      saved(await run(admin.passes.grant({ ...base, workspaceId: clean, seats: [{ regionCodeValueId: GIMHAE, item: meat }] })));
      await owner.unsafe(`
        insert into app.market_seat (workspace_id, region_code_value_id, item_code_value_id, state, starts_at, ends_at, priority_started_at)
        values (${holder}, ${GIMHAE}, 9500000000000022, 'active', '2027-01-10T15:00:00Z', '2027-02-10T15:00:00Z', '2027-01-10T15:00:00Z')`);
      const items = await run(admin.passes.bulkExtend({
        actorPrincipalId: operator, requestId: "8f9d6a52-1d2e-4a43-9a7e-6c3f7a0d0b11", workspaceIds: [blocked, clean], months: 1, reason: "payment", memo: null,
      }));
      expect(items.map((item) => item.kind)).toEqual(["rejected", "extended"]);
      expect(items[0]).toMatchObject({ rejection: { reason: "seat-taken", conflicts: [{ holder: { workspaceId: holder, name: "그사이 받은 고객" } }] } });
      expect(await passCount(api, blocked)).toBe(1);
      expect((await seatRows(api, clean)).map((row) => row[2])).toEqual(["2027-02-10T15:00:00Z"]);
    });
  }, 120_000);
});
