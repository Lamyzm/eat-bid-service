import { describe, expect, test } from "bun:test";
import { myResultPeriodsV1ResponseSchema } from "@eatbid/contracts";
import { bidRate, canonicalDecimal, fixedClock, krw, observedBidRate, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import { createUnitOfWork } from "../../../platform/database/unit-of-work";
import { RegisteredBusinessForbidden, type RegisteredBusinessRecord } from "../../account/application/account-repository";
import type { RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import { kstMonth, kstMonthsBetween } from "../domain/kst-month";
import { toMyResultPeriodsResponse } from "../presentation/http/my-result-periods.presenter";
import type { FirmReplayRecord, ReplayValueReader } from "./auction-ledger-replay";
import type { AuctionLedgerFactRecord, AuctionLedgerReader } from "./auction-ledger-reader";
import { GetMyResultPeriods, RESULT_PERIODS_CALCULATION_VERSION, RESULT_PERIODS_FIRST_MONTH } from "./get-my-result-periods";
import { GetMyAuctionLedger } from "./my-auction-ledger";
import type { MyAuctionLedgerReader, ObservedLedgerRoundRecord } from "./my-auction-ledger-reader";
import { MyResultTallyReader } from "./my-result-tallies";
import type { ResultPeriodReader } from "./result-period-reader";
import { AccountReplayValues } from "../shared/value-split/application/account-replay-values";

const WORKSPACE = 4n;
/** 2026-12-03 12:00 KST다. 12월은 지금까지 개찰한 공고만 센다. */
const NOW = Temporal.Instant.from("2026-12-03T03:00:00Z");

const business = (registeredBusinessId: bigint, supplierPartyId: bigint | null): RegisteredBusinessRecord => ({
  registeredBusinessId,
  businessNumber: "9000000016",
  registeredAt: Temporal.Instant.from("2026-10-10T02:25:00Z"),
  supplier: supplierPartyId === null ? { kind: "unobserved" } : { kind: "linked", supplierPartyId },
  location: null,
});

function fact(auctionAttemptId: bigint, supplierPartyId: bigint, openedAt: string, overrides: Partial<AuctionLedgerFactRecord> = {}): AuctionLedgerFactRecord {
  return {
    auctionAttemptId,
    supplierPartyId,
    openedAt: Temporal.Instant.from(openedAt),
    organizationId: 41n,
    organizationLabel: "남산초",
    displayBidNo: `B-${auctionAttemptId}`,
    title: "농산물 구매",
    baseAmount: krw(canonicalDecimal("1000000.00", 2)),
    plannedAmount: krw(canonicalDecimal("990000.00", 2)),
    floorRate: bidRate(canonicalDecimal("90.000", 3)),
    rosterObserved: true,
    bidderCount: 3,
    lowestValidRate: observedBidRate("90.002"),
    lowestValidAmount: null,
    ownBidCount: 1,
    ownLowestRate: observedBidRate("90.500"),
    ownLowestAmount: null,
    ownLowestValidRate: observedBidRate("90.500"),
    validSupplierCount: 2,
    soloBid: "not-allowed",
    awardDecision: null,
    winnerParty: null,
    ...overrides,
  };
}

const won = { ownLowestRate: observedBidRate("90.002"), ownLowestValidRate: observedBidRate("90.002") };
const below = { ownLowestRate: observedBidRate("89.100"), ownLowestValidRate: null };

/**
 * 업체 7701(사업장 3)과 7702(사업장 5)의 넣은 공고다. 2019년(재생 기간 밖), 2026-11(재생 값 있음), 12월(지금 앞·뒤)에 걸친다. 8103은 하한 88%
 * 공고라 값이 없고, 8105는 지금 뒤 개찰이라 아직 결과가 없다. 8108은 사업장 3이 확장으로 넣었는데 명단에 줄이 없다.
 */
const ROSTER = [
  fact(8101n, 7701n, "2019-03-05T05:00:00Z", won),
  fact(8102n, 7701n, "2026-11-05T05:00:00Z", below),
  fact(8103n, 7701n, "2026-11-06T05:00:00Z", { ...won, floorRate: bidRate(canonicalDecimal("88.000", 3)) }),
  fact(8104n, 7702n, "2026-11-07T05:00:00Z"),
  fact(8104n, 7701n, "2026-11-07T05:00:00Z", { awardDecision: { supplierPartyId: 7701n, awardedRate: observedBidRate("90.500"), awardedAmount: null } }),
  fact(8106n, 7702n, "2026-12-01T05:00:00Z", { lowestValidRate: null, validSupplierCount: 0, ownLowestRate: observedBidRate("89.000"), ownLowestValidRate: null }),
  fact(8105n, 7701n, "2026-12-10T05:00:00Z"),
];
const OBSERVED: ObservedLedgerRoundRecord[] = [
  { registeredBusinessId: 3n, round: (({ supplierPartyId: _party, ...rest }) => ({ ...rest, ownBidCount: 0, ownLowestRate: null, ownLowestAmount: null, ownLowestValidRate: null }))(fact(8108n, 0n, "2026-11-20T05:00:00Z")) },
  // 명단 줄이 있는 공고의 관측은 같은 (공고, 사업장)이라 한 줄로 접힌다.
  { registeredBusinessId: 3n, round: (({ supplierPartyId: _party, ...rest }) => rest)(fact(8102n, 0n, "2026-11-05T05:00:00Z", below)) },
];

/** 7701의 11월 재생 줄이다. 8102는 선정 모델(B0만 있어 B0) 값으로 낙찰, 8104는 값이 있고 못 땀. 8101(2019)은 재생 줄이 없다. */
const REPLAY: ReplayValueReader = {
  read: async (input) => {
    const rounds = new Map([
      [8102n, new Map([["b0" as const, { modelId: "b0" as const, multipleTenThousandths: 10000, won: true, inSample: true }]])],
      [8104n, new Map([["b0" as const, { modelId: "b0" as const, multipleTenThousandths: 10010, won: false, inSample: false }]])],
    ]);
    const firm: FirmReplayRecord = { months: [], rounds };
    return {
      build: { buildId: 7001n, computedAt: Temporal.Instant.from("2026-12-02T00:00:00Z") },
      byParty: new Map(input.supplierPartyIds.includes(7701n) ? [[7701n, firm]] : []),
    };
  },
};

function harness(businesses: readonly RegisteredBusinessRecord[] = [business(3n, 7701n), business(5n, 7702n)]) {
  const registered: RegisteredBusinessReader = {
    find: async () => { throw new Error("쓰지 않는다"); },
    list: async () => businesses,
  };
  const ledger: AuctionLedgerReader = {
    roundSummaryBasis: async () => ({ buildId: 601n, publicationsAfterBuild: 0, resultsThrough: null }),
    findBySupplier: async () => [],
    findByOrganization: async () => [],
    organizationExists: async () => true,
    findCodeReferences: async () => new Map(),
    listPassPeriods: async () => [],
  };
  const inWindow = (openedAt: Temporal.Instant, input: { openedFrom: Temporal.Instant; openedBefore: Temporal.Instant }) =>
    Temporal.Instant.compare(openedAt, input.openedFrom) >= 0 && Temporal.Instant.compare(openedAt, input.openedBefore) < 0;
  const rows: MyAuctionLedgerReader = {
    findRosterFacts: async (_snapshot, input) => ROSTER.filter((row) => input.supplierPartyIds.includes(row.supplierPartyId) && inWindow(row.openedAt, input)),
    findObservedRounds: async (_snapshot, input) =>
      OBSERVED.filter((row) => input.registeredBusinessIds.includes(row.registeredBusinessId) && inWindow(row.round.openedAt, input)),
    listMonthKeys: async () => [],
  };
  const windows: string[] = [];
  const results: ResultPeriodReader = {
    findRosterResultFacts: async (snapshot, input) => {
      windows.push(`${input.openedFrom.toString()}~${input.openedBefore.toString()}`);
      return rows.findRosterFacts(snapshot, input);
    },
  };
  const snapshot = createUnitOfWork({ transaction: (work) => work({} as never) });
  const clock = fixedClock(NOW);
  const periods = new GetMyResultPeriods(snapshot, new MyResultTallyReader(registered, ledger, rows, results, new AccountReplayValues(REPLAY)), rows, clock);
  const monthLedger = new GetMyAuctionLedger(snapshot, registered, ledger, rows, { read: async () => ({ valueBuild: null, byAuction: new Map() }) }, clock, new AccountReplayValues(REPLAY));
  return { periods, monthLedger, windows };
}

const run = <A, E>(effect: Effect.Effect<A, E>) => Effect.runPromise(Effect.match(effect, {
  onFailure: (left) => ({ _tag: "Left" as const, left }),
  onSuccess: (right) => ({ _tag: "Right" as const, right }),
}));

describe("결과 기간 집계", () => {
  test("2017년 12월부터 이번 달까지 0건 달도 빠짐없이 싣고 창은 지금에서 끝난다", async () => {
    const { periods, windows } = harness();
    const result = await run(periods.execute({ workspaceId: WORKSPACE, businessIds: null }));
    if (result._tag !== "Right") throw new Error("성공해야 한다");
    const record = result.right;

    expect(`${record.span.fromMonth}~${record.span.throughMonth}`).toBe(`${RESULT_PERIODS_FIRST_MONTH}~2026-12`);
    expect(record.months).toHaveLength(109);
    expect(record.months.find((month) => month.month === "2018-07")?.figures.entered).toBe(0);
    expect(windows).toEqual([`2017-11-30T15:00:00Z~${NOW.toString()}`]);
    expect(record.calculationVersion).toBe(RESULT_PERIODS_CALCULATION_VERSION);
    expect(record.replayBuild?.buildId).toBe(7001n);
    expect(record.reports.every((report) => report.report === "not-issued")).toBe(true);
  });

  test("같은 달·같은 사업장이면 그 사업장 결과 장부의 결과 칩과 같은 숫자를 낸다", async () => {
    const { periods, monthLedger } = harness();
    const result = await run(periods.execute({ workspaceId: WORKSPACE, businessIds: null }));
    if (result._tag !== "Right") throw new Error("성공해야 한다");

    // 맨 위 숫자는 공고 단위라 장부 줄(공고 × 사업장)과 다를 수 있다. 사업장 하나의 숫자는 그 사업장 장부와 같다.
    for (const business of result.right.businesses) {
      for (const month of ["2019-03", "2026-11", "2026-12"]) {
        const ledger = await run(monthLedger.execute({
          workspaceId: WORKSPACE,
          query: {
            month: kstMonth(month), businessIds: [business.registeredBusinessId], result: null, searchText: null, cursor: null,
            includeBeforeOpening: false, includeBeforePass: false, includeOpeningDay: false,
          },
        }));
        if (ledger._tag !== "Right") throw new Error("장부가 성공해야 한다");
        const figures = business.months.find((row) => row.month === month)?.figures;
        const { replay: _replay, entered, ...results } = figures!;
        expect({ total: entered, ...results }).toEqual(ledger.right.summary);
      }
    }
  });

  test("실제 낙찰은 값과 상관없이, eatbid 낙찰은 다시 계산한 값이 있는 공고만 세고 값 없는 달은 없음이다", async () => {
    const { periods } = harness();
    const result = await run(periods.execute({ workspaceId: WORKSPACE, businessIds: null }));
    if (result._tag !== "Right") throw new Error("성공해야 한다");
    const month = (text: string) => result.right.months.find((row) => row.month === text)!.figures;

    // 11월: 8102 하한 미달, 8103(88%) 낙찰, 8104 사업장 3 낙찰·사업장 5 하한 위(공고 하나의 낙찰), 8108 관측만(명단 줄 없음).
    expect(month("2026-11")).toEqual({
      entered: 4, won: 2, aboveFloor: 0, belowFloor: 1, failed: 0, unknown: 1, rosterPending: 0,
      replay: { kind: "counted", compared: 2, won: 1, inSample: 1 },
    });
    expect(month("2019-03")).toMatchObject({ entered: 1, won: 1, replay: { kind: "none" } });
    // 12월은 지금 앞에 개찰한 8106(유찰)만이다. 8105는 아직 개찰 전이다.
    expect(month("2026-12")).toMatchObject({ entered: 1, failed: 1 });
    expect(result.right.years.map((year) => `${year.fromMonth}:${year.figures.entered}`)).toContain("2026-01:5");
    expect(result.right.total.figures).toMatchObject({ entered: 6, won: 3, replay: { kind: "counted", compared: 2, won: 1 } });
  });

  test("사업장마다 그 사업장 줄로 세고 맨 위 숫자는 공고 단위라 사업장 합보다 작을 수 있다", async () => {
    const { periods } = harness();
    const result = await run(periods.execute({ workspaceId: WORKSPACE, businessIds: null }));
    if (result._tag !== "Right") throw new Error("성공해야 한다");

    const totals = result.right.businesses.map((row) => [row.registeredBusinessId, row.total.figures.entered, row.linked]);
    expect(totals).toEqual([[3n, 5, true], [5n, 2, true]]);
    // 8104는 사업장 둘이 넣은 공고 하나다 — 사업장 합 7, 공고 6이다.
    expect(result.right.total.figures.entered).toBe(6);
    expect(result.right.businesses.reduce((sum, row) => sum + row.total.figures.won, 0)).toBe(result.right.total.figures.won);
    const only = await run(periods.execute({ workspaceId: WORKSPACE, businessIds: [5n] }));
    if (only._tag !== "Right") throw new Error("성공해야 한다");
    expect(only.right.total.figures).toMatchObject({ entered: 2, won: 0, aboveFloor: 1, failed: 1, replay: { kind: "none" } });
    expect(only.right.businesses.map((row) => row.registeredBusinessId)).toEqual([5n]);
  });

  test("달 구간을 보내면 그 구간만 읽고 같은 달·같은 사업장의 숫자는 전부 셀 때와 같다", async () => {
    const { periods, windows } = harness();
    const whole = await run(periods.execute({ workspaceId: WORKSPACE, businessIds: null }));
    const ranged = await run(periods.execute({ workspaceId: WORKSPACE, businessIds: null, range: { fromMonth: kstMonth("2026-01"), throughMonth: kstMonth("2026-12") } }));
    if (whole._tag !== "Right" || ranged._tag !== "Right") throw new Error("성공해야 한다");

    // 창이 구간 첫 달 시작부터다. 2019년 회차(8101)는 읽지 않는다.
    expect(windows[1]).toBe(`2025-12-31T15:00:00Z~${NOW.toString()}`);
    expect(`${ranged.right.span.fromMonth}~${ranged.right.span.throughMonth}`).toBe("2026-01~2026-12");
    expect(ranged.right.months.map((month) => month.month)).toEqual(kstMonthsBetween(kstMonth("2026-01"), kstMonth("2026-12")));
    expect(ranged.right.reports.map((report) => report.month)).toEqual(ranged.right.months.map((month) => month.month));
    const sameMonths = <Month extends { readonly month: string }>(record: { readonly months: readonly Month[] }) =>
      record.months.filter((month) => month.month.startsWith("2026-"));
    expect(ranged.right.months).toEqual(sameMonths(whole.right));
    expect(ranged.right.businesses.map((row) => [row.registeredBusinessId, row.months]))
      .toEqual(whole.right.businesses.map((row) => [row.registeredBusinessId, sameMonths(row)]));
    // 해와 구간 전체는 구간 안의 해 하나이고, 전부 셀 때의 2026년과 같다.
    const year2026 = whole.right.years.find((year) => year.fromMonth === "2026-01");
    expect(ranged.right.years).toEqual([year2026!]);
    expect(ranged.right.total).toEqual(year2026!);
    expect(ranged.right.replayBuild).toEqual(whole.right.replayBuild);
  });

  test("다시 계산한 값이 없는 옛 해만 고르면 그 해만 읽고 실제 낙찰만 세며 값은 없음이다", async () => {
    const { periods, windows } = harness();
    const ranged = await run(periods.execute({ workspaceId: WORKSPACE, businessIds: [3n], range: { fromMonth: kstMonth("2019-01"), throughMonth: kstMonth("2019-12") } }));
    if (ranged._tag !== "Right") throw new Error("성공해야 한다");

    // 창이 지금이 아니라 고른 해의 끝에서 닫힌다. 셈은 구간 밖 칸을 읽지 않으므로 숫자만으로는 창이 넓게 열려도 알 수 없다.
    expect(windows).toEqual(["2018-12-31T15:00:00Z~2019-12-31T15:00:00Z"]);

    expect(ranged.right.total.figures).toEqual({
      entered: 1, won: 1, aboveFloor: 0, belowFloor: 0, failed: 0, unknown: 0, rosterPending: 0, replay: { kind: "none" },
    });
    expect(ranged.right.businesses.map((row) => row.registeredBusinessId)).toEqual([3n]);
  });

  test("기록 밖 달은 기록 구간 안의 달로 바꿔 세고 한쪽만 보내면 다른 쪽은 기록 구간의 끝이다", async () => {
    const { periods } = harness();
    const span = async (range: { fromMonth: string | null; throughMonth: string | null }) => {
      const result = await run(periods.execute({
        workspaceId: WORKSPACE,
        businessIds: null,
        range: {
          fromMonth: range.fromMonth === null ? null : kstMonth(range.fromMonth),
          throughMonth: range.throughMonth === null ? null : kstMonth(range.throughMonth),
        },
      }));
      if (result._tag !== "Right") throw new Error("성공해야 한다");
      return `${result.right.span.fromMonth}~${result.right.span.throughMonth}:${result.right.months.length}`;
    };

    expect(await span({ fromMonth: null, throughMonth: null })).toBe("2017-12~2026-12:109");
    expect(await span({ fromMonth: "2026-11", throughMonth: null })).toBe("2026-11~2026-12:2");
    expect(await span({ fromMonth: null, throughMonth: "2018-02" })).toBe("2017-12~2018-02:3");
    // 이번 달 뒤는 이번 달로 바꾼다. web 시계가 서버보다 먼저 1월이 되어도 오류 대신 이번 달을 받는다.
    expect(await span({ fromMonth: "2027-01", throughMonth: "2027-12" })).toBe("2026-12~2026-12:1");
    // 첫 해(2017)를 고르면 화면은 1~12월을 보내고 기록이 있는 12월만 센다.
    expect(await span({ fromMonth: "2017-01", throughMonth: "2017-12" })).toBe("2017-12~2017-12:1");
    expect(await span({ fromMonth: "2016-01", throughMonth: "2030-12" })).toBe("2017-12~2026-12:109");
  });

  // 확장의 `최근 1년`이 쓴다. 넣은 공고 전체의 낙찰(`won`)을 견준 공고에서 센 eatbid 낙찰 옆에 세우면 사이트의 수와 다르다(#1707).
  test("물으면 내 낙찰을 견준 공고에서만 센 수를 구간 전체와 달마다 싣는다", async () => {
    const { periods } = harness();
    const include = { wonAmount: false, nearMiss: false, points: false, pointMethods: false, comparedWon: true };
    const result = await run(periods.execute({ workspaceId: WORKSPACE, businessIds: null, include }));
    if (result._tag !== "Right") throw new Error("성공해야 한다");

    // 실제 낙찰은 3건이고 eatbid 값이 있는 공고는 11월의 2건이다.
    expect(result.right.total.figures).toMatchObject({ won: 3, replay: { compared: 2 } });
    expect(result.right.comparedWon?.total).toBe(1);
    const month = (text: string) => result.right.comparedWon?.months.find((row) => row.month === text)?.won;
    expect([month("2026-11"), month("2019-03")]).toEqual([1, 0]);
    expect(result.right.comparedWon?.months.map((row) => row.month)).toEqual(result.right.months.map((row) => row.month));

    const plain = await run(periods.execute({ workspaceId: WORKSPACE, businessIds: null }));
    expect(plain._tag === "Right" && plain.right.comparedWon).toBeNull();
  });

  test("남의 사업장을 고르면 읽기 전에 403이다", async () => {
    const { periods, windows } = harness();
    const result = await run(periods.execute({ workspaceId: WORKSPACE, businessIds: [99n] }));

    expect(result._tag === "Left" && result.left).toBeInstanceOf(RegisteredBusinessForbidden);
    expect(windows).toEqual([]);
  });

  test("덧붙일 칸은 고른 요청에만 싣고 공개 계약을 통과한다(#1244)", async () => {
    const { periods } = harness();
    const november = { fromMonth: kstMonth("2026-11"), throughMonth: kstMonth("2026-11") };
    const plain = await run(periods.execute({ workspaceId: WORKSPACE, businessIds: null, range: november }));
    if (plain._tag !== "Right") throw new Error("성공해야 한다");
    const plainWire = toMyResultPeriodsResponse(plain.right);
    expect("nearMiss" in plainWire || "points" in plainWire || "wonAmount" in plainWire.total.figures).toBe(false);

    const include = { wonAmount: true, nearMiss: true, points: true, pointMethods: true, comparedWon: false };
    const full = await run(periods.execute({ workspaceId: WORKSPACE, businessIds: null, range: november, include }));
    if (full._tag !== "Right") throw new Error("성공해야 한다");
    const wire = myResultPeriodsV1ResponseSchema.parse(toMyResultPeriodsResponse(full.right));
    // 11월 낙찰은 8103(89.1020% → 891,020원)·8104(89.5950% → 895,950원) 둘이고 금액은 낙찰한 사업장이 낸 금액의 합이다. 사업장 5는 낙찰이
    // 없어 0원이다.
    expect(wire.total.figures).toMatchObject({ won: 2, wonAmount: { amount: "1786970.00", currency: "KRW" } });
    expect(wire.businesses.find((row) => row.businessId === "5")?.total.figures.wonAmount?.amount).toBe("0.00");
    // 하한 위인데 놓친 공고가 없어 0건이고 가장 가까운 공고가 없다.
    expect(wire.nearMiss?.total).toMatchObject({ within: 0, closest: null });
    expect(wire.points?.total).toBe(full.right.total.figures.entered);
    expect(wire.points?.rows.find((point) => point.auctionId === "8104")?.result).toBe("won");
    expect(wire.points?.rows.every((point) => point.mine.every((own) => own.methods !== undefined))).toBe(true);
  });
});
