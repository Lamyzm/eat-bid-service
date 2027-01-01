import { describe, expect, test } from "bun:test";
import { myValueMethodWinsV1ResponseSchema } from "@eatbid/contracts";
import { bidRate, canonicalDecimal, fixedClock, krw, observedBidRate, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import { createUnitOfWork } from "../../../platform/database/unit-of-work";
import type { RegisteredBusinessRecord } from "../../account/application/account-repository";
import type { RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import type { SelectableValueModel } from "../domain/value-model-selection";
import { toMyValueMethodWinsResponse } from "../presentation/http/my-value-method-wins.presenter";
import type { FirmReplayRecord, ReplayRoundRecord, ReplayValueReader } from "./auction-ledger-replay";
import type { AuctionLedgerFactRecord, AuctionLedgerReader, AuctionLedgerWindow } from "./auction-ledger-reader";
import { GetMyValueMethodWins, ValueMethodCursorUnknown, type GetMyValueMethodWinsInput, type MyValueMethodWinsRecord } from "./get-my-value-method-wins";
import type { MyAuctionLedgerReader } from "./my-auction-ledger-reader";
import { MyResultTallyReader } from "./my-result-tallies";
import type { ResultPeriodReader } from "./result-period-reader";
import { AccountReplayValues } from "../shared/value-split/application/account-replay-values";

const WORKSPACE = 4n;
/** 2026-12-03 12:00 KST다. 구간을 고르지 않으면 2026-01~2026-12다. */
const NOW = Temporal.Instant.from("2026-12-03T03:00:00Z");

const business = (registeredBusinessId: bigint, supplierPartyId: bigint): RegisteredBusinessRecord => ({
  registeredBusinessId,
  businessNumber: "9000000016",
  registeredAt: Temporal.Instant.from("2026-01-10T02:25:00Z"),
  supplier: { kind: "linked", supplierPartyId },
  location: null,
});

function fact(auctionAttemptId: bigint, supplierPartyId: bigint, openedAt: string, overrides: Partial<AuctionLedgerFactRecord> = {}): AuctionLedgerFactRecord {
  return {
    auctionAttemptId,
    supplierPartyId,
    openedAt: Temporal.Instant.from(openedAt),
    organizationId: 41n,
    organizationLabel: `학교-${auctionAttemptId}`,
    displayBidNo: `B-${auctionAttemptId}`,
    title: "축산물 구매",
    baseAmount: krw(canonicalDecimal("1000000.00", 2)),
    plannedAmount: krw(canonicalDecimal("990000.00", 2)),
    floorRate: bidRate(canonicalDecimal("90.000", 3)),
    rosterObserved: true,
    bidderCount: 9,
    lowestValidRate: observedBidRate("90.002"),
    lowestValidAmount: null,
    ownBidCount: 1,
    ownLowestRate: observedBidRate("89.100"),
    ownLowestAmount: null,
    ownLowestValidRate: null,
    validSupplierCount: 2,
    soloBid: "not-allowed",
    awardDecision: { supplierPartyId: 9001n, awardedRate: observedBidRate("91.200"), awardedAmount: null },
    winnerParty: { supplierPartyId: 9001n, label: "다온식품" },
    itemLabel: "육류",
    ...overrides,
  };
}

/**
 * 업체 7701(사업장 3)·7702(사업장 5)의 넣은 공고다. 모두 다른 업체 9001이 낙찰했고, 8003만 7701이 낙찰했다.
 * - 8001(10월): 7701 하한미달. 10월 선정은 기록이 적어 K2다.
 * - 8002(11월 5일): 7701 하한미달, 7702 하한 위. 11월 선정은 V6다(5~10월 V6가 1등).
 * - 8003(11월 10일): 7701 낙찰. 8004(11월 12일): 7701 하한 위, 방식 줄은 B0뿐이라 선정 값은 B0로 물러선다.
 */
const ROSTER: AuctionLedgerFactRecord[] = [
  fact(8001n, 7701n, "2026-10-10T05:00:00Z"),
  fact(8002n, 7701n, "2026-11-05T05:00:00Z"),
  fact(8002n, 7702n, "2026-11-05T05:00:00Z", { ownLowestRate: observedBidRate("90.500"), ownLowestValidRate: observedBidRate("90.500") }),
  fact(8003n, 7701n, "2026-11-10T05:00:00Z", {
    ownLowestRate: observedBidRate("90.002"),
    ownLowestAmount: null,
    ownLowestValidRate: observedBidRate("90.002"),
    awardDecision: { supplierPartyId: 7701n, awardedRate: observedBidRate("90.002"), awardedAmount: null },
    winnerParty: { supplierPartyId: 7701n, label: "가람푸드" },
  }),
  fact(8004n, 7701n, "2026-11-12T05:00:00Z", { ownLowestRate: observedBidRate("90.500"), ownLowestValidRate: observedBidRate("90.500") }),
  // 12월 5일 개찰이라 아직 개찰 전이다. 재생 줄이 있어도 셈과 놓친 공고에 들면 안 된다.
  fact(8009n, 7701n, "2026-12-05T05:00:00Z", { awardDecision: null, winnerParty: null, rosterObserved: false }),
];

const round = (modelId: SelectableValueModel, won: boolean): ReplayRoundRecord => ({ modelId, multipleTenThousandths: 9913, won, inSample: false });
const rounds = (models: Partial<Record<SelectableValueModel, boolean>>) =>
  new Map(Object.entries(models).map(([modelId, won]) => [modelId as SelectableValueModel, round(modelId as SelectableValueModel, won)]));
const FIRM: FirmReplayRecord = {
  months: ["2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10"].flatMap((month) =>
    (["k2", "v6", "b0"] as const).map((modelId) => ({ month, modelId, replayWins: modelId === "v6" ? 5 : 0, auctionCount: 30 }))),
  rounds: new Map([
    [8001n, rounds({ k2: true, v6: false, b0: true })],
    [8002n, rounds({ k2: false, v6: true, b0: true })],
    [8003n, rounds({ k2: true, v6: true, b0: false })],
    [8004n, rounds({ b0: true })],
    [8009n, rounds({ k2: true, v6: true, b0: true })],
  ]),
};

const inWindow = (openedAt: Temporal.Instant, window: AuctionLedgerWindow) =>
  Temporal.Instant.compare(openedAt, window.openedFrom) >= 0 && Temporal.Instant.compare(openedAt, window.openedBefore) < 0;

function harness() {
  const businesses = [business(3n, 7701n), business(5n, 7702n)];
  const registered: RegisteredBusinessReader = { find: async () => { throw new Error("쓰지 않는다"); }, list: async () => businesses };
  const reads: string[] = [];
  const ledger: AuctionLedgerReader = {
    roundSummaryBasis: async () => ({ buildId: 601n, publicationsAfterBuild: 0, resultsThrough: null }),
    findBySupplier: async () => [],
    findByOrganization: async () => [],
    organizationExists: async () => true,
    findCodeReferences: async () => new Map(),
    listPassPeriods: async () => [],
  };
  const results: ResultPeriodReader = {
    findRosterResultFacts: async (_snapshot, input) => ROSTER.filter((row) => input.supplierPartyIds.includes(row.supplierPartyId) && inWindow(row.openedAt, input)),
  };
  const ledgerRows: MyAuctionLedgerReader = {
    findRosterFacts: async (_snapshot, input) => {
      reads.push(`roster:${input.auctionAttemptIds?.join(",") ?? "all"}`);
      return ROSTER.filter((row) => input.supplierPartyIds.includes(row.supplierPartyId) && inWindow(row.openedAt, input)
        && (input.auctionAttemptIds === undefined || input.auctionAttemptIds.includes(row.auctionAttemptId)));
    },
    findObservedRounds: async () => [],
    listMonthKeys: async () => [],
  };
  const replay: ReplayValueReader = {
    read: async (input) => ({
      build: { buildId: 7001n, computedAt: Temporal.Instant.from("2026-12-02T00:00:00Z") },
      byParty: new Map(input.supplierPartyIds.includes(7701n) ? [[7701n, FIRM]] : []),
    }),
  };
  const snapshot = createUnitOfWork({ transaction: (work) => work({} as never) });
  const tallies = new MyResultTallyReader(registered, ledger, ledgerRows, results, new AccountReplayValues(replay));
  return { useCase: new GetMyValueMethodWins(snapshot, tallies, ledgerRows, fixedClock(NOW)), reads };
}

const input = (overrides: Partial<GetMyValueMethodWinsInput> = {}): GetMyValueMethodWinsInput => ({
  workspaceId: WORKSPACE,
  businessIds: null,
  range: { fromMonth: null, throughMonth: null },
  missedMethod: null,
  cursor: null,
  ...overrides,
});

const run = (overrides: Partial<GetMyValueMethodWinsInput> = {}) => Effect.runPromise(Effect.match(harness().useCase.execute(input(overrides)), {
  onFailure: (left) => ({ _tag: "Left" as const, left }),
  onSuccess: (right) => ({ _tag: "Right" as const, right }),
}));

async function recordOf(overrides: Partial<GetMyValueMethodWinsInput> = {}): Promise<MyValueMethodWinsRecord> {
  const result = await run(overrides);
  if (result._tag !== "Right") throw new Error(`성공해야 한다: ${String(result.left)}`);
  return result.right;
}

describe("값 방식 집계 getMyValueMethodWins", () => {
  test("방식마다 그 방식 줄만 세고 그 달 선정 줄은 달마다 고른 방식이라 K2 줄과 다를 수 있다", async () => {
    const record = await recordOf();
    const figures = Object.fromEntries(record.methods.map(({ method, comparison }) => [method, comparison]));

    expect(record.methods.map((row) => row.method)).toEqual(["selected", "k2", "b0", "v6"]);
    // 선정: 8001 K2(낙찰)·8002 V6(낙찰)·8003 V6(낙찰)·8004 B0로 물러섬(낙찰). 놓친 공고 셋 모두 eatbid면 낙찰이다.
    expect(figures.selected).toMatchObject({ compared: 4, won: 1, replayWon: 4, missed: 3, replayWonMissed: 3 });
    // K2: 8004는 K2 줄이 없어 견준 공고가 아니다. 놓친 공고 가운데 K2면 낙찰은 8001 하나다.
    expect(figures.k2).toMatchObject({ compared: 3, won: 1, replayWon: 2, missed: 2, replayWonMissed: 1 });
    expect(figures.b0).toMatchObject({ compared: 4, won: 1, replayWon: 3, missed: 3, replayWonMissed: 3 });
    expect(figures.v6).toMatchObject({ compared: 3, won: 1, replayWon: 2, missed: 2, replayWonMissed: 1 });
    // 배수 0.9913 → 89.2170% → 892,170원이다. 선정 줄의 놓친 공고 금액은 셋의 합이다.
    expect(figures.selected?.replayAmountMissed).toEqual(krw(canonicalDecimal("2676510.00", 2)));
    expect(record.methods[0]?.months).toHaveLength(12);
    expect(record.methods[1]?.months.find((month) => month.month === "2026-10")?.comparison).toMatchObject({ compared: 1, replayWonMissed: 1 });
    expect(record.missed).toBeNull();
  });

  test("방식을 고르면 놓친 공고를 날짜 늦은 순으로 장부 값과 그 방식 값으로 펴고 그 공고만 읽는다", async () => {
    const { useCase, reads } = harness();
    const record = await Effect.runPromise(useCase.execute(input({ missedMethod: "selected" })));
    if (record.missed === null) throw new Error("놓친 공고가 있어야 한다");

    expect(reads).toEqual(["roster:8004,8002,8001"]);
    expect(record.missed).toMatchObject({ method: "selected", total: 3, nextCursor: null });
    const response = myValueMethodWinsV1ResponseSchema.parse(toMyValueMethodWinsResponse(record));
    expect(response.missed?.rows.map((row) => row.auctionId)).toEqual(["8004", "8002", "8001"]);
    expect(response.missed?.rows[1]).toMatchObject({
      auctionId: "8002",
      itemLabel: "육류",
      bidderCount: 9,
      baseAmount: { amount: "1000000.00", currency: "KRW" },
      floor: { rate: { value: "89.1000", unit: "percentage-points" } },
      methodValue: { rate: { value: "89.2170", unit: "percentage-points" }, amount: { amount: "892170.00", currency: "KRW" } },
      winning: { rate: { value: "90.2880", unit: "percentage-points" } },
      winner: { supplierPartyId: "9001", name: "다온식품" },
    });
    expect(response.missed?.rows[1]?.mine.map((row) => [row.businessId, row.result])).toEqual([["3", "below-floor"], ["5", "above-floor"]]);
  });

  test("놓친 공고의 제목은 include=title을 물은 응답에만 싣는다", async () => {
    const record = await recordOf({ missedMethod: "selected" });
    const asked = myValueMethodWinsV1ResponseSchema.parse(toMyValueMethodWinsResponse(record, { title: true }));
    if (!asked.missed) throw new Error("놓친 공고가 있어야 한다");
    expect(asked.missed.rows.map((row) => row.title)).toEqual(["축산물 구매", "축산물 구매", "축산물 구매"]);
    const plain = myValueMethodWinsV1ResponseSchema.parse(toMyValueMethodWinsResponse(record));
    // 묻지 않은 응답의 줄은 배포된 Web이 받던 칸 그대로다. 두 응답을 서로 견주기만 하면 둘 다 바뀐 것을 놓치므로 손으로 적는다.
    expect(plain.missed?.rows.map((row) => Object.keys(row).sort())).toEqual(Array.from({ length: 3 }, () => [
      "auctionId", "baseAmount", "bidderCount", "floor", "itemLabel", "methodValue", "mine", "openedAt", "organization", "winner", "winning",
    ]));
    const before = { ...asked, missed: { ...asked.missed, rows: asked.missed.rows.map(({ title: _title, ...row }) => row) } };
    expect(JSON.stringify(plain)).toBe(JSON.stringify(before));
  });

  test("쪽 키 다음 공고부터 내고, 목록에 없는 쪽 키는 입력 오류다", async () => {
    const next = await recordOf({ missedMethod: "selected", cursor: 8002n });
    expect(next.missed?.rows.map((row) => row.auctionAttemptId)).toEqual([8001n]);

    const unknown = await run({ missedMethod: "k2", cursor: 8002n });
    expect(unknown._tag === "Left" && unknown.left).toBeInstanceOf(ValueMethodCursorUnknown);
  });

  test("개찰 전 공고는 방식별 숫자와 놓친 공고 목록에 들지 않는다", async () => {
    const record = await recordOf({ missedMethod: "k2" });

    // 8009는 지금(12월 3일) 뒤에 개찰한다. 장부 창이 지금에서 잘리므로 K2 견준 공고는 그대로 셋이다.
    expect(record.methods.find((row) => row.method === "k2")?.comparison).toMatchObject({ compared: 3, replayWon: 2 });
    expect(record.missed?.rows.map((row) => row.auctionAttemptId)).toEqual([8001n]);
  });

  test("응답은 계약대로이고 놓친 공고를 묻지 않으면 key가 없으며 근거에 재생 성적 build를 싣는다", async () => {
    const response = myValueMethodWinsV1ResponseSchema.parse(toMyValueMethodWinsResponse(await recordOf()));

    expect("missed" in response).toBe(false);
    expect(response.methods[1]?.figures).toMatchObject({ compared: 3, replayWon: 2, replayAmount: { amount: "1784340.00", currency: "KRW" } });
    expect(response.methods[1]?.months.find((month) => month.month === "2026-06")?.figures)
      .toEqual({ compared: 0, won: 0, wonAmount: { amount: "0.00", currency: "KRW" }, replayWon: 0, replayAmount: { amount: "0.00", currency: "KRW" }, missed: 0, replayWonMissed: 0, replayAmountMissed: { amount: "0.00", currency: "KRW" } });
    expect(response.basis).toMatchObject({ roundSummaryBuildId: "601", replayBuild: { buildId: "7001" } });
  });

  test("사업장마다 숫자는 그 사업장만 고른 숫자와 같고 해마다 숫자는 구간을 해로 나눈다(#1244)", async () => {
    const record = await recordOf({ include: { businesses: true, years: true } });
    const only = await recordOf({ businessIds: [3n] });
    const business3 = record.businesses?.find((row) => row.registeredBusinessId === 3n);
    for (const method of only.methods) {
      expect(business3?.methods.find((row) => row.method === method.method))
        .toEqual({ method: method.method, compared: method.comparison?.compared ?? 0, replayWon: method.comparison?.replayWon ?? 0 });
    }
    // 사업장 5(업체 7702)는 재생 성적이 없어 방식마다 0건이다.
    expect(record.businesses?.find((row) => row.registeredBusinessId === 5n)?.methods.every((row) => row.compared === 0)).toBe(true);
    const k2 = record.methods.find((row) => row.method === "k2");
    expect(k2?.years?.map((year) => `${year.fromMonth}~${year.throughMonth}`)).toEqual(["2026-01~2026-12"]);
    expect(k2?.years?.[0]?.comparison).toEqual(k2?.comparison ?? null);

    const response = myValueMethodWinsV1ResponseSchema.parse(toMyValueMethodWinsResponse(record));
    expect(response.businesses?.map((row) => row.businessId)).toEqual(["3", "5"]);
    expect("businesses" in myValueMethodWinsV1ResponseSchema.parse(toMyValueMethodWinsResponse(only))).toBe(false);
  });

  test("그 달 선정 값이 어느 방식의 값인지는 고른 요청에만 싣고, 달마다 방식이 다르면 구간은 null이다(#1416)", async () => {
    const record = await recordOf({ include: { businesses: false, years: false, selectedSource: true } });
    expect(record.selectedSource?.method).toBeNull();
    expect(record.selectedSource?.months.map(({ month }) => month)).toEqual(record.methods[0]!.months.map(({ month }) => month));
    // 견준 공고가 없는 달은 null이고, 방식이 있는 달은 선정 줄의 숫자가 그 방식 줄의 숫자와 같다.
    const monthOf = (method: string, month: string) => record.methods.find((row) => row.method === method)?.months.find((each) => each.month === month)?.comparison ?? null;
    const named = record.selectedSource?.months.filter(({ method }) => method !== null) ?? [];
    expect(named.length).toBeGreaterThan(0);
    for (const { month, method } of named) expect(monthOf("selected", month)).toEqual(monthOf(method!, month));

    const response = myValueMethodWinsV1ResponseSchema.parse(toMyValueMethodWinsResponse(record));
    expect(response.selectedSource).toEqual({ method: null, months: record.selectedSource!.months.map((each) => ({ ...each })) });
    expect("selectedSource" in toMyValueMethodWinsResponse(await recordOf())).toBe(false);
  });
});
