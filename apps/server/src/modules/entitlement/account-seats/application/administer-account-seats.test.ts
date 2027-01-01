import { describe, expect, test } from "bun:test";
import { BadRequestException, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { maxAccountSeatChanges, operatorAccountSeatV1Operations, type AuctionItemAtom } from "@eatbid/contracts";
import { fixedClock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import { EffectRunner } from "../../../../platform/effect/effect-runner";
import type { TransactionHandle, UnitOfWork } from "../../../../platform/database/unit-of-work";
import type { OperatorTaskCustomerRecord } from "../../../account/application/operator-task-reader";
import type { EligibilityAreaCatalog, EligibilityAreaYearCountsRecord } from "../../../procurement/application/eligibility-area-reader";
import { OperatorAccountSeatController } from "../presentation/http/operator-account-seat.controller";
import { kstDate } from "../../../procurement/domain/kst-day";
import type { AccountSeatChangeRecord, AccountSeatRecord, AccountSeatStore } from "./account-seat-store";
import { AdministerAccountSeats, SeatAreaNotSelectable } from "./administer-account-seats";

const now = Temporal.Instant.from("2027-01-01T04:00:00Z");
const scheme = "eat:eligibility-area";
const area = (codeValueId: bigint, code: string, label: string) => ({ codeValueId, code, scheme, label });
const busan = area(20n, "02000", "부산/전체");
const busanGu = area(21n, "02101", "부산/중구");
const gyeongnam = area(150n, "15000", "경남/전체");
const gimhae = area(153n, "15653", "경남/김해시");
const gwangju = area(50n, "05000", "광주/전체");
const jeonnamGwangju = area(180n, "18000", "전남광주/전체");
const gwangjuGu = area(181n, "18060", "전남광주/광산구");
const mokpo = area(182n, "18577", "전남광주/목포시");
const oldJeonnam = area(130n, "13000", "전남/전체");
const catalog: EligibilityAreaCatalog = {
  scheme,
  groups: [
    { all: busan, parts: [busanGu] },
    { all: gwangju, parts: [] },
    { all: oldJeonnam, parts: [] },
    { all: gyeongnam, parts: [gimhae] },
    { all: jeonnamGwangju, parts: [mokpo, gwangjuGu] },
  ],
  areaCount: 9,
  unlabeledAreaCount: 0,
};

const yearCounts: EligibilityAreaYearCountsRecord = {
  lineage: { buildId: 9n, sourceReleaseId: "0f8fad5b-d9cb-469f-a165-70867728950e", calcVersion: "v1", computedAt: now, coverage: "complete", regionScheme: scheme },
  fromKst: kstDate("2026-01-01"),
  throughKst: kstDate("2026-12-31"),
  areas: [
    { code: "02000", auctionCount: 40 }, { code: "02101", auctionCount: 3 },
    { code: "05000", auctionCount: 2 }, { code: "15000", auctionCount: 70 }, { code: "15653", auctionCount: 12 },
    { code: "18060", auctionCount: 30 }, { code: "18061", auctionCount: 29 },
  ],
};

const seat = (accountSeatId: bigint, workspaceId: bigint, item: AuctionItemAtom, where = gimhae): AccountSeatRecord => ({
  accountSeatId, workspaceId, area: where, item, addedAt: now, addedByPrincipalId: 11n,
});

/** 저장소와 이웃 port를 흉내 낸다. SQL이 하는 일은 PostgreSQL 통합 시험이 본다. */
function setup(current: readonly AccountSeatRecord[], options: { readonly missing?: boolean; readonly broken?: boolean; readonly changes?: readonly AccountSeatChangeRecord[]; readonly noBuild?: boolean; readonly more?: EligibilityAreaYearCountsRecord["areas"] } = {}) {
  const added: Parameters<AccountSeatStore["add"]>[1][] = [];
  const described: (readonly bigint[])[] = [];
  const store: AccountSeatStore = {
    customerExists: async () => options.missing !== true,
    current: async () => {
      if (options.broken === true) throw new Error("연결이 끊김");
      return current;
    },
    changes: async (_transaction, _workspaceId, limit) => (options.changes ?? []).slice(0, limit),
    add: async (_transaction, input) => void added.push(input),
    remove: async (_transaction, input) => current.some((row) => row.accountSeatId === input.accountSeatId && row.workspaceId === input.workspaceId),
  };
  /** 어느 transaction이 언제 끝났는지다. 응답은 쓰기를 커밋한 뒤의 읽기에서 나와야 한다. */
  const transactions: string[] = [];
  const unitOfWork = (kind: string): UnitOfWork => ({
    run: async (work) => {
      const result = await work({} as TransactionHandle);
      transactions.push(kind);
      return result;
    },
  });
  const administer = new AdministerAccountSeats(
    unitOfWork("읽기"),
    unitOfWork("쓰기"),
    store,
    { listAreas: async () => catalog, yearCounts: async () => options.noBuild === true ? null : { ...yearCounts, areas: [...yearCounts.areas, ...options.more ?? []] } },
    {
      describeCustomers: async (ids) => {
        described.push(ids);
        return new Map(ids.map((id) => [id, { name: { kind: "business", label: `예시푸드 ${id}`, otherBusinessCount: 0 } } as unknown as OperatorTaskCustomerRecord]));
      },
    },
    { standing: async () => ({ active: [4n, 5n], recentlyEnded: [], endsAt: new Map() }) },
    fixedClock(now),
  );
  return { administer, added, described, transactions, controller: new OperatorAccountSeatController(administer, new EffectRunner()) };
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

  test("바꾼 기록이 상한을 넘으면 새것부터 상한까지만 싣고 더 있다고 알린다", async () => {
    const change: AccountSeatChangeRecord = { kind: "added", area: gimhae, item: "육류", changedAt: now, actorPrincipalId: 11n };
    const view = (count: number) => run(setup([], { changes: Array.from({ length: count }, () => change) }).administer.get(4n));
    expect([(await view(maxAccountSeatChanges)).changes.length, (await view(maxAccountSeatChanges)).changesTruncated]).toEqual([maxAccountSeatChanges, false]);
    expect([(await view(maxAccountSeatChanges + 1)).changes.length, (await view(maxAccountSeatChanges + 1)).changesTruncated]).toEqual([maxAccountSeatChanges, true]);
  });

  test("고를 지역은 시도마다 묶고, 광주는 구가 아니라 하나로 나오며, 고를 자리가 없는 시도는 묶음째 뺀다", async () => {
    const view = await run(setup([seat(1n, 4n, "육류"), seat(2n, 6n, "육류"), seat(3n, 4n, "육류", busan)]).administer.list());
    expect(view.areaGroups).toEqual([
      { sido: busan, areas: [busan] }, { sido: gwangju, areas: [gwangju] }, { sido: gyeongnam, areas: [gimhae] }, { sido: jeonnamGwangju, areas: [mokpo] },
    ]);
    expect(view.occupied.map((row) => [row.areaCodeValueId, row.item, row.accounts.map((account) => account.workspaceId)])).toEqual([
      [gimhae.codeValueId, "육류", [4n, 6n]],
      [busan.codeValueId, "육류", [4n]],
    ]);
  });

  test("지역마다 최근 12달 공고 수는 한 자리에 드는 코드를 더하지 않고 가장 많은 코드의 수를 쓴다", async () => {
    const { auctionCounts } = await run(setup([]).administer.list());
    // 부산은 전체와 구를, 광주는 구 다섯을 더하면 같은 공고를 여러 번 센다. 경남 전체로만 열린 70건은 김해에 더하지 않는다. 목포는 공고가 없어 0이다.
    expect(auctionCounts?.areas.map(({ areaCodeValueId, auctionCount }) => ({ areaCodeValueId, auctionCount }))).toEqual([
      { areaCodeValueId: busan.codeValueId, auctionCount: 40 },
      { areaCodeValueId: gwangju.codeValueId, auctionCount: 30 },
      { areaCodeValueId: gimhae.codeValueId, auctionCount: 12 },
      { areaCodeValueId: mokpo.codeValueId, auctionCount: 0 },
    ]);
    expect([auctionCounts?.fromKst, auctionCounts?.throughKst].map(String)).toEqual(["2026-01-01", "2026-12-31"]);
    // 미리 센 값이 아직 없으면 모두 0건이라고 하지 않는다.
    expect((await run(setup([], { noBuild: true }).administer.list())).auctionCounts).toBeNull();
  });

  test("자리에도 열리는 시도 전체의 공고 수를 따로 싣고, 전체 코드 둘이 덮는 전남 자리는 공고가 많은 코드 하나만 쓴다", async () => {
    const wholeOf = async (options: Parameters<typeof setup>[1]) =>
      (await run(setup([], options).administer.list())).auctionCounts?.areas.map((area) => [area.areaCodeValueId, area.wholeSido]);
    // 부산은 시도 전체가 곧 자기 자리다. 전남광주 전체는 공고가 없었어도 광주와 목포에 열리는 코드라 0건으로 싣는다.
    expect(await wholeOf({})).toEqual([
      [busan.codeValueId, null],
      [gwangju.codeValueId, { area: jeonnamGwangju, auctionCount: 0 }],
      [gimhae.codeValueId, { area: gyeongnam, auctionCount: 70 }],
      [mokpo.codeValueId, { area: jeonnamGwangju, auctionCount: 0 }],
    ]);
    const mokpoOf = async (old: number, current: number) =>
      (await wholeOf({ more: [{ code: "13000", auctionCount: old }, { code: "18000", auctionCount: current }] }))?.at(-1);
    expect(await mokpoOf(22, 9)).toEqual([mokpo.codeValueId, { area: oldJeonnam, auctionCount: 22 }]);
    expect(await mokpoOf(9, 9)).toEqual([mokpo.codeValueId, { area: jeonnamGwangju, auctionCount: 9 }]);
  });

  test("이미 다른 계정이 든 자리도 넣고, 고를 수 없는 지역이 하나라도 섞이면 아무것도 넣지 않는다", async () => {
    const { administer, added, transactions } = setup([seat(1n, 5n, "육류")]);
    const base = { workspaceId: 4n, items: ["육류"] as const, actorPrincipalId: 11n };
    // 시군구로 나누는 도의 전체, 한 자리로 세는 시도의 구, 광주 한 자리에 드는 구, 목록에 없는 값이다.
    for (const unselectable of [gyeongnam.codeValueId, busanGu.codeValueId, gwangjuGu.codeValueId, 999n]) {
      expect(await failure(administer.add({ ...base, areaCodeValueIds: [gimhae.codeValueId, unselectable] }))).toBeInstanceOf(SeatAreaNotSelectable);
    }
    expect(added).toEqual([]);
    await run(administer.add({ ...base, areaCodeValueIds: [gimhae.codeValueId, busan.codeValueId] }));
    expect(added).toEqual([{ ...base, areaCodeValueIds: [gimhae.codeValueId, busan.codeValueId], at: now }]);
    // 쓰기 transaction 안에서 읽어 답하면 두 운영자가 동시에 넣은 겹침이 두 응답 모두에서 빠진다.
    expect(transactions).toEqual(["쓰기", "읽기"]);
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
    const broken = await caught(setup(seats, { broken: true }).controller.listSeats({}));
    expect(broken).toBeInstanceOf(ServiceUnavailableException);
    // 오류 필터가 로그에 남기는 원인이다. 없으면 품목 코드가 빠진 것과 DB 장애가 똑같이 보인다.
    expect((broken as ServiceUnavailableException).cause).toMatchObject({ code: "DEPENDENCY_UNAVAILABLE", cause: { message: "연결이 끊김" } });
  });

  test("id는 모두 글로, 시각은 UTC 글로 나간다", async () => {
    const rows = [seat(1n, 4n, "육류"), seat(2n, 5n, "육류")];
    const response = await setup(rows).controller.readSeats("4");
    // 화면은 이 schema로 응답을 읽는다. 칸 하나가 빠지면 화면 전체가 오류가 된다.
    expect<unknown>(operatorAccountSeatV1Operations.getOperatorAccountSeats.successResponses[200].schema.parse(response)).toEqual(response);
    expect(response).toMatchObject({
      workspaceId: "4",
      seats: [{ accountSeatId: "1", area: { codeValueId: "153", code: "15653" }, addedByPrincipalId: "11", otherAccounts: [{ accountSeatId: "2", workspaceId: "5", name: { kind: "business", label: "예시푸드 5" }, active: true }] }],
      changes: [],
    });
    expect(response.asOf.startsWith("2027-01-01T04:00:00")).toBe(true);
    const all = await setup(rows).controller.listSeats({ include: "whole-sido" });
    expect<unknown>(operatorAccountSeatV1Operations.listOperatorSeats.successResponses[200].schema.parse(all)).toEqual(all);
    expect(all.auctionCounts).toMatchObject({ period: { fromKst: "2026-01-01", throughKst: "2026-12-31" }, lineage: { buildId: "9" } });
    expect(all.occupied).toMatchObject([{ areaCodeValueId: "153", item: "육류", accounts: [{ accountSeatId: "1" }, { accountSeatId: "2" }] }]);
  });

  test("시도 전체의 공고 수는 물은 요청에만 싣고, 묻지 않으면 key째 뺀다", async () => {
    const gimhaeRow = async (query: Parameters<ReturnType<typeof setup>["controller"]["listSeats"]>[0]) =>
      (await setup([]).controller.listSeats(query)).auctionCounts?.areas.find((row) => row.areaCodeValueId === "153");
    expect(await gimhaeRow({ include: "whole-sido" })).toEqual({
      areaCodeValueId: "153",
      auctionCount: 12,
      wholeSido: { area: { codeValueId: "150", code: "15000", scheme, label: "경남/전체" }, auctionCount: 70 },
    });
    // 배포 사이의 옛 화면은 모르는 key가 하나라도 오면 응답 전체를 버린다.
    expect(Object.keys((await gimhaeRow({}))!)).toEqual(["areaCodeValueId", "auctionCount"]);
  });
});
