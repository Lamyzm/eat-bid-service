import { describe, expect, test } from "bun:test";
import { myHomeV1ResponseSchema, type MyResultFiguresWire } from "@eatbid/contracts";
import { bidRate, canonicalDecimal, fixedClock, krw, observedBidRate, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import { createUnitOfWork } from "../../../platform/database/unit-of-work";
import { RegisteredBusinessForbidden, type RegisteredBusinessRecord } from "../../account/application/account-repository";
import type { RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import type { ResultSeenCursorReader } from "../../account/application/result-seen-cursor-repository";
import { toMyHomeResponse } from "../presentation/http/my-home.presenter";
import { toMyResultPeriodsResponse } from "../presentation/http/my-result-periods.presenter";
import type { FirmReplayRecord, ReplayValueReader } from "./auction-ledger-replay";
import type { AuctionLedgerFactRecord, AuctionLedgerReader } from "./auction-ledger-reader";
import { percentagePointDifference } from "../domain/percentage-point-difference";
import { NO_BID_BOARD_CONDITIONS, resolveBidBoardScope } from "./bid-board-scope";
import type { BusinessAreaRecord } from "./business-area-reader";
import { GetMyHome, type MyHomeRecord } from "./get-my-home";
import { GetMyResultPeriods } from "./get-my-result-periods";
import type { MyAuctionLedgerReader, ObservedLedgerRoundRecord } from "./my-auction-ledger-reader";
import type { MyHomeReader, MyHomeRosterFactRecord } from "./my-home-reader";
import { MyResultTallyReader } from "./my-result-tallies";
import { boardQuery, dueClosesBefore } from "./open-board-listing";
import type { OpenAuctionQuery, OpenAuctionReader, OpenAuctionRecord } from "./open-auction-reader";
import type { ResultPeriodReader } from "./result-period-reader";

const WORKSPACE = 4n;
const PRINCIPAL = 70n;
/** 2026-12-03(목) 12:00 KST다. 증거 기간은 8~11월, 월별 결과는 8~12월이다. */
const NOW = Temporal.Instant.from("2026-12-03T03:00:00Z");

const business = (registeredBusinessId: bigint, supplierPartyId: bigint | null): RegisteredBusinessRecord => ({
  registeredBusinessId,
  businessNumber: "9000000016",
  registeredAt: Temporal.Instant.from("2026-10-10T02:25:00Z"),
  supplier: supplierPartyId === null ? { kind: "unobserved" } : { kind: "linked", supplierPartyId },
  location: null,
});

type HomeFact = AuctionLedgerFactRecord & Pick<MyHomeRosterFactRecord, "ownRank" | "resultVisibleAt">;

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
 * - 8110: 오늘 10:00 KST 개찰, 10:25 KST 결과가 처음 실림.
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
  fact(8110n, 7701n, "2026-12-03T01:00:00Z", { resultVisibleAt: Temporal.Instant.from("2026-12-03T01:25:00Z") }),
];

const round = (record: AuctionLedgerFactRecord): ObservedLedgerRoundRecord["round"] => {
  const { supplierPartyId: _party, ...rest } = record;
  return { ...rest, ownBidCount: 0, ownLowestRate: null, ownLowestValidRate: null };
};
/**
 * 확장이 넣은 금액을 관측한 공고다(명단 줄이 없다).
 * - 8112: 오늘 09:30 KST에 개찰했지만 명단 블록이 아직 없다(명단 대기).
 * - 8120·8121: 오늘 14:00 KST에 개찰할 공고 둘이고, 8120에는 사업장 3·5가 함께 넣었다(줄 셋, 공고 둘).
 * - 8122: 내일(12-04) 09:00, 8123: 다음 주 월요일(12-07) 09:00.
 */
const observed = (registeredBusinessId: bigint, auctionAttemptId: bigint, openedAt: string): ObservedLedgerRoundRecord =>
  ({ registeredBusinessId, round: { ...round(fact(auctionAttemptId, 0n, openedAt)), rosterObserved: false } });
const OBSERVED: ObservedLedgerRoundRecord[] = [
  observed(5n, 8112n, "2026-12-03T00:30:00Z"),
  observed(3n, 8120n, "2026-12-03T05:00:00Z"),
  observed(5n, 8120n, "2026-12-03T05:00:00Z"),
  observed(5n, 8121n, "2026-12-03T05:00:00Z"),
  observed(3n, 8122n, "2026-12-04T00:00:00Z"),
  observed(3n, 8123n, "2026-12-07T00:00:00Z"),
];

const replayRound = (multipleTenThousandths: number, won: boolean) => new Map([["b0" as const, { modelId: "b0" as const, multipleTenThousandths, won, inSample: false }]]);
const REPLAY: ReplayValueReader = {
  read: async (input) => {
    const firm: FirmReplayRecord = {
      months: [],
      rounds: new Map([[8102n, replayRound(10000, true)], [8103n, replayRound(10010, true)], [8104n, replayRound(10000, true)]]),
    };
    return {
      build: { buildId: 7001n, computedAt: Temporal.Instant.from("2026-12-02T00:00:00Z") },
      byParty: new Map(input.supplierPartyIds.includes(7701n) ? [[7701n, firm]] : []),
    };
  },
};

const area = (codeValueId: bigint) => ({ codeValueId, code: `A${codeValueId}`, scheme: "eat:eligibility-area", label: null });

function openAuction(auctionAttemptId: bigint, closesAt: string, areas: readonly bigint[]): OpenAuctionRecord {
  return {
    auctionAttemptId,
    organization: { organizationId: 51n, label: "김해임호고등학교", type: "school" },
    itemLabel: "돈육",
    title: "축산물 구매",
    displayBidNo: `O-${auctionAttemptId}`,
    soloBidMethod: null,
    changeKind: null,
    floorRate: bidRate(canonicalDecimal("90.000", 3)),
    region: null,
    eligibilityAreas: areas.map(area),
    termsRevisionId: 1n,
    closesAt: Temporal.Instant.from(closesAt),
    baseAmount: krw(canonicalDecimal("1000000.00", 2)),
    bidCount: null,
    observedAt: NOW,
    sourceLastChangedAt: null,
    orgSummary: null,
  };
}

interface Options {
  readonly businesses?: readonly RegisteredBusinessRecord[];
  readonly roundBuild?: bigint | null;
  /** 활성 회차 요약 build를 부를 때마다 차례로 낸다(build가 읽기 사이에 바뀌는 경우). */
  readonly roundBuilds?: readonly bigint[];
  readonly cursor?: Temporal.Instant | null;
  readonly now?: Temporal.Instant;
  readonly areas?: readonly BusinessAreaRecord[];
  readonly replay?: ReplayValueReader;
}

function harness(options: Options = {}) {
  const businesses = options.businesses ?? [business(3n, 7701n), business(5n, 7702n)];
  const registered: RegisteredBusinessReader = { find: async () => { throw new Error("쓰지 않는다"); }, list: async () => businesses };
  const buildCalls: bigint[] = [];
  const ledger: AuctionLedgerReader = {
    activeRoundSummaryBuildId: async () => {
      const next = options.roundBuilds?.[buildCalls.length] ?? (options.roundBuild === undefined ? 601n : options.roundBuild);
      if (next !== null) buildCalls.push(next);
      return next;
    },
    findBySupplier: async () => [],
    findByOrganization: async () => [],
    organizationExists: async () => true,
    findCodeReferences: async () => new Map(),
    // 이용권이 없는 계정이다. 홈은 이용권을 묻지 않는다.
    listPassPeriods: async () => [],
  };
  const inWindow = (openedAt: Temporal.Instant, input: { openedFrom: Temporal.Instant; openedBefore: Temporal.Instant }) =>
    Temporal.Instant.compare(openedAt, input.openedFrom) >= 0 && Temporal.Instant.compare(openedAt, input.openedBefore) < 0;
  const rosterIn = (input: { openedFrom: Temporal.Instant; openedBefore: Temporal.Instant; supplierPartyIds: readonly bigint[] }) =>
    ROSTER.filter((row) => input.supplierPartyIds.includes(row.supplierPartyId) && inWindow(row.openedAt, input));
  const ledgerRows: MyAuctionLedgerReader = {
    findRosterFacts: async (_snapshot, input) => rosterIn(input),
    findObservedRounds: async (_snapshot, input) =>
      OBSERVED.filter((row) => input.registeredBusinessIds.includes(row.registeredBusinessId) && inWindow(row.round.openedAt, input)),
    listMonthKeys: async () => [],
    listChangedKeys: async () => ({ kind: "unknown-build" }),
  };
  const results: ResultPeriodReader = { findRosterResultFacts: async (_snapshot, input) => rosterIn(input) };
  const homeRows: MyHomeReader = {
    findRosterFacts: async (_snapshot, input) => rosterIn(input).map((row) => ({ ...row, rosterSize: row.bidderCount })),
  };
  const areas = options.areas ?? [
    { registeredBusinessId: 3n, source: "past-bids", areas: [area(901n)] },
    { registeredBusinessId: 5n, source: "past-bids", areas: [area(902n)] },
  ];
  const queries: OpenAuctionQuery[] = [];
  const openAuctions: OpenAuctionReader = {
    listOpen: async (query) => {
      queries.push(query);
      const auctions = [
        openAuction(9001n, "2026-12-03T08:00:00Z", [901n]),
        openAuction(9002n, "2026-12-05T02:00:00Z", [901n, 902n]),
        openAuction(9003n, "2026-12-09T02:00:00Z", [902n]),
      ];
      return {
        kind: "page",
        page: {
          auctions, nextCursor: null, sampleCount: auctions.length, eligibilityMatchedCount: auctions.length, eligibilityUnobservedCount: 0,
          snapshotLineage: { buildId: 333n, sourceReleaseId: "r", calcVersion: "c", computedAt: NOW, coverage: null, regionScheme: null },
          orgSummaryLineage: null,
        },
      };
    },
  };
  const cursors: ResultSeenCursorReader = {
    readCursor: async () => (options.cursor === undefined || options.cursor === null ? null : { seenThrough: options.cursor, updatedAt: options.cursor }),
  };
  const snapshot = createUnitOfWork({ transaction: (work) => work({} as never) });
  const clock = fixedClock(options.now ?? NOW);
  const replay = options.replay ?? REPLAY;
  const tallies = new MyResultTallyReader(registered, ledger, ledgerRows, results, replay);
  const home = new GetMyHome(snapshot, tallies, registered, ledger, homeRows, ledgerRows, replay, { read: async () => areas }, openAuctions, cursors, clock);
  const periods = new GetMyResultPeriods(snapshot, tallies, clock);
  return { home, periods, queries, areas, buildCalls };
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

/** 결과 화면 달 숫자를 더한다. 결과 화면이 고른 기간을 그리는 셈과 같다. */
function sumFigures(months: readonly MyResultFiguresWire[]): MyResultFiguresWire {
  const replays = months.flatMap((month) => month.replay.kind === "counted" ? [month.replay] : []);
  const add = (key: "entered" | "won" | "aboveFloor" | "belowFloor" | "failed" | "unknown" | "rosterPending") => months.reduce((sum, month) => sum + month[key], 0);
  return {
    entered: add("entered"), won: add("won"), aboveFloor: add("aboveFloor"), belowFloor: add("belowFloor"), failed: add("failed"), unknown: add("unknown"),
    rosterPending: add("rosterPending"),
    replay: replays.length === 0 ? { kind: "none" } : {
      kind: "counted",
      compared: replays.reduce((sum, replay) => sum + replay.compared, 0),
      won: replays.reduce((sum, replay) => sum + replay.won, 0),
      inSample: replays.reduce((sum, replay) => sum + replay.inSample, 0),
    },
  };
}

describe("홈 집계 getMyHome", () => {
  test("같은 기간이면 홈 머리 증거 숫자·월별 결과가 결과 화면 기간 집계와 같은 숫자다", async () => {
    const { home, periods } = harness();
    const homeResult = await run(home.execute({ workspaceId: WORKSPACE, principalId: PRINCIPAL, businessIds: null }));
    const periodsResult = await run(periods.execute({ workspaceId: WORKSPACE, businessIds: null }));
    if (homeResult._tag !== "Right" || periodsResult._tag !== "Right") throw new Error("둘 다 성공해야 한다");
    const response = myHomeV1ResponseSchema.parse(toMyHomeResponse(homeResult.right));
    const screen = toMyResultPeriodsResponse(periodsResult.right);
    const screenMonth = (month: string) => screen.months.find((row) => row.month === month)!.figures;

    if (response.evidence.kind !== "counted") throw new Error("증거 숫자가 있어야 한다");
    expect(`${response.evidence.fromMonth}~${response.evidence.throughMonth}`).toBe("2026-08~2026-11");
    expect(response.evidence.figures).toEqual(sumFigures(["2026-08", "2026-09", "2026-10", "2026-11"].map(screenMonth)));
    // 8~11월: 8102·8103 하한 미달, 8104 사업장 3 낙찰·사업장 5 하한 위. 7월 8100은 기간 밖이다.
    expect(response.evidence.figures).toMatchObject({ entered: 4, won: 1, replay: { kind: "counted", compared: 3, won: 3 } });
    if (response.monthly.kind !== "counted") throw new Error("월별 결과가 있어야 한다");
    expect(response.monthly.months.map((row) => row.month)).toEqual(["2026-08", "2026-09", "2026-10", "2026-11", "2026-12"]);
    for (const row of response.monthly.months) expect(row.figures).toEqual(screenMonth(row.month));
    // 사업장마다의 숫자도 결과 화면 사업장 숫자와 같다.
    for (const row of response.evidence.businesses) {
      const screenBusiness = screen.businesses.find((each) => each.businessId === row.businessId)!;
      const months = ["2026-08", "2026-09", "2026-10", "2026-11"].map((month) => screenBusiness.months.find((each) => each.month === month)!.figures);
      expect(row.figures).toEqual(sumFigures(months));
    }
    expect(response.basis).toMatchObject({ roundSummaryBuildId: "601", replayBuild: { buildId: "7001" }, openAuctionBuildId: "333" });
  });

  test("eatbid 값이었다면 낙찰된 공고는 실제로 낙찰한 줄을 빼고 낙찰 값에 가장 가까운 공고를 고른다", async () => {
    const record = await homeOf();
    const wins = record.replayWins.wins;
    if (wins === null) throw new Error("다시 계산한 값이 있어야 한다");

    expect(wins.rows.map((row) => row.auctionAttemptId)).toEqual([8102n, 8103n]);
    expect(wins.total).toBe(2);
    // 낙찰 값은 기초금액 대비 90.2880%다. 8102는 b0 1.0000배(90.0000%)라 0.2880%p, 8103은 1.0010배(90.0900%)라 0.1980%p로 더 가깝다.
    expect(wins.closest).toEqual({ auctionAttemptId: 8103n, registeredBusinessId: 3n, gap: percentagePointDifference("0.1980") });
  });

  test("커서보다 늦게 나온 내 결과가 있으면 오늘 개찰이 있어도 결과 새로 나옴(②)이고 가장 늦은 발행 시각을 싣는다", async () => {
    const record = await homeOf({ cursor: Temporal.Instant.from("2026-12-03T01:00:00Z") });

    expect(record.situation).toMatchObject({ kind: "new-results", total: 1, latestPublishedAt: Temporal.Instant.from("2026-12-03T01:25:00Z") });
    if (record.situation.kind !== "new-results") throw new Error("②여야 한다");
    expect(record.situation.rows.map((row) => row.auctionAttemptId)).toEqual([8110n]);
  });

  test("새 결과를 이미 확인했고 오늘 내 개찰이 있으면 개찰 날(①)이다", async () => {
    const record = await homeOf({ cursor: Temporal.Instant.from("2026-12-03T01:25:00Z") });

    expect(record.situation).toEqual({ kind: "opening-day" });
  });

  test("한 번도 확인하지 않은 사람은 오늘(KST) 0시 뒤에 나온 결과만 새 결과로 본다", async () => {
    // 내일(12-04) 08:00 KST에 연다. 어제 나온 8110 결과는 새 결과가 아니고 오늘은 09:00 개찰 하나만 남았다.
    const record = await homeOf({ cursor: null, now: Temporal.Instant.from("2026-12-03T23:00:00Z") });
    expect(record.situation).toEqual({ kind: "opening-day" });

    const sameDay = await homeOf({ cursor: null });
    expect(sameDay.situation.kind).toBe("new-results");
  });

  test("오늘 내 개찰이 없는 날(주말)은 개찰 없는 날(③)이고 다음 개찰일의 첫 시각을 낸다", async () => {
    // 2026-12-05(토) 10:00 KST다. 새 결과는 커서로 모두 확인했다.
    const record = await homeOf({ cursor: Temporal.Instant.from("2026-12-04T00:00:00Z"), now: Temporal.Instant.from("2026-12-05T01:00:00Z") });

    expect(record.situation).toEqual({ kind: "no-opening" });
    expect(record.todayOpenings).toBeNull();
    expect(record.nextOpening).toMatchObject({
      openedAt: Temporal.Instant.from("2026-12-07T00:00:00Z"), day: "2026-12-07", today: false, auctionCount: 1,
      representative: { auctionAttemptId: 8123n },
    });
  });

  test("오늘 내 개찰은 KST 자정으로 자르고 결과 나옴·명단 대기·개찰 전을 나눠 사업장마다 센다", async () => {
    const record = await homeOf();
    const today = record.todayOpenings;
    if (today === null) throw new Error("오늘 개찰이 있어야 한다");

    // 오늘: 8111(00:00), 8112(09:30, 명단 대기), 8110(10:00, 결과 나옴), 8120 둘·8121(14:00, 개찰 전). 12-02 23:59 KST에 개찰한 8109는 오늘이 아니다.
    expect(today.rows.map((row) => row.auctionAttemptId)).toEqual([8111n, 8112n, 8110n, 8120n, 8120n, 8121n]);
    expect(today).toMatchObject({ total: 6, resulted: 2, rosterPending: 1, beforeOpening: 3 });
    expect(today.businesses).toEqual([{ registeredBusinessId: 3n, total: 2 }, { registeredBusinessId: 5n, total: 4 }]);
    const opened = today.rows[2]!.state;
    expect(opened.kind === "opened" && opened.rank).toEqual({ rank: 3, of: 9 });
  });

  test("다음 개찰은 지금 뒤 가장 이른 시각이고 같은 시각 공고 수를 공고 단위로 센다", async () => {
    // 14:00 KST 줄은 셋(8120 사업장 3·5, 8121)이지만 공고는 둘이다.
    const record = await homeOf();

    expect(record.nextOpening).toMatchObject({
      openedAt: Temporal.Instant.from("2026-12-03T05:00:00Z"), day: "2026-12-03", today: true, auctionCount: 2,
      representative: { auctionAttemptId: 8120n },
    });
  });

  test("이번 달 내 개찰은 지난 줄과 달 끝까지 개찰할 줄을 늦은 순으로 싣고 날마다 센다", async () => {
    const record = await homeOf();
    const month = record.thisMonth;
    if (month === null) throw new Error("이번 달 줄이 있어야 한다");

    expect(month.rows.map((row) => row.auctionAttemptId)).toEqual([8123n, 8122n, 8121n, 8120n, 8120n, 8110n, 8112n, 8111n, 8109n, 8106n]);
    expect(month.days.map((entry) => ({ day: entry.day as string, count: entry.count }))).toEqual([
      { day: "2026-12-01", count: 1 }, { day: "2026-12-02", count: 1 }, { day: "2026-12-03", count: 6 }, { day: "2026-12-04", count: 1 },
      { day: "2026-12-07", count: 1 },
    ]);
  });

  test("마감 임박은 넣을 공고와 같은 대상 질의로 7일 안 공고만 값 없이 읽는다", async () => {
    const { home, queries, areas } = harness();
    const result = await run(home.execute({ workspaceId: WORKSPACE, principalId: PRINCIPAL, businessIds: null }));
    if (result._tag !== "Right") throw new Error("성공해야 한다");

    // 넣을 공고(사업장 지역 기준, 마감 칩 7d, 쪽 나눔)가 보내는 질의와 같다.
    const scope = resolveBidBoardScope(areas, NO_BID_BOARD_CONDITIONS);
    const expected = boardQuery(NOW, dueClosesBefore(NOW, "7d"), scope.codeValueIds, { itemAtoms: null, includeUnknownItem: false, due: "7d" });
    expect(queries).toEqual([{ ...expected, cursor: null, limit: 100 }]);
    const closing = result.right.closingSoon;
    if (closing.kind !== "rows") throw new Error("마감 임박 공고가 있어야 한다");
    expect(closing.rows.map((row) => [row.auction.auctionAttemptId, row.daysLeft, row.businessIds])).toEqual([
      [9001n, 0, [3n]], [9002n, 2, [3n, 5n]], [9003n, 6, [5n]],
    ]);
    expect(result.right.eligibilityAreaIds).toEqual([901n, 902n]);
    const response = myHomeV1ResponseSchema.parse(toMyHomeResponse(result.right));
    expect(JSON.stringify(response.closingSoon)).not.toContain("amount");
  });

  test("한 칸의 원천이 비면 그 칸만 빈 상태이고 나머지 칸은 그대로다", async () => {
    const noRounds = myHomeV1ResponseSchema.parse(toMyHomeResponse(await homeOf({ roundBuild: null })));
    expect(noRounds.evidence).toEqual({ kind: "no-rounds" });
    expect(noRounds.monthly).toEqual({ kind: "no-rounds" });
    expect(noRounds.thisMonth).toEqual({ kind: "empty", month: "2026-12" });
    expect(noRounds.closingSoon.kind).toBe("rows");

    const noAreas = myHomeV1ResponseSchema.parse(toMyHomeResponse(await homeOf({ areas: [] })));
    expect(noAreas.closingSoon).toEqual({ kind: "no-areas" });
    expect(noAreas.eligibilityAreaIds).toEqual([]);
    expect(noAreas.evidence.kind).toBe("counted");

    const noReplay = myHomeV1ResponseSchema.parse(toMyHomeResponse(await homeOf({
      replay: { read: async () => ({ build: null, byParty: new Map() }) },
    })));
    expect(noReplay.replayWins).toEqual({ kind: "no-replay", fromMonth: "2026-08", throughMonth: "2026-11" });
    expect(noReplay.evidence.kind === "counted" && noReplay.evidence.figures.replay).toEqual({ kind: "none" });
  });

  test("업체 10곳 계정은 사업장마다 머리 숫자를 내고 고른 사업장으로 좁힌다", async () => {
    const ten = [business(3n, 7701n), business(5n, 7702n), ...Array.from({ length: 8 }, (_, index) => business(BigInt(10 + index), BigInt(7710 + index)))];
    const all = await homeOf({ businesses: ten });
    expect(all.businesses).toHaveLength(10);
    expect(all.evidence?.businesses).toHaveLength(10);
    expect(all.todayOpenings?.businesses.filter((row) => row.total > 0).map((row) => row.registeredBusinessId)).toEqual([3n, 5n]);

    const picked = await homeOf({ businesses: ten }, [5n]);
    expect(picked.businesses.map((row) => row.registeredBusinessId)).toEqual([5n]);
    expect(picked.evidence?.figures).toMatchObject({ entered: 1, aboveFloor: 1, replay: { kind: "none" } });
    expect(picked.thisMonth?.rows.every((row) => row.registeredBusinessId === 5n)).toBe(true);
    expect(picked.eligibilityAreaIds).toEqual([902n]);
  });

  test("사업장을 골라도 상황과 새 결과는 계정 사업장 전부로 센다", async () => {
    // 사업장 5만 골랐다. 새 결과 8110은 사업장 3의 결과다 — 고른 사업장만 세면 화면이 그 발행 시각까지 커서를 옮겨 8110이 보이지 않은 채 확인된다.
    const record = await homeOf({ cursor: Temporal.Instant.from("2026-12-03T01:00:00Z") }, [5n]);

    expect(record.situation.kind === "new-results" && record.situation.rows.map((row) => [row.auctionAttemptId, row.registeredBusinessId])).toEqual([[8110n, 3n]]);
    expect(record.todayOpenings?.rows.every((row) => row.registeredBusinessId === 5n)).toBe(true);
    expect(record.thisMonth?.rows.some((row) => row.auctionAttemptId === 8110n)).toBe(false);
  });

  test("이용권 없는 계정도 지난 결과와 다시 계산한 값의 증거를 싣는다", async () => {
    const record = await homeOf();

    expect(record.evidence?.figures.replay).toEqual({ kind: "counted", compared: 3, won: 3, inSample: 0 });
    const past = record.thisMonth?.rows.find((row) => row.auctionAttemptId === 8110n);
    expect(past?.state.kind === "opened" && past.state.replay.state).toBe("none");
  });

  test("숫자와 줄이 서로 다른 회차 요약 build를 보면 한 번 더 읽어 같은 build로 낸다", async () => {
    // 첫 읽기는 숫자 601·줄 602로 어긋나고, 다시 읽으면 둘 다 602다.
    const { home, buildCalls } = harness({ roundBuilds: [601n, 602n, 602n, 602n] });
    const result = await run(home.execute({ workspaceId: WORKSPACE, principalId: PRINCIPAL, businessIds: null }));
    if (result._tag !== "Right") throw new Error("성공해야 한다");

    expect(buildCalls).toEqual([601n, 602n, 602n, 602n]);
    expect(result.right.roundSummaryBuildId).toBe(602n);
  });

  test("남의 사업장을 고르면 읽기 전에 403이다", async () => {
    const { home, queries } = harness();
    const result = await run(home.execute({ workspaceId: WORKSPACE, principalId: PRINCIPAL, businessIds: [99n] }));

    expect(result._tag === "Left" && result.left).toBeInstanceOf(RegisteredBusinessForbidden);
    expect(queries).toEqual([]);
  });
});
