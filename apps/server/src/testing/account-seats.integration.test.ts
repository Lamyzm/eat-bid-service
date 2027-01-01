// docker PostgreSQL이 필요한 통합 시험이다. 여기서만 확인되는 것은 API 역할의 실제 transaction이다. 고른 지역과 품목의 모든 짝이 들어가는지, 이미 든
// 자리를 다시 넣어도 줄이 늘지 않는지, 겹친 계정이 보이는지, 뺀 자리의 기록이 남는지를 본다(ADR 0152 결정 2·3).
import { describe, expect, test } from "bun:test";
import { drizzle } from "drizzle-orm/postgres-js";
import { Effect } from "effect";
import { fixedClock, Temporal } from "@eatbid/domain";

import { withAccountDatabase } from "../../fixtures/account.fixture";
import { BrowseOperatorCustomers } from "../modules/account/application/browse-operator-customers";
import { DrizzleAccountRepository, type AccountDatabase } from "../modules/account/infrastructure/drizzle/drizzle-account-repository";
import { DrizzleOperatorCustomerReader } from "../modules/account/infrastructure/drizzle/drizzle-operator-customer-reader";
import { DrizzleOperatorTaskReader } from "../modules/account/infrastructure/drizzle/drizzle-operator-task-reader";
import { AccountSeatNotFound, AdministerAccountSeats, SeatAreaNotSelectable } from "../modules/entitlement/account-seats/application/administer-account-seats";
import { DrizzleAccountSeatStore } from "../modules/entitlement/account-seats/infrastructure/drizzle/drizzle-account-seat-store";
import { DrizzlePassTaskReader } from "../modules/entitlement/infrastructure/drizzle/drizzle-pass-task-reader";
import type { SeatAssignmentDatabase } from "../modules/entitlement/infrastructure/drizzle/drizzle-seat-assignment-store";
import { DrizzleEligibilityAreaReader } from "../modules/procurement/infrastructure/drizzle/drizzle-eligibility-area-reader";
import type { AuctionReadDatabase } from "../modules/procurement/infrastructure/drizzle/drizzle-auction-reader";
import { createUnitOfWork } from "../platform/database/unit-of-work";

type Client = Parameters<Parameters<typeof withAccountDatabase>[0]>[0]["api"];

const BUSAN = 9101n;
const GYEONGNAM = 9102n;
const GIMHAE = 9103n;
const CHANGWON = 9104n;
const GWANGJU = 9106n;
const JEONNAM_GWANGJU = 9107n;
const GWANGSAN = 9108n;
const MOKPO = 9109n;
/** 참가제한지역이 아닌 체계의 값이다. 코드 글자가 같아도 자리로 고를 수 없다. */
const NOTICE_REGION = 9105n;

const seed = `
  insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy)
  overriding system value
  values (91, 'eat:eligibility-area', 'eat', 'immutable', 'open'), (92, 'eatbid:auction-item', 'eatbid', 'product-managed', 'effective-dated'),
         (93, 'eat:notice-region', 'eat', 'immutable', 'open');
  insert into core.code_value (code_value_id, code_scheme_id, code)
  overriding system value
  values (${BUSAN}, 91, '02000'), (${GYEONGNAM}, 91, '15000'), (${GIMHAE}, 91, '15653'), (${CHANGWON}, 91, '15714'),
         (${GWANGJU}, 91, '05000'), (${JEONNAM_GWANGJU}, 91, '18000'), (${GWANGSAN}, 91, '18060'), (${MOKPO}, 91, '18577'),
         (${NOTICE_REGION}, 93, '15653'), (9201, 92, '가금류'), (9202, 92, '육류');`;

