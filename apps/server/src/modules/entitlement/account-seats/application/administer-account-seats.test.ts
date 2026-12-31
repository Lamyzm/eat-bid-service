import { describe, expect, test } from "bun:test";
import { BadRequestException, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import type { AuctionItemAtom } from "@eatbid/contracts";
import { fixedClock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import { EffectRunner } from "../../../../platform/effect/effect-runner";
import type { TransactionHandle, UnitOfWork } from "../../../../platform/database/unit-of-work";
import type { OperatorTaskCustomerRecord } from "../../../account/application/operator-task-reader";
import type { EligibilityAreaCatalog } from "../../../procurement/application/eligibility-area-reader";
import { OperatorAccountSeatController } from "../presentation/http/operator-account-seat.controller";
import type { AccountSeatRecord, AccountSeatStore } from "./account-seat-store";
import { AdministerAccountSeats, SeatAreaNotSelectable } from "./administer-account-seats";

const now = Temporal.Instant.from("2027-01-01T04:00:00Z");
const scheme = "eat:eligibility-area";
const area = (codeValueId: bigint, code: string, label: string) => ({ codeValueId, code, scheme, label });
const busan = area(20n, "02000", "부산/전체");
const busanGu = area(21n, "02101", "부산/중구");
const gyeongnam = area(150n, "15000", "경남/전체");
const gimhae = area(153n, "15653", "경남/김해시");
const oldGwangju = area(50n, "05000", "광주/전체");
const catalog: EligibilityAreaCatalog = {
  scheme,
  groups: [{ all: busan, parts: [busanGu] }, { all: oldGwangju, parts: [] }, { all: gyeongnam, parts: [gimhae] }],
  areaCount: 5,
  unlabeledAreaCount: 0,
};

const seat = (accountSeatId: bigint, workspaceId: bigint, item: AuctionItemAtom, where = gimhae): AccountSeatRecord => ({
  accountSeatId, workspaceId, area: where, item, addedAt: now, addedByPrincipalId: 11n,
});

/** 저장소와 이웃 port를 흉내 낸다. SQL이 하는 일은 PostgreSQL 통합 시험이 본다. */
function setup(current: readonly AccountSeatRecord[], options: { readonly missing?: boolean; readonly broken?: boolean } = {}) {
  const added: Parameters<AccountSeatStore["add"]>[1][] = [];
  const described: (readonly bigint[])[] = [];
  const store: AccountSeatStore = {
    workspaceExists: async () => options.missing !== true,
    lockWorkspace: async () => options.missing !== true,
    current: async () => {
      if (options.broken === true) throw new Error("연결이 끊김");
      return current;
    },
    changes: async () => [],
    add: async (_transaction, input) => void added.push(input),
    remove: async (_transaction, input) => current.some((row) => row.accountSeatId === input.accountSeatId && row.workspaceId === input.workspaceId),
  };
  const unitOfWork: UnitOfWork = { run: (work) => work({} as TransactionHandle) };
  const administer = new AdministerAccountSeats(
    unitOfWork,
    unitOfWork,
    store,
    { listAreas: async () => catalog },
    {
      describeCustomers: async (ids) => {
        described.push(ids);
        return new Map(ids.map((id) => [id, { name: { kind: "business", name: `가나푸드 ${id}` } } as unknown as OperatorTaskCustomerRecord]));
      },
    },
    { standing: async () => ({ active: [4n, 5n], recentlyEnded: [], endsAt: new Map() }) },
    fixedClock(now),
  );
  return { administer, added, described, controller: new OperatorAccountSeatController(administer, new EffectRunner()) };
}

const run = <A, E>(effect: Effect.Effect<A, E>) => Effect.runPromise(effect);
const failure = <A, E>(effect: Effect.Effect<A, E>) => Effect.runPromise(Effect.flip(effect));

describe("운영자 계정 자리 use case", () => {
  test("같은 지역과 품목에 든 다른 계정만 이름과 이용 중 여부로 함께 알려 준다", async () => {
    const { administer, described } = setup([
      seat(1n, 4n, "육류"), seat(2n, 5n, "육류"), seat(3n, 6n, "육류"),
      seat(4n, 4n, "가금류"), seat(5n, 5n, "육류", busan),
    ]);
    const view = await run(administer.get(4n));
    expect(view.seats.map((row) => [row.accountSeatId, row.otherAccounts.map((other) => [other.workspaceId, other.active])])).toEqual([
      [1n, [[5n, true], [6n, false]]],
      [4n, []],
    ]);
    // 이름은 겹친 계정 것만 읽는다.
    expect(described).toEqual([[5n, 6n]]);
  });

  test("고를 지역은 시도마다 묶고, 고를 자리가 없는 시도는 묶음째 뺀다", async () => {
    const view = await run(setup([seat(1n, 4n, "육류"), seat(2n, 6n, "육류"), seat(3n, 4n, "육류", busan)]).administer.list());
    expect(view.areaGroups).toEqual([{ sido: busan, areas: [busan] }, { sido: gyeongnam, areas: [gimhae] }]);
    expect(view.occupied.map((row) => [row.areaCodeValueId, row.item, row.accounts.map((account) => account.workspaceId)])).toEqual([
      [gimhae.codeValueId, "육류", [4n, 6n]],
      [busan.codeValueId, "육류", [4n]],
    ]);
  });

  test("이미 다른 계정이 든 자리도 넣고, 고를 수 없는 지역이 하나라도 섞이면 아무것도 넣지 않는다", async () => {
    const { administer, added } = setup([seat(1n, 5n, "육류")]);
    const base = { workspaceId: 4n, items: ["육류"] as const, actorPrincipalId: 11n };
    // 시군구로 나누는 시도의 전체, 한 자리로 세는 시도의 시군구, 목록에 없는 값이다.
    for (const unselectable of [gyeongnam.codeValueId, busanGu.codeValueId, 999n]) {
      expect(await failure(administer.add({ ...base, areaCodeValueIds: [gimhae.codeValueId, unselectable] }))).toBeInstanceOf(SeatAreaNotSelectable);
    }
    expect(added).toEqual([]);
    await run(administer.add({ ...base, areaCodeValueIds: [gimhae.codeValueId, busan.codeValueId] }));
    expect(added).toEqual([{ ...base, areaCodeValueIds: [gimhae.codeValueId, busan.codeValueId], at: now }]);
  });
});

describe("운영자 계정 자리 HTTP 오류 번역", () => {
  const principal = { principalId: 11n, workspace: null } as unknown as Parameters<OperatorAccountSeatController["addSeats"]>[0];
  const caught = (work: Promise<unknown>) => work.then(() => "성공", (error: unknown) => error);

  test("고를 수 없는 지역은 400, 없는 계정과 남의 자리는 404, 저장소 장애는 503이다", async () => {
    const seats = [seat(1n, 5n, "육류")];
    const add = (setupResult: ReturnType<typeof setup>, areaId: string) =>
      caught(setupResult.controller.addSeats(principal, "4", { areaCodeValueIds: [areaId], items: ["육류"] }));
    expect(await add(setup(seats), "150")).toBeInstanceOf(BadRequestException);
    expect(await add(setup(seats, { missing: true }), "153")).toBeInstanceOf(NotFoundException);
    expect(await caught(setup(seats, { missing: true }).controller.readSeats("4"))).toBeInstanceOf(NotFoundException);
    // 1번 자리는 5번 계정 것이다.
    expect(await caught(setup(seats).controller.removeSeat(principal, "4", "1"))).toBeInstanceOf(NotFoundException);
    expect(await caught(setup(seats, { broken: true }).controller.listSeats())).toBeInstanceOf(ServiceUnavailableException);
  });

  test("id는 모두 글로, 시각은 UTC 글로 나간다", async () => {
    const response = await setup([seat(1n, 4n, "육류"), seat(2n, 5n, "육류")]).controller.readSeats("4");
    expect(response).toMatchObject({
      workspaceId: "4",
      seats: [{ accountSeatId: "1", area: { codeValueId: "153", code: "15653" }, addedByPrincipalId: "11", otherAccounts: [{ workspaceId: "5", active: true }] }],
      changes: [],
    });
    expect(response.asOf.startsWith("2027-01-01T04:00:00")).toBe(true);
  });
});
