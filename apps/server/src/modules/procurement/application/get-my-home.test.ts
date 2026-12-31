import { describe, expect, test } from "bun:test";
import { maxMyHomeMonthRows, myHomeV2ResponseSchema, myResultPeriodsV1ResponseSchema } from "@eatbid/contracts";
import { bidRate, canonicalDecimal, fixedClock, krw, observedBidRate, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { RoundSummaryBasis } from "../../../platform/database/round-summary/round-summary-basis";
import { createUnitOfWork } from "../../../platform/database/unit-of-work";
import { RegisteredBusinessForbidden, type RegisteredBusinessRecord } from "../../account/application/account-repository";
import type { RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import type { ReadinessReader } from "../../account/application/readiness-reader";
import type { ResultSeenCursorReader } from "../../account/application/result-seen-cursor-repository";
import { kstMonth } from "../domain/kst-month";
import { toMyHomeResponse } from "../presentation/http/my-home.presenter";
import { toMyResultPeriodsResponse } from "../presentation/http/my-result-periods.presenter";
import type { FirmReplayRecord, ReplayValueReader } from "./auction-ledger-replay";
import type { AuctionLedgerFactRecord, AuctionLedgerReader } from "./auction-ledger-reader";
import { GetMyHome, MY_HOME_CALCULATION_VERSION, type MyHomeRecord } from "./get-my-home";
import { GetMyResultPeriods } from "./get-my-result-periods";
import type { MyAuctionLedgerReader, ObservedLedgerRoundRecord } from "./my-auction-ledger-reader";
import type { MyHomeReader, MyHomeRosterFactRecord } from "./my-home-reader";
import { MyResultTallyReader } from "./my-result-tallies";
import type { ResultPeriodReader } from "./result-period-reader";
import { HOME_CLOSING_TODAY_ROWS } from "../home/application/home-closing-today";
import { AccountReplayValues } from "../shared/value-split/application/account-replay-values";

const WORKSPACE = 4n;
const PRINCIPAL = 70n;
/** 2026-12-03(목) 12:00 KST다. 놓쳤지만 eatbid면 낙찰은 2026-01~2026-12, 홈 줄은 11월 1일부터다. */
const NOW = Temporal.Instant.from("2026-12-03T03:00:00Z");

const business = (registeredBusinessId: bigint, supplierPartyId: bigint | null): RegisteredBusinessRecord => ({
  registeredBusinessId,
  businessNumber: "9000000016",
  registeredAt: Temporal.Instant.from("2026-10-10T02:25:00Z"),
  supplier: supplierPartyId === null ? { kind: "unobserved" } : { kind: "linked", supplierPartyId },
  location: null,
});

type HomeFact = AuctionLedgerFactRecord & Pick<MyHomeRosterFactRecord, "ownRank" | "resultVisibleAt">;

const WINNER = 9999n;

function fact(auctionAttemptId: bigint, supplierPartyId: bigint, openedAt: string, overrides: Partial<HomeFact> = {}): HomeFact {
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
    ownBidCount: 1,
    ownLowestRate: observedBidRate("90.500"),
    ownLowestValidRate: observedBidRate("90.500"),
    validSupplierCount: 2,
    soloBid: "not-allowed",
    awardDecision: null,
    winnerParty: null,
    ownRank: 3,
    resultVisibleAt: null,
    ...overrides,
  };
}

const won = { ownLowestRate: observedBidRate("90.002"), ownLowestValidRate: observedBidRate("90.002"), ownRank: 1 };
/** 하한 미달이다. 낙찰은 다른 업체의 91.200%(기초금액 대비 90.2880%)다. */
const below = { ownLowestRate: observedBidRate("89.100"), ownLowestValidRate: null, ownRank: null, lowestValidRate: observedBidRate("91.200") };

/**
 * 업체 7701(사업장 3)·7702(사업장 5)의 넣은 공고다. 7월(증거 기간 밖), 8~11월(증거 기간), 12월(이번 달)에 걸친다.
 * - 8102: 하한 미달인데 다시 계산한 값이면 낙찰(eatbid 값이었다면 낙찰된 공고).
 * - 8103: 하한 미달인데 다시 계산한 값이면 낙찰, 8102보다 낙찰 값에 가깝다.
 * - 8104: 7701 낙찰(결정 관측), 7702 하한 위. 다시 계산한 값이면 낙찰 — 실제로도 낙찰한 7701 줄은 아까운 공고가 아니다.
 * - 8109·8111: KST 자정 경계 — 8109는 어제(12-02) 23:59, 8111은 오늘 00:00 개찰이다.
 * - 8110: 오늘 10:00 KST 개찰, 10:25 KST 결과가 처음 실림. 다른 업체(9999)가 낙찰했다(결정 관측).
 */
const ROSTER: HomeFact[] = [
  fact(8100n, 7701n, "2026-07-20T01:00:00Z", won),
  fact(8102n, 7701n, "2026-11-05T05:00:00Z", below),
  fact(8103n, 7701n, "2026-10-08T05:00:00Z", below),
  fact(8104n, 7702n, "2026-11-07T05:00:00Z"),
  fact(8104n, 7701n, "2026-11-07T05:00:00Z", { ...won, awardDecision: { supplierPartyId: 7701n, awardedRate: observedBidRate("90.002") } }),
  fact(8106n, 7702n, "2026-12-01T05:00:00Z", { lowestValidRate: null, validSupplierCount: 0, ownLowestRate: observedBidRate("89.000"), ownLowestValidRate: null }),
  fact(8109n, 7702n, "2026-12-02T14:59:00Z"),
  fact(8111n, 7702n, "2026-12-02T15:00:00Z"),
  fact(8110n, 7701n, "2026-12-03T01:00:00Z", {
    resultVisibleAt: Temporal.Instant.from("2026-12-03T01:25:00Z"),
    awardDecision: { supplierPartyId: WINNER, awardedRate: observedBidRate("90.002") },
  }),
];

const round = (record: AuctionLedgerFactRecord): ObservedLedgerRoundRecord["round"] => {
  const { supplierPartyId: _party, ...rest } = record;
  return { ...rest, ownBidCount: 0, ownLowestRate: null, ownLowestValidRate: null };
};
/**
 * 확장이 넣은 금액을 관측한 공고다(명단 줄이 없다).
 * - 8112: 오늘 09:30 KST에 개찰했지만 명단 블록이 아직 없다(명단 대기).
 * - 8120·8121: 오늘 14:00 KST에 개찰할 공고 둘이고, 8120에는 사업장 3·5가 함께 넣었다(줄 셋, 공고 둘). 사업장 3은 891,020원을 넣었고
 *   eaT 목록이 마감 전 마지막으로 보인 참여 수는 11:40 KST의 55곳이다.
 * - 8122: 내일(12-04) 09:00, 8123: 다음 주 월요일(12-07) 09:00.
 */
const observed = (registeredBusinessId: bigint, auctionAttemptId: bigint, openedAt: string, extra: Partial<ObservedLedgerRoundRecord> = {}): ObservedLedgerRoundRecord =>
  ({ registeredBusinessId, round: { ...round(fact(auctionAttemptId, 0n, openedAt)), rosterObserved: false, itemLabel: "육류, 가금류" }, ...extra });
/** 넣은 공고가 가장 많은 공고지역 시도와 그 표본이다. 고르는 셈은 SQL이 하고 통합 시험이 확인한다. */
const TOP_SIDO = { sidoId: 9101n, auctionCount: 3, countedAuctions: 5 };
const SIDOS = new Map([[TOP_SIDO.sidoId, { codeValueId: TOP_SIDO.sidoId, code: "48", scheme: "eat:auction-location-sido", label: "경남" }]]);
const LISTED = { count: 55, observedAt: Temporal.Instant.from("2026-12-03T02:40:00Z") };
const OBSERVED: ObservedLedgerRoundRecord[] = [
  observed(5n, 8112n, "2026-12-03T00:30:00Z"),
  observed(3n, 8120n, "2026-12-03T05:00:00Z", { submittedAmount: krw(canonicalDecimal("891020.00", 2)), listedBidCount: LISTED }),
  observed(5n, 8120n, "2026-12-03T05:00:00Z", { listedBidCount: LISTED }),
  observed(5n, 8121n, "2026-12-03T05:00:00Z"),
  observed(3n, 8122n, "2026-12-04T00:00:00Z"),
  observed(3n, 8123n, "2026-12-07T00:00:00Z"),
];

const replayRound = (multipleTenThousandths: number, won: boolean) => new Map([["b0" as const, { modelId: "b0" as const, multipleTenThousandths, won, inSample: false }]]);
/**
 * 다시 계산한 값이다. 7701은 8102·8103·8104, 7702는 8104에 값이 있고 모두 그 값이면 낙찰이다. 8104는 두 업체 값이 같은 배수라 금액도 같다.
 */
const REPLAY: ReplayValueReader = {
  read: async (input) => {
    const firms = new Map<bigint, FirmReplayRecord>([
      [7701n, { months: [], rounds: new Map([[8102n, replayRound(10000, true)], [8103n, replayRound(10010, true)], [8104n, replayRound(10000, true)]]) }],
      [7702n, { months: [], rounds: new Map([[8104n, replayRound(10000, true)]]) }],
    ]);
    return {
      build: { buildId: 7001n, computedAt: Temporal.Instant.from("2026-12-02T00:00:00Z") },
      byParty: new Map([...firms].filter(([party]) => input.supplierPartyIds.includes(party))),
    };
  },
};

const at = (text: string) => Temporal.Instant.from(text);
/**
 * 공고마다의 마감 시각이다. 8110·8120은 오늘 마감해 오늘 개찰하고, 8112는 어제 마감해 오늘 개찰했으며, 8122는 오늘 마감해 내일 개찰한다. 8111은 한국 날짜로 오늘이 시작하는
 * 0시, 8123은 내일이 시작하는 0시에 마감한다(두 시각의 UTC 날짜는 하루씩 앞이다). 8121은 마감 시각을 관측하지 못했다.
 */
const CLOSINGS = new Map([
  [8110n, at("2026-12-03T00:00:00Z")],
  [8111n, at("2026-12-02T15:00:00Z")],
  [8112n, at("2026-12-02T09:00:00Z")],
  [8120n, at("2026-12-03T04:00:00Z")],
  [8122n, at("2026-12-03T08:00:00Z")],
  [8123n, at("2026-12-03T15:00:00Z")],
]);

interface Options {
  readonly businesses?: readonly RegisteredBusinessRecord[];
  readonly roundBuild?: bigint | null;
  /** 회차 요약의 기준을 부를 때마다 차례로 낸다(build가 바뀌거나 새 수집이 발행을 끝내 읽기 사이에 기준이 바뀌는 경우). */
  readonly roundBases?: readonly RoundSummaryBasis[];
  readonly topSido?: null;
  readonly cursor?: Temporal.Instant | null;
  readonly now?: Temporal.Instant;
  readonly replay?: ReplayValueReader;
  /** 기본 표본에 더하는 명단 줄과 확장 관측 줄이다. */
  readonly extraRoster?: readonly HomeFact[];
  readonly extraObserved?: readonly ObservedLedgerRoundRecord[];
  /** 확장이 eaT에서 처음 읽은 시각이다. 주지 않은 사업장은 연결 전이다. */
  readonly connected?: ReadonlyMap<bigint, Temporal.Instant>;
}

function harness(options: Options = {}) {
  const businesses = options.businesses ?? [business(3n, 7701n), business(5n, 7702n)];
  const registered: RegisteredBusinessReader = { find: async () => { throw new Error("쓰지 않는다"); }, list: async () => businesses };
  const basisCalls: RoundSummaryBasis[] = [];
  const ledger: AuctionLedgerReader = {
    roundSummaryBasis: async () => {
      const next = options.roundBases?.[basisCalls.length] ?? (options.roundBuild === null ? null : { buildId: options.roundBuild ?? 601n, publicationsAfterBuild: 0, resultsThrough: null });
      if (next !== null) basisCalls.push(next);
      return next;
    },
    findBySupplier: async () => [],
    findByOrganization: async () => [],
    organizationExists: async () => true,
    findCodeReferences: async (_snapshot, ids) => new Map([...SIDOS].filter(([id]) => ids.includes(id))),
    // 이용권이 없는 계정이다. 홈은 이용권을 묻지 않는다.
    listPassPeriods: async () => [],
  };
  const inWindow = (openedAt: Temporal.Instant, input: { openedFrom: Temporal.Instant; openedBefore: Temporal.Instant }) =>
    Temporal.Instant.compare(openedAt, input.openedFrom) >= 0 && Temporal.Instant.compare(openedAt, input.openedBefore) < 0;
  const roster = [...ROSTER, ...options.extraRoster ?? []];
  const observedRows = [...OBSERVED, ...options.extraObserved ?? []];
  const rosterIn = (input: { openedFrom: Temporal.Instant; openedBefore: Temporal.Instant; supplierPartyIds: readonly bigint[] }) =>
    roster.filter((row) => input.supplierPartyIds.includes(row.supplierPartyId) && inWindow(row.openedAt, input));
  const ledgerRows: MyAuctionLedgerReader = {
    findRosterFacts: async (_snapshot, input) => rosterIn(input),
    // 참여 수 관측은 부르는 쪽이 켤 때만 싣는다(drizzle reader와 같다).
    findObservedRounds: async (_snapshot, input) => observedRows
      .filter((row) => input.registeredBusinessIds.includes(row.registeredBusinessId) && inWindow(row.round.openedAt, input))
      .map(({ listedBidCount, ...row }) => (input.withListedBidCount === true ? { ...row, listedBidCount: listedBidCount ?? null } : row)),
    listMonthKeys: async () => [],
  };
  const results: ResultPeriodReader = { findRosterResultFacts: async (_snapshot, input) => rosterIn(input) };
  const topSidoCalls: Parameters<MyHomeReader["findTopSido"]>[1][] = [];
  const closingCalls: (readonly bigint[])[] = [];
  const homeRows: MyHomeReader = {
    findClosings: async (_snapshot, ids) => {
      closingCalls.push(ids);
      return new Map([...CLOSINGS].filter(([id]) => ids.includes(id)));
    },
    findTopSido: async (_snapshot, input) => {
      topSidoCalls.push(input);
      return options.topSido === undefined ? TOP_SIDO : options.topSido;
    },
    findRosterFacts: async (_snapshot, input) => rosterIn(input).map((row) => ({
      ...row,
      rosterSize: row.bidderCount,
      itemLabel: "육류",
      winner: row.awardDecision === null ? null : { supplierPartyId: row.awardDecision.supplierPartyId, label: `업체-${row.awardDecision.supplierPartyId}` },
    })),
  };
  const cursors: ResultSeenCursorReader = {
    readCursor: async () => (options.cursor === undefined || options.cursor === null ? null : { seenThrough: options.cursor, updatedAt: options.cursor }),
  };
  const snapshot = createUnitOfWork({ transaction: (work) => work({} as never) });
  const clock = fixedClock(options.now ?? NOW);
  const replay = options.replay ?? REPLAY;
  const tallies = new MyResultTallyReader(registered, ledger, ledgerRows, results, new AccountReplayValues(replay));
  const readiness: ReadinessReader = {
    read: async () => ({
      businesses: businesses.map((each) => ({ registeredBusinessId: each.registeredBusinessId, firstEatObservedAt: options.connected?.get(each.registeredBusinessId) ?? null })),
      passes: [],
    }),
  };
  const home = new GetMyHome(snapshot, tallies, registered, ledger, homeRows, ledgerRows, new AccountReplayValues(replay), cursors, readiness, clock);
  const periods = new GetMyResultPeriods(snapshot, tallies, ledgerRows, clock);
  return { home, periods, basisCalls, topSidoCalls, closingCalls };
}

const run = <A, E>(effect: Effect.Effect<A, E>) => Effect.runPromise(Effect.match(effect, {
  onFailure: (left) => ({ _tag: "Left" as const, left }),
  onSuccess: (right) => ({ _tag: "Right" as const, right }),
}));

async function homeOf(options: Options = {}, businessIds: readonly bigint[] | null = null): Promise<MyHomeRecord> {
  const result = await run(harness(options).home.execute({ workspaceId: WORKSPACE, principalId: PRINCIPAL, businessIds }));
  if (result._tag !== "Right") throw new Error(`성공해야 한다: ${String(result.left)}`);
  return result.right;
}

const krwOf = (amount: string) => krw(canonicalDecimal(amount, 2));

async function withRegion(businessIds: readonly bigint[] | null, options: Options = {}) {
  const { home, topSidoCalls } = harness(options);
  const result = await run(home.execute({ workspaceId: WORKSPACE, principalId: PRINCIPAL, businessIds, includeRegion: true }));
  if (result._tag !== "Right") throw new Error(`성공해야 한다: ${String(result.left)}`);
  return { response: myHomeV2ResponseSchema.parse(toMyHomeResponse(result.right)), topSidoCalls };
}

describe("홈 집계 getMyHome", () => {
  test("내 지역은 고른 사업장이 이번 달까지 12달에 넣은 공고로 묻고, 고른 시도에 이름과 표본을 붙인다", async () => {
    const all = await withRegion(null);
    expect(all.response.region).toEqual({
      sido: { codeValueId: "9101", code: "48", scheme: "eat:auction-location-sido", label: "경남" }, auctionCount: 3, countedAuctions: 5,
    });
    // 놓쳤지만 eatbid면 낙찰과 같은 기간이다: 2026-01-01 0시(KST)부터 지금까지.
    const year = { openedFrom: Temporal.Instant.from("2025-12-31T15:00:00Z"), openedBefore: NOW };
    expect(all.topSidoCalls).toEqual([{ ...year, supplierPartyIds: [7701n, 7702n] }]);
    expect((await withRegion([5n])).topSidoCalls).toEqual([{ ...year, supplierPartyIds: [7702n] }]);
  });

  test("내 지역은 물어본 요청에만 싣고, 묻지 않은 응답의 칸은 내 지역이 생기기 전과 같다", async () => {
    const { home, topSidoCalls } = harness();
    const plain = await run(home.execute({ workspaceId: WORKSPACE, principalId: PRINCIPAL, businessIds: null }));
    if (plain._tag !== "Right") throw new Error("성공해야 한다");
    expect(topSidoCalls).toEqual([]);

    const { region, ...rest } = (await withRegion(null)).response;
    expect(region).not.toBeUndefined();
    const response = myHomeV2ResponseSchema.parse(toMyHomeResponse(plain.right));
    // 배포된 Web이 받던 칸을 손으로 적는다. 두 응답을 서로 견주기만 하면 둘 다 바뀐 것을 놓친다.
    expect(Object.keys(response).sort()).toEqual(["basis", "businesses", "month", "openingDay", "replayWins", "situation", "thisMonth", "today"]);
    expect(JSON.stringify(response)).toBe(JSON.stringify(rest));
  });

  test("넣은 공고의 시도를 하나도 읽지 못했거나 회차 요약 build가 없으면 내 지역은 null이다", async () => {
    expect((await withRegion(null, { topSido: null })).response.region).toBeNull();
    expect((await withRegion(null, { roundBuild: null })).response.region).toBeNull();
  });

  test("이번 달 숫자와 날짜별 숫자는 결과 화면 기간 집계의 같은 달·같은 날 숫자와 같은 공고 단위 숫자다", async () => {
    const { home, periods } = harness();
    const homeResult = await run(home.execute({ workspaceId: WORKSPACE, principalId: PRINCIPAL, businessIds: null }));
    const periodsResult = await run(periods.execute({ workspaceId: WORKSPACE, businessIds: null, daysOfMonth: kstMonth("2026-12") }));
    if (homeResult._tag !== "Right" || periodsResult._tag !== "Right") throw new Error("둘 다 성공해야 한다");
    const response = myHomeV2ResponseSchema.parse(toMyHomeResponse(homeResult.right));
    const screen = myResultPeriodsV1ResponseSchema.parse(toMyResultPeriodsResponse(periodsResult.right));
    if (response.thisMonth.kind !== "rows") throw new Error("이번 달 줄이 있어야 한다");

    expect(response.thisMonth.figures).toEqual(screen.months.find((row) => row.month === "2026-12")!.figures);
    expect(screen.daysOfMonth?.month).toBe("2026-12");
    expect(response.thisMonth.days).toEqual(screen.daysOfMonth!.days);
    // 11월: 8102 하한미달, 8104는 사업장 3 낙찰·사업장 5 하한 위라 공고 하나의 낙찰이다. 사업장마다 세면 줄 셋이다.
    const november = screen.months.find((row) => row.month === "2026-11")!.figures;
    expect(november).toMatchObject({ entered: 2, won: 1, aboveFloor: 0, belowFloor: 1, replay: { kind: "counted", compared: 2, won: 2 } });
    const perBusiness = screen.businesses.map((each) => each.months.find((month) => month.month === "2026-11")!.figures.entered);
    expect(perBusiness.reduce((sum, count) => sum + count, 0)).toBe(3);
    expect(response.basis).toEqual({
      asOf: "2026-12-03T03:00:00Z",
      calculationVersion: MY_HOME_CALCULATION_VERSION,
      roundSummaryBuildId: "601",
      replayBuild: { buildId: "7001", computedAt: "2026-12-02T00:00:00Z" },
    });
  });

  test("결과 화면은 날짜별 달을 고르지 않으면 응답에 그 key가 없다", async () => {
    const { periods } = harness();
    const result = await run(periods.execute({ workspaceId: WORKSPACE, businessIds: null }));
    if (result._tag !== "Right") throw new Error("성공해야 한다");

    expect("daysOfMonth" in toMyResultPeriodsResponse(result.right)).toBe(false);
  });

  test("놓쳤지만 eatbid면 낙찰은 12달의 견준 공고에서 내 사업장 어느 곳도 낙찰하지 못한 공고만 세고 금액을 더한다", async () => {
    const response = myHomeV2ResponseSchema.parse(toMyHomeResponse(await homeOf()));
    if (response.replayWins.kind !== "counted") throw new Error("다시 계산한 값이 있어야 한다");

    expect(`${response.replayWins.fromMonth}~${response.replayWins.throughMonth}`).toBe("2026-01~2026-12");
    // 견준 공고는 8102·8103·8104다. 8104는 실제로 낙찰했고(89.1020%, 891,020원) 나머지 둘을 놓쳤다. 세 공고 모두 다시 계산한 값이면 낙찰이다.
    // 8104는 두 사업장 값이 모두 낙찰이지만 공고 하나이고 금액도 하나(90만 원)만 센다.
    expect(response.replayWins.figures).toEqual({
      compared: 3,
      won: 1,
      wonAmount: { amount: "891020.00", currency: "KRW" },
      replayWon: 3,
      replayAmount: { amount: "2700900.00", currency: "KRW" },
      missed: 2,
      replayWonMissed: 2,
      replayAmountMissed: { amount: "1800900.00", currency: "KRW" },
    });
    expect(response.replayWins.months).toHaveLength(12);
    const october = response.replayWins.months.find((row) => row.month === "2026-10")!.figures;
    expect(october).toMatchObject({ compared: 1, won: 0, missed: 1, replayWonMissed: 1 });
    const june = response.replayWins.months.find((row) => row.month === "2026-06")!.figures;
    expect(june).toMatchObject({ compared: 0, replayWon: 0, replayAmount: { amount: "0.00", currency: "KRW" } });
  });

  test("커서보다 늦게 나온 내 결과가 있으면 새 결과이고 공고 수·센 기준 시각·가장 늦은 발행 시각을 싣는다", async () => {
    const cursor = Temporal.Instant.from("2026-12-03T01:00:00Z");
    const record = await homeOf({ cursor });

    expect(record.situation).toMatchObject({
      kind: "new-results", total: 1, seenThrough: cursor, latestPublishedAt: Temporal.Instant.from("2026-12-03T01:25:00Z"),
    });
    if (record.situation.kind !== "new-results") throw new Error("새 결과여야 한다");
    expect(record.situation.rows.map((row) => row.auctionAttemptId)).toEqual([8110n]);
  });

  test("새 결과를 이미 확인했고 오늘 내 개찰이 있으면 개찰 날이다", async () => {
    const record = await homeOf({ cursor: Temporal.Instant.from("2026-12-03T01:25:00Z") });

    expect(record.situation).toEqual({ kind: "opening-day" });
  });

  test("한 번도 확인하지 않은 사람은 오늘(KST) 0시 뒤에 나온 결과만 새 결과로 보고 그 시각을 기준으로 싣는다", async () => {
    // 내일(12-04) 08:00 KST에 연다. 어제 나온 8110 결과는 새 결과가 아니고 오늘은 09:00 개찰 하나만 남았다.
    const record = await homeOf({ cursor: null, now: Temporal.Instant.from("2026-12-03T23:00:00Z") });
    expect(record.situation).toEqual({ kind: "opening-day" });

    const sameDay = await homeOf({ cursor: null });
    expect(sameDay.situation).toMatchObject({ kind: "new-results", seenThrough: Temporal.Instant.from("2026-12-02T15:00:00Z") });
  });

  test("오늘 내 개찰은 KST 자정으로 자르고 공고 단위로 결과 나옴·명단 대기·개찰 전과 시간대마다 세 상태를 센다", async () => {
    const day = (await homeOf()).openingDay;
    if (day === null) throw new Error("개찰 날이 있어야 한다");

    // 오늘: 8111(00:00), 8112(09:30, 명단 대기), 8110(10:00, 결과 나옴), 8120 둘·8121(14:00, 개찰 전). 12-02 23:59 KST에 개찰한 8109는 오늘이 아니다.
    expect(day.rows.map((row) => row.auctionAttemptId)).toEqual([8111n, 8112n, 8110n, 8120n, 8120n, 8121n]);
    expect(day).toMatchObject({ day: "2026-12-03", today: true, auctionCount: 5, resulted: 2, rosterPending: 1, beforeOpening: 2 });
    expect(day.hours).toEqual([
      { hour: 0, auctionCount: 1, resulted: 1, rosterPending: 0, beforeOpening: 0 },
      { hour: 9, auctionCount: 1, resulted: 0, rosterPending: 1, beforeOpening: 0 },
      { hour: 10, auctionCount: 1, resulted: 1, rosterPending: 0, beforeOpening: 0 },
      { hour: 14, auctionCount: 2, resulted: 0, rosterPending: 0, beforeOpening: 2 },
    ]);
    // 14:00 KST 줄은 셋(8120 사업장 3·5, 8121)이지만 공고는 둘이다.
    expect(day.next).toMatchObject({ openedAt: Temporal.Instant.from("2026-12-03T05:00:00Z"), day: "2026-12-03", auctionCount: 2 });
    const opened = day.rows[2]!.state;
    expect(opened.kind === "opened" && opened.rank).toEqual({ rank: 3, of: 9 });
  });

  test("한 시간대에 결과 나옴·명단 대기·개찰 전이 섞이면 그 시의 세 수가 공고 수와 맞는다", async () => {
    // 09:45 KST다. 9시대에 8113(09:10, 결과 나옴), 8112(09:30, 명단 대기), 8114(09:50, 개찰 전)가 있다. 10:00의 8110은 아직 개찰 전인데
    // 명단 줄이 아직 없고 확장 관측도 없어 줄이 없다.
    const day = (await homeOf({
      now: Temporal.Instant.from("2026-12-03T00:45:00Z"),
      extraRoster: [fact(8113n, 7701n, "2026-12-03T00:10:00Z")],
      extraObserved: [observed(3n, 8114n, "2026-12-03T00:50:00Z")],
    })).openingDay;
    if (day === null) throw new Error("개찰 날이 있어야 한다");

    expect(day.hours.find((hour) => hour.hour === 9)).toEqual({ hour: 9, auctionCount: 3, resulted: 1, rosterPending: 1, beforeOpening: 1 });
    for (const hour of day.hours) expect(hour.resulted + hour.rosterPending + hour.beforeOpening).toBe(hour.auctionCount);
    expect(day.next).toMatchObject({ openedAt: Temporal.Instant.from("2026-12-03T00:50:00Z"), auctionCount: 1 });
  });

  test("오늘 마지막 개찰이 지나도 개찰 날은 자정까지 오늘이고 다음 개찰은 다른 날이어도 싣는다", async () => {
    // 15:00 KST다. 14:00의 8120·8121은 개찰했지만 명단이 아직 없다. 다음 내 개찰은 내일 09:00의 8122다.
    const day = (await homeOf({ cursor: Temporal.Instant.from("2026-12-03T01:25:00Z"), now: Temporal.Instant.from("2026-12-03T06:00:00Z") })).openingDay;

    expect(day).toMatchObject({
      day: "2026-12-03", today: true, auctionCount: 5, resulted: 2, rosterPending: 3, beforeOpening: 0,
      next: { openedAt: Temporal.Instant.from("2026-12-04T00:00:00Z"), day: "2026-12-04", auctionCount: 1 },
    });
  });

  test("개찰한 줄에는 품목·하한·낙찰 업체를, 개찰 전 줄에는 확장이 본 내가 넣은 값과 참여 수의 마지막 관측을 싣는다", async () => {
    const response = myHomeV2ResponseSchema.parse(toMyHomeResponse(await homeOf()));
    if (response.openingDay.kind !== "rows") throw new Error("개찰 날이 있어야 한다");
    const rows = response.openingDay.rows;

    const opened = rows.find((row) => row.auctionId === "8110")!;
    expect(opened.itemLabel).toBe("육류");
    if (opened.state.kind !== "opened") throw new Error("개찰한 줄이어야 한다");
    expect(opened.state.winner).toEqual({ supplierPartyId: "9999", name: "업체-9999" });
    // 하한 90%는 예정가격(99만 원) 기준이라 기초금액 대비 89.1000%, 891,000원이다.
    expect(opened.state.floor).toEqual({ rate: { value: "89.1000", unit: "percentage-points" }, amount: { amount: "891000.00", currency: "KRW" } });
    const pending = rows.find((row) => row.auctionId === "8112")!;
    expect(pending.state.kind === "opened" && pending.state.floor?.rate.value).toBe("89.1000");
    const before = rows.find((row) => row.auctionId === "8120" && row.businessId === "3")!;
    expect(before.itemLabel).toBe("육류, 가금류");
    // 891,020원 ÷ 기초금액 1,000,000원 = 89.1020%. 금액은 관측 그대로다.
    expect(before.state).toEqual({
      kind: "before-opening",
      submitted: { rate: { value: "89.1020", unit: "percentage-points" }, amount: { amount: "891020.00", currency: "KRW" } },
      listedBidCount: { count: 55, observedAt: "2026-12-03T02:40:00Z" },
    });
    const otherBusiness = rows.find((row) => row.auctionId === "8120" && row.businessId === "5")!;
    expect(otherBusiness.state).toMatchObject({ kind: "before-opening", submitted: null });
    const unlisted = rows.find((row) => row.auctionId === "8121")!;
    expect(unlisted.state).toMatchObject({ kind: "before-opening", listedBidCount: null });
  });

  test("오늘 내 개찰이 없는 날(주말)은 개찰 없는 날이고 개찰 날은 다음 개찰일이다", async () => {
    // 2026-12-05(토) 10:00 KST다. 새 결과는 커서로 모두 확인했다.
    const record = await homeOf({ cursor: Temporal.Instant.from("2026-12-04T00:00:00Z"), now: Temporal.Instant.from("2026-12-05T01:00:00Z") });

    expect(record.situation).toEqual({ kind: "no-opening" });
    expect(record.openingDay).toMatchObject({
      day: "2026-12-07", today: false, auctionCount: 1, beforeOpening: 1,
      hours: [{ hour: 9, auctionCount: 1, resulted: 0, rosterPending: 0, beforeOpening: 1 }],
      next: { openedAt: Temporal.Instant.from("2026-12-07T00:00:00Z"), day: "2026-12-07", auctionCount: 1 },
    });
  });

  test("이번 달 내 개찰은 줄을 늦은 순으로 싣고 개찰한 공고를 공고 단위로 날마다 센다", async () => {
    const month = (await homeOf()).thisMonth;
    if (month === null) throw new Error("이번 달 줄이 있어야 한다");

    expect(month.rows.map((row) => row.auctionAttemptId)).toEqual([8123n, 8122n, 8121n, 8120n, 8120n, 8110n, 8112n, 8111n, 8109n, 8106n]);
    expect(month.total).toBe(10);
    // 개찰한 공고: 12-01 8106, 12-02 8109, 12-03 8111·8112·8110. 앞으로 개찰할 줄은 숫자에 들지 않는다.
    expect(month.days.map((entry) => [entry.day as string, entry.figures.entered])).toEqual([["2026-12-01", 1], ["2026-12-02", 1], ["2026-12-03", 3]]);
    expect(month.figures.entered).toBe(5);
    expect(month.figures.rosterPending).toBe(1);
  });

  test("한 공고에 두 사업장이 다른 결과로 넣으면 이번 달 숫자는 공고 1건이고 결과는 낙찰이다", async () => {
    // 12월 2일 8130에 사업장 3이 낙찰, 사업장 5가 하한미달이다.
    const month = (await homeOf({
      extraRoster: [
        fact(8130n, 7701n, "2026-12-02T02:00:00Z", { ...won, awardDecision: { supplierPartyId: 7701n, awardedRate: observedBidRate("90.002") } }),
        fact(8130n, 7702n, "2026-12-02T02:00:00Z", below),
      ],
    })).thisMonth;
    if (month === null) throw new Error("이번 달 줄이 있어야 한다");

    expect(month.rows.filter((row) => row.auctionAttemptId === 8130n)).toHaveLength(2);
    expect(month.days.find((entry) => entry.day === "2026-12-02")?.figures).toMatchObject({ entered: 2, won: 1, belowFloor: 0 });
  });

  test("사업장마다 확장 연결 시각을 싣고 연결하지 않은 사업장은 null이다", async () => {
    const connectedAt = Temporal.Instant.from("2026-11-01T00:00:00Z");
    const response = myHomeV2ResponseSchema.parse(toMyHomeResponse(await homeOf({ connected: new Map([[3n, connectedAt]]) })));

    expect(response.businesses).toEqual([
      { businessId: "3", linked: true, extensionConnectedAt: "2026-11-01T00:00:00Z" },
      { businessId: "5", linked: true, extensionConnectedAt: null },
    ]);
  });

  test("한 칸의 원천이 비면 그 칸만 빈 상태이고 나머지 칸은 그대로다", async () => {
    const noRounds = myHomeV2ResponseSchema.parse(toMyHomeResponse(await homeOf({ roundBuild: null })));
    expect(noRounds.thisMonth).toEqual({ kind: "empty", month: "2026-12" });
    expect(noRounds.replayWins).toEqual({ kind: "no-replay", fromMonth: "2026-01", throughMonth: "2026-12" });
    expect(noRounds.basis.roundSummaryBuildId).toBeNull();

    const noReplay = myHomeV2ResponseSchema.parse(toMyHomeResponse(await homeOf({
      replay: { read: async () => ({ build: null, byParty: new Map() }) },
    })));
    expect(noReplay.replayWins).toEqual({ kind: "no-replay", fromMonth: "2026-01", throughMonth: "2026-12" });
    expect(noReplay.thisMonth.kind).toBe("rows");
    expect(noReplay.openingDay.kind).toBe("rows");
  });

  test("업체 10곳 계정은 사업장을 모두 싣고 고른 사업장으로 숫자와 줄을 좁힌다", async () => {
    const ten = [business(3n, 7701n), business(5n, 7702n), ...Array.from({ length: 8 }, (_, index) => business(BigInt(10 + index), BigInt(7710 + index)))];
    const all = await homeOf({ businesses: ten });
    expect(all.businesses).toHaveLength(10);
    expect([...new Set(all.openingDay?.rows.map((row) => row.registeredBusinessId))].sort()).toEqual([3n, 5n]);

    const picked = await homeOf({ businesses: ten }, [5n]);
    expect(picked.businesses.map((row) => row.registeredBusinessId)).toEqual([5n]);
    expect(picked.thisMonth?.rows.every((row) => row.registeredBusinessId === 5n)).toBe(true);
    expect(picked.openingDay).toMatchObject({ auctionCount: 4, resulted: 1, rosterPending: 1, beforeOpening: 2 });
  });

  test("사업장 하나만 고르면 고르지 않은 사업장이 낙찰한 공고도 그 사업장에게는 놓친 공고다", async () => {
    // 8104는 사업장 3(7701)이 낙찰하고 사업장 5(7702)는 하한 위였다. 사업장 5만 고르면 8104는 놓쳤고 사업장 5의 값이면 낙찰이다.
    const picked = await homeOf({}, [5n]);

    expect(picked.replayWins.comparison).toEqual({
      compared: 1,
      won: 0,
      wonAmount: krwOf("0.00"),
      replayWon: 1,
      replayAmount: krwOf("900000.00"),
      missed: 1,
      replayWonMissed: 1,
      replayAmountMissed: krwOf("900000.00"),
    });
  });

  test("사업장을 골라도 새 결과는 계정 사업장 전부로 센다", async () => {
    // 사업장 5만 골랐다. 새 결과 8110은 사업장 3의 결과다 — 고른 사업장만 세면 화면이 그 발행 시각까지 커서를 옮겨 8110이 보이지 않은 채 확인된다.
    const record = await homeOf({ cursor: Temporal.Instant.from("2026-12-03T01:00:00Z") }, [5n]);

    expect(record.situation.kind === "new-results" && record.situation.rows.map((row) => [row.auctionAttemptId, row.registeredBusinessId])).toEqual([[8110n, 3n]]);
    expect(record.openingDay?.rows.every((row) => row.registeredBusinessId === 5n)).toBe(true);
    expect(record.thisMonth?.rows.some((row) => row.auctionAttemptId === 8110n)).toBe(false);
  });

  test("오늘 마감하는 공고에 내가 넣은 줄을 마감이 이른 차례로 싣고, 어제 마감한 공고와 마감 시각을 모르는 공고는 뺀다", async () => {
    const { home, closingCalls } = harness();
    const result = await run(home.execute({ workspaceId: WORKSPACE, principalId: PRINCIPAL, businessIds: null, includeClosingToday: true }));
    if (result._tag !== "Right") throw new Error("성공해야 한다");
    const response = myHomeV2ResponseSchema.parse(toMyHomeResponse(result.right));

    // 오늘보다 앞서 개찰한 공고(8109)의 마감 시각은 묻지 않고, 사업장 둘이 넣은 공고(8120)도 한 번만 묻는다.
    expect(closingCalls.map((ids) => [...ids].sort())).toEqual([[8110n, 8111n, 8112n, 8120n, 8121n, 8122n, 8123n]]);
    expect(response.closingToday?.map(({ auctionId, businessId, closesAt, state }) => [auctionId, businessId, closesAt, state.kind])).toEqual([
      ["8111", "5", "2026-12-02T15:00:00Z", "opened"],
      ["8110", "3", "2026-12-03T00:00:00Z", "opened"],
      ["8120", "3", "2026-12-03T04:00:00Z", "before-opening"],
      ["8120", "5", "2026-12-03T04:00:00Z", "before-opening"],
      ["8122", "3", "2026-12-03T08:00:00Z", "before-opening"],
    ]);
    expect(HOME_CLOSING_TODAY_ROWS).toBe(maxMyHomeMonthRows);
  });

  test("오늘 마감하는 내 공고는 고른 사업장의 줄만 싣고, 묻지 않은 요청에는 칸도 읽기도 없다", async () => {
    const picked = harness();
    const one = await run(picked.home.execute({ workspaceId: WORKSPACE, principalId: PRINCIPAL, businessIds: [5n], includeClosingToday: true }));
    if (one._tag !== "Right") throw new Error("성공해야 한다");
    expect(one.right.closingToday?.map(({ row }) => [row.auctionAttemptId, row.registeredBusinessId])).toEqual([[8111n, 5n], [8120n, 5n]]);

    const plain = harness();
    const none = await run(plain.home.execute({ workspaceId: WORKSPACE, principalId: PRINCIPAL, businessIds: null }));
    if (none._tag !== "Right") throw new Error("성공해야 한다");
    expect(toMyHomeResponse(none.right)).not.toHaveProperty("closingToday");
    expect(plain.closingCalls).toEqual([]);
  });

  test("이용권 없는 계정도 지난 결과와 다시 계산한 값의 숫자를 싣는다", async () => {
    const record = await homeOf();

    expect(record.replayWins.comparison).toMatchObject({ compared: 3, replayWon: 3 });
    expect(record.replayWins.comparison?.wonAmount).toEqual(krwOf("891020.00"));
    const past = record.thisMonth?.rows.find((row) => row.auctionAttemptId === 8110n);
    expect(past?.state.kind === "opened" && past.state.replay.state).toBe("none");
  });

  test("숫자와 줄이 서로 다른 회차 요약 build를 보면 한 번 더 읽어 같은 build로 낸다", async () => {
    // 첫 읽기는 숫자 601·줄 602로 어긋나고, 다시 읽으면 둘 다 602다.
    const [old, next] = [{ buildId: 601n, publicationsAfterBuild: 0, resultsThrough: null }, { buildId: 602n, publicationsAfterBuild: 0, resultsThrough: null }];
    const { home, basisCalls } = harness({ roundBases: [old, next, next, next] });
    const result = await run(home.execute({ workspaceId: WORKSPACE, principalId: PRINCIPAL, businessIds: null }));
    if (result._tag !== "Right") throw new Error("성공해야 한다");

    expect(basisCalls).toEqual([old, next, next, next]);
    expect(result.right.roundSummary).toEqual(next);
  });

  test("build가 같아도 숫자와 줄 사이에 새 수집이 발행을 끝냈으면 한 번 더 읽는다", async () => {
    const collected = (publicationsAfterBuild: number, resultsThrough: string) =>
      ({ buildId: 601n, publicationsAfterBuild, resultsThrough: Temporal.Instant.from(resultsThrough) });
    const [first, second] = [collected(1, "2026-12-10T02:00:00Z"), collected(2, "2026-12-10T02:12:00Z")];
    const { home, basisCalls } = harness({ roundBases: [first, second, second, second] });
    const result = await run(home.execute({ workspaceId: WORKSPACE, principalId: PRINCIPAL, businessIds: null }));
    if (result._tag !== "Right") throw new Error("성공해야 한다");

    expect(basisCalls).toHaveLength(4);
    expect(result.right.roundSummary).toEqual(second);
  });

  test("남의 사업장을 고르면 읽기 전에 403이다", async () => {
    const { home, basisCalls } = harness();
    const result = await run(home.execute({ workspaceId: WORKSPACE, principalId: PRINCIPAL, businessIds: [99n] }));

    expect(result._tag === "Left" && result.left).toBeInstanceOf(RegisteredBusinessForbidden);
    expect(basisCalls).toEqual([]);
  });
});