/** 활성 build 하나가 코드마다 미리 센 줄이다. 끝난 build의 줄은 어느 응답에도 나오면 안 된다. */
const yearCounts = `
  insert into ingest.source_release (source_release_id, source, release_name, status, as_of)
  values ('0f8fad5b-d9cb-469f-a165-70867728950e', 'eat-900', 'release-900', 'planned', '2026-12-30T15:00:00Z'),
         ('7c9e6679-7425-40de-944b-e07fc1f90ae7', 'eat-901', 'release-901', 'planned', '2026-12-31T15:00:00Z');
  insert into mart.build (build_id, mart_name, source_release_id, calc_version, builder_version, region_scheme, status, as_of, started_at)
  overriding system value
  values (900, 'eligibility_round', '0f8fad5b-d9cb-469f-a165-70867728950e', 'v1', repeat('a', 40), 'eat:eligibility-area', 'building', '2026-12-30T15:00:00Z', '2026-12-30T15:00:00Z'),
         (901, 'eligibility_round', '7c9e6679-7425-40de-944b-e07fc1f90ae7', 'v1', repeat('a', 40), 'eat:eligibility-area', 'building', '2026-12-31T15:00:00Z', '2026-12-31T15:00:00Z');
  insert into mart.eligibility_area_period_summary
    (build_id, eligibility_area_code_value_id, period, period_from_kst, period_through_kst, round_count, organization_count, awarded_round_count, bid_count, below_floor_bid_count)
  values (900, ${GIMHAE}, '12m', '2025-12-31', '2026-12-30', 999, 1, 0, 0, 0),
         (901, ${GIMHAE}, '12m', '2026-01-01', '2026-12-31', 12, 1, 0, 0, 0), (901, ${GIMHAE}, '6m', '2026-07-01', '2026-12-31', 5, 1, 0, 0, 0),
         (901, ${GYEONGNAM}, '12m', '2026-01-01', '2026-12-31', 70, 1, 0, 0, 0), (901, ${BUSAN}, '12m', '2026-01-01', '2026-12-31', 40, 1, 0, 0, 0),
         (901, ${GWANGJU}, '12m', '2026-01-01', '2026-12-31', 2, 1, 0, 0, 0), (901, ${GWANGSAN}, '12m', '2026-01-01', '2026-12-31', 30, 1, 0, 0, 0);
  update mart.build set status = 'verified', computed_at = '2026-12-31T16:00:00Z', row_count = 5 where build_id = 901;
  update mart.build set status = 'active', activated_at = '2026-12-31T16:01:00Z' where build_id = 901;`;

const run = <A, E>(effect: Effect.Effect<A, E>) => Effect.runPromise(effect);
const failure = <A, E>(effect: Effect.Effect<A, E>) => Effect.runPromise(Effect.flip(effect));

function seatsAt(api: Client, now: string) {
  const database = drizzle({ client: api });
  const unitOfWork = createUnitOfWork({ transaction: (work) => database.transaction((transaction) => work(transaction)) });
  return new AdministerAccountSeats(
    unitOfWork,
    unitOfWork,
    new DrizzleAccountSeatStore(),
    new DrizzleEligibilityAreaReader(database as unknown as AuctionReadDatabase),
    new DrizzleOperatorTaskReader(database as unknown as AccountDatabase),
    new DrizzlePassTaskReader(database as unknown as SeatAssignmentDatabase),
    fixedClock(Temporal.Instant.from(now)),
  );
}

async function customer(api: Client, subject: string) {
  const accounts = new DrizzleAccountRepository(drizzle({ client: api }) as unknown as AccountDatabase);
  const account = await accounts.initializeAccount({ subject, workspaceName: "내 워크스페이스" });
  return { workspaceId: account.workspace.workspaceId, principalId: account.principalId };
}

const FIRST = "2027-01-01T01:00:00Z";
const LATER = "2027-01-02T01:00:00Z";

describe("계정 자리 PostgreSQL 저장", () => {
  test("고른 지역과 품목의 모든 짝에 넣고, 이미 든 자리는 처음 넣은 기록 그대로 둔다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      await owner.unsafe(seed);
      const operator = await customer(api, "seats-operator");
      const account = await customer(api, "seats-first");
      const base = { workspaceId: account.workspaceId, actorPrincipalId: operator.principalId };

      const added = await run(seatsAt(api, FIRST).add({ ...base, areaCodeValueIds: [GIMHAE, BUSAN], items: ["육류", "가금류"] }));
      // 지역 코드 순이고, 같은 지역 안에서는 글자 순이 아니라 화면이 그리는 품목 순이다.
      expect(added.seats.map((seat) => [seat.area.code, seat.item])).toEqual([
        ["02000", "육류"], ["02000", "가금류"], ["15653", "육류"], ["15653", "가금류"],
      ]);
      expect(added.changes.map((change) => change.kind)).toEqual(["added", "added", "added", "added"]);

      // 두 자리는 이미 들어 있고 두 자리가 새것이다. 같은 id를 두 번 골라도 한 번이다.
      const again = await run(seatsAt(api, LATER).add({ ...base, areaCodeValueIds: [GIMHAE, CHANGWON, CHANGWON], items: ["육류", "가금류"] }));
      expect(again.seats).toHaveLength(6);
      expect(again.seats.filter((seat) => seat.area.codeValueId === GIMHAE).map((seat) => seat.addedAt.toString())).toEqual([FIRST, FIRST]);
      expect(again.changes).toHaveLength(6);
    });
  }, 120_000);

  test("다른 계정이 든 자리에도 들어가고, 두 계정 모두 서로를 이용 중 여부와 함께 본다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      await owner.unsafe(seed);
      const operator = await customer(api, "seats-operator");
      const [one, two] = [await customer(api, "seats-one"), await customer(api, "seats-two")];
      await owner`
        insert into app.account_pass (workspace_id, starts_at, ends_at, reason, created_at)
        values (${one.workspaceId.toString()}, '2026-12-01T00:00:00Z', '2027-01-31T15:00:00Z', 'payment', '2026-12-01T00:00:00Z')`;
      const seats = seatsAt(api, FIRST);
      const input = { areaCodeValueIds: [GIMHAE], items: ["육류"] as const, actorPrincipalId: operator.principalId };
      expect((await run(seats.add({ ...input, workspaceId: one.workspaceId }))).seats[0]?.otherAccounts).toEqual([]);
      const second = await run(seats.add({ ...input, workspaceId: two.workspaceId }));
      expect(second.seats[0]?.otherAccounts).toMatchObject([{ workspaceId: one.workspaceId, active: true }]);
      expect((await run(seats.get(one.workspaceId))).seats[0]?.otherAccounts).toMatchObject([{ workspaceId: two.workspaceId, active: false }]);

      // 미리 센 mart가 아직 없으면 0건이 아니라 없는 것이다. 활성 build가 생기면 그 build의 12달 줄만 읽는다.
      expect((await run(seats.list())).auctionCounts).toBeNull();
      await owner.unsafe(yearCounts);
      const all = await run(seats.list());
      expect(all.auctionCounts).toMatchObject({ lineage: { buildId: 901n }, fromKst: "2026-01-01", throughKst: "2026-12-31" });
      // 경남 전체로 열린 공고는 김해와 창원에 모두 열리므로 두 자리에 같은 수가 따로 실린다.
      const whole = (codeValueId: bigint, auctionCount: number) => ({ area: expect.objectContaining({ codeValueId }), auctionCount });
      expect(all.auctionCounts?.areas).toEqual([
        { areaCodeValueId: BUSAN, auctionCount: 40, wholeSido: null },
        { areaCodeValueId: GWANGJU, auctionCount: 30, wholeSido: whole(JEONNAM_GWANGJU, 0) },
        { areaCodeValueId: GIMHAE, auctionCount: 12, wholeSido: whole(GYEONGNAM, 70) },
        { areaCodeValueId: CHANGWON, auctionCount: 0, wholeSido: whole(GYEONGNAM, 70) },
        { areaCodeValueId: MOKPO, auctionCount: 0, wholeSido: whole(JEONNAM_GWANGJU, 0) },
      ]);
      expect(all.areaGroups.map((group) => [group.sido.code, group.areas.map((area) => area.code)])).toEqual([
        ["02000", ["02000"]], ["05000", ["05000"]], ["15000", ["15653", "15714"]], ["18000", ["18577"]],
      ]);
      expect(all.occupied.map((seat) => [seat.areaCodeValueId, seat.item, seat.accounts.map((account) => account.workspaceId)])).toEqual([
        [GIMHAE, "육류", [one.workspaceId, two.workspaceId]],
      ]);
    });
  }, 120_000);

  test("뺀 자리는 지금 자리에서 빠지고 기록에 남으며, 다시 빼도 처음 뺀 기록 그대로이고 다시 넣을 수 있다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      await owner.unsafe(seed);
      const operator = await customer(api, "seats-operator");
      const [account, stranger] = [await customer(api, "seats-first"), await customer(api, "seats-stranger")];
      const base = { workspaceId: account.workspaceId, actorPrincipalId: operator.principalId };
      const input = { ...base, areaCodeValueIds: [GIMHAE], items: ["육류"] as const };
      const accountSeatId = (await run(seatsAt(api, LATER).add(input))).seats[0]!.accountSeatId;

      expect(await failure(seatsAt(api, LATER).remove({ ...base, workspaceId: stranger.workspaceId, accountSeatId }))).toBeInstanceOf(AccountSeatNotFound);
      // 서버 시계가 어긋나 뺀 때가 넣은 때보다 이르게 와도 넣은 때로 맞춘다.
      const removed = await run(seatsAt(api, FIRST).remove({ ...base, accountSeatId }));
      expect(removed.seats).toEqual([]);
      expect(removed.changes.map((change) => [change.kind, change.changedAt.toString(), change.actorPrincipalId])).toEqual([
        ["removed", LATER, operator.principalId], ["added", LATER, operator.principalId],
      ]);
      const twice = await run(seatsAt(api, "2027-01-05T01:00:00Z").remove({ ...base, actorPrincipalId: stranger.principalId, accountSeatId }));
      expect(twice.changes).toEqual(removed.changes);

      const back = await run(seatsAt(api, "2027-01-06T01:00:00Z").add(input));
      expect(back.seats).toHaveLength(1);
      expect(back.changes.map((change) => change.kind)).toEqual(["added", "removed", "added"]);
    });
  }, 120_000);

  test("고객 목록은 지금 든 지역을 한 번씩 싣고, 이용 중인데 지역이 없는 고객만 따로 거르고 센다(#1600)", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      await owner.unsafe(seed);
      const placed = await customer(api, "list-placed");
      const [emptied, idle] = [await customer(api, "list-emptied"), await customer(api, "list-idle")];
      for (const { workspaceId } of [placed, emptied]) {
        await owner`
          insert into app.account_pass (workspace_id, starts_at, ends_at, reason, created_at)
          values (${workspaceId.toString()}, '2026-12-01T00:00:00Z', '2027-01-31T15:00:00Z', 'payment', '2026-12-01T00:00:00Z')`;
      }
      const seats = seatsAt(api, FIRST);
      const base = { actorPrincipalId: placed.principalId };
      await run(seats.add({ ...base, workspaceId: placed.workspaceId, areaCodeValueIds: [GIMHAE, BUSAN], items: ["육류", "가금류"] }));
      // 넣었다가 뺀 고객은 지금 맡은 지역이 없다.
      const { accountSeatId } = (await run(seats.add({ ...base, workspaceId: emptied.workspaceId, areaCodeValueIds: [GIMHAE], items: ["육류"] }))).seats[0]!;
      await run(seats.remove({ ...base, workspaceId: emptied.workspaceId, accountSeatId }));

      const reader = new DrizzleOperatorCustomerReader(drizzle({ client: api }) as unknown as AccountDatabase);
      const browse = new BrowseOperatorCustomers(reader, fixedClock(Temporal.Instant.from(LATER)));
      const listing = { state: "all", changed: "all", sort: "number", page: 1 } as const;
      const all = await run(browse.list(listing));
      expect(all.items.map((item) => [item.workspaceId, item.seatAreas.map((area) => area.code)])).toEqual([
        [placed.workspaceId, ["02000", "15653"]], [emptied.workspaceId, []], [idle.workspaceId, []],
      ]);
      expect(all.counts).toMatchObject({ all: 3, active: 2, noArea: 1 });
      const noArea = await run(browse.list({ ...listing, state: "no-area" }));
      expect([noArea.total, noArea.items.map((item) => item.workspaceId)]).toEqual([1, [emptied.workspaceId]]);
      // 점검 계정은 이용권이 있어도 지역을 정할 고객이 아니다(ADR 0151).
      const probe = await customer(api, "list-probe");
      await owner`
        insert into app.account_pass (workspace_id, starts_at, ends_at, reason, created_at)
        values (${probe.workspaceId.toString()}, '2026-12-01T00:00:00Z', '2027-01-31T15:00:00Z', 'payment', '2026-12-01T00:00:00Z')`;
      expect((await run(browse.list({ ...listing, state: "no-area" }))).total).toBe(2);
      await owner`update app.workspace set kind = 'probe' where workspace_id = ${probe.workspaceId.toString()}`;
      const withProbe = await run(browse.list({ ...listing, state: "no-area" }));
      expect([withProbe.total, withProbe.counts.noArea]).toEqual([1, 1]);
      // 끝보다 뒤 쪽은 줄이 없어 칩 수에서 전체 수를 읽는다.
      expect((await run(browse.list({ ...listing, state: "no-area", page: 2 }))).total).toBe(1);
    });
  }, 120_000);

  test("체험 계정은 고객과 같은 자리에 넣고 빼지만, 고객의 자리와 겹침에는 나오지 않는다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      await owner.unsafe(seed);
      const operator = await customer(api, "trial-operator");
      const trial = await customer(api, "trial-seats");
      await owner`update app.workspace set kind = 'trial' where workspace_id = ${trial.workspaceId.toString()}`;
      const seats = seatsAt(api, FIRST);
      const input = { areaCodeValueIds: [GIMHAE], items: ["육류"] as const, actorPrincipalId: operator.principalId };
      await run(seats.add({ ...input, workspaceId: operator.workspaceId }));

      const placed = await run(seats.add({ ...input, workspaceId: trial.workspaceId }));
      expect(placed.seats.map((seat) => seat.otherAccounts.map((other) => other.workspaceId))).toEqual([[operator.workspaceId]]);
      const own = await run(seats.get(operator.workspaceId));
      expect(own.seats.map((seat) => seat.otherAccounts)).toEqual([[]]);
      expect((await run(seats.list())).occupied.map((seat) => seat.accounts.map((account) => account.workspaceId))).toEqual([[operator.workspaceId]]);

      const removed = await run(seats.remove({ workspaceId: trial.workspaceId, accountSeatId: placed.seats[0]!.accountSeatId, actorPrincipalId: operator.principalId }));
      expect([removed.seats, removed.changes.map((change) => change.kind)]).toEqual([[], ["removed", "added"]]);
    });
  }, 120_000);

  test("고를 수 없는 지역이 섞이거나 계정이 없거나 품목 코드가 없으면 한 줄도 남지 않는다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      await owner.unsafe(seed);
      const operator = await customer(api, "seats-operator");
      const seats = seatsAt(api, FIRST);
      const input = { workspaceId: operator.workspaceId, areaCodeValueIds: [GIMHAE], items: ["육류"] as const, actorPrincipalId: operator.principalId };
      for (const unselectable of [GYEONGNAM, NOTICE_REGION, JEONNAM_GWANGJU, GWANGSAN]) {
        expect(await failure(seats.add({ ...input, areaCodeValueIds: [GIMHAE, unselectable] }))).toBeInstanceOf(SeatAreaNotSelectable);
      }
      expect(await failure(seats.add({ ...input, workspaceId: 999_999n }))).toBeInstanceOf(AccountSeatNotFound);
      expect(await failure(seats.get(999_999n))).toBeInstanceOf(AccountSeatNotFound);
      // 속도 점검 계정은 고객이 아니라 자리에 넣을 수 없다(ADR 0151).
      const probe = await customer(api, "seats-probe");
      await owner`update app.workspace set kind = 'probe' where workspace_id = ${probe.workspaceId.toString()}`;
      expect(await failure(seats.add({ ...input, workspaceId: probe.workspaceId }))).toBeInstanceOf(AccountSeatNotFound);
      expect(await failure(seats.get(probe.workspaceId))).toBeInstanceOf(AccountSeatNotFound);
      // 시드에 넣지 않은 품목이다. 있는 품목만 넣고 성공으로 끝나면 안 된다.
      expect(await failure(seats.add({ ...input, items: ["육류", "수산물"] }))).toMatchObject({ code: "DEPENDENCY_UNAVAILABLE" });
      expect(await owner`select 1 from app.account_seat`).toHaveLength(0);
    });
  }, 120_000);
});
