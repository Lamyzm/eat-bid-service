import { describe, expect, test } from "bun:test";
import { myWinnerRankingV1ResponseSchema } from "@eatbid/contracts";
import { bidRate, canonicalDecimal, fixedClock, krw, observedBidRate, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import { createUnitOfWork } from "../../../platform/database/unit-of-work";
import { RegisteredBusinessForbidden, type RegisteredBusinessRecord } from "../../account/application/account-repository";
import type { RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import { kstMonth } from "../domain/kst-month";
import { toMyWinnerRankingResponse } from "../presentation/http/my-winner-ranking.presenter";
import type { AuctionLedgerFactRecord, AuctionLedgerReader, AuctionLedgerWindow } from "./auction-ledger-reader";
import { GetMyResultPeriods } from "./get-my-result-periods";
import { GetMyWinnerRanking, type GetMyWinnerRankingInput, type MyWinnerRankingRecord } from "./get-my-winner-ranking";
import type { MyAuctionLedgerReader } from "./my-auction-ledger-reader";
import { MyResultTallyReader } from "./my-result-tallies";
import type { ResultPeriodReader } from "./result-period-reader";
import { AccountReplayValues } from "../shared/value-split/application/account-replay-values";

const WORKSPACE = 4n;
/** 2026-12-03(목) 12:00 KST다. 구간을 고르지 않으면 2026-01~2026-12다. */
const NOW = Temporal.Instant.from("2026-12-03T03:00:00Z");

const business = (registeredBusinessId: bigint, supplierPartyId: bigint | null): RegisteredBusinessRecord => ({
  registeredBusinessId,
  businessNumber: "9000000016",
  registeredAt: Temporal.Instant.from("2026-01-10T02:25:00Z"),
  supplier: supplierPartyId === null ? { kind: "unobserved" } : { kind: "linked", supplierPartyId },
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
    ownLowestRate: observedBidRate("90.002"),
    ownLowestAmount: null,
    ownLowestValidRate: observedBidRate("90.002"),
    validSupplierCount: 2,
    soloBid: "not-allowed",
    awardDecision: null,
    winnerParty: null,
    itemLabel: "육류",
    ...overrides,
  };
}

/** eaT 낙찰 결정이 그 업체다. 낙찰 값은 91.200%(기초금액 대비 90.2880%)다. */
const decided = (supplierPartyId: bigint) => ({ awardDecision: { supplierPartyId, awardedRate: observedBidRate("91.200"), awardedAmount: null } });
const below = { ownLowestRate: observedBidRate("89.100"), ownLowestValidRate: null };
const above = { ownLowestRate: observedBidRate("90.500"), ownLowestValidRate: observedBidRate("90.500") };

/**
 * 업체 7701(사업장 3, 가람푸드)·7702(사업장 5, 마루상회)의 넣은 공고다.
 * - 8001(11월): 둘 다 넣고 다른 업체 9001(다온식품)이 낙찰(결정). 사업장 3 하한미달, 사업장 5 하한 위.
 * - 8002(11월): 7701 낙찰(결정). 8008(7월): 둘 다 넣고 7701 낙찰, 7702 하한미달.
 * - 8003(10월): 7702가 하한 위 최저 하나라 낙찰(결정 없음, 장부 `winnerParty` 규칙).
 * - 8004(9월): 유찰이라 낙찰 업체가 없다. 8006(12월): 9002(나래유통) 낙찰. 8007(8월): 9001 낙찰, 7702 하한미달.
 * - 8005(2025-11): 9002 낙찰 — 기본 구간 밖이다.
 */
const ROSTER: AuctionLedgerFactRecord[] = [
  fact(8001n, 7701n, "2026-11-05T05:00:00Z", { ...below, ...decided(9001n) }),
  fact(8001n, 7702n, "2026-11-05T05:00:00Z", { ...above, ...decided(9001n) }),
  fact(8002n, 7701n, "2026-11-10T05:00:00Z", decided(7701n)),
  fact(8003n, 7702n, "2026-10-08T05:00:00Z", { winnerParty: { supplierPartyId: 7702n, label: "마루상회" } }),
  fact(8004n, 7701n, "2026-09-08T05:00:00Z", { lowestValidRate: null, validSupplierCount: 0, ...below }),
  fact(8005n, 7701n, "2025-11-08T05:00:00Z", { ...above, ...decided(9002n) }),
  fact(8006n, 7701n, "2026-12-01T05:00:00Z", { ...above, ...decided(9002n) }),
  fact(8007n, 7702n, "2026-08-08T05:00:00Z", { ...below, ...decided(9001n) }),
  fact(8008n, 7701n, "2026-07-08T05:00:00Z", decided(7701n)),
  fact(8008n, 7702n, "2026-07-08T05:00:00Z", { ...below, ...decided(7701n) }),
];

const LABELS = new Map<bigint, string | null>([[9001n, "다온식품"], [9002n, "나래유통"], [7701n, "가람푸드"], [7702n, "마루상회"]]);

const inWindow = (openedAt: Temporal.Instant, window: AuctionLedgerWindow) =>
  Temporal.Instant.compare(openedAt, window.openedFrom) >= 0 && Temporal.Instant.compare(openedAt, window.openedBefore) < 0;

function harness(options: { readonly businesses?: readonly RegisteredBusinessRecord[] } = {}) {
  const businesses = options.businesses ?? [business(3n, 7701n), business(5n, 7702n)];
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
  // 실제 SQL처럼 낙찰 업체 후보는 결정 업체가 먼저이고, 없으면 하한 위 최저 업체다.
  const candidateOf = (row: AuctionLedgerFactRecord) => row.awardDecision?.supplierPartyId ?? row.winnerParty?.supplierPartyId ?? null;
  const results: ResultPeriodReader = {
    findRosterResultFacts: async (_snapshot, input) => ROSTER
      .filter((row) => input.supplierPartyIds.includes(row.supplierPartyId) && inWindow(row.openedAt, input))
      .map((row) => (input.withWinner === true ? { ...row, winnerPartyId: candidateOf(row) } : row)),
  };
  const ledgerRows: MyAuctionLedgerReader = {
    findRosterFacts: async (_snapshot, input) => {
      reads.push(`roster:${input.auctionAttemptIds?.join(",") ?? "all"}`);
      return ROSTER
        .filter((row) => input.supplierPartyIds.includes(row.supplierPartyId) && inWindow(row.openedAt, input))
        .filter((row) => input.auctionAttemptIds === undefined || input.auctionAttemptIds.includes(row.auctionAttemptId))
        .map((row) => ({ ...row, winnerParty: candidateOf(row) === null ? null : { supplierPartyId: candidateOf(row)!, label: null } }));
    },
    findObservedRounds: async () => [],
    listMonthKeys: async () => [],
  };
  const snapshot = createUnitOfWork({ transaction: (work) => work({} as never) });
  const tallies = new MyResultTallyReader(registered, ledger, ledgerRows, results, new AccountReplayValues({ read: async () => ({ build: null, byParty: new Map() }) }));
  const ranking = new GetMyWinnerRanking(snapshot, tallies, registered, ledgerRows, { findLabels: async (_snapshot, ids) => new Map(ids.map((id) => [id, LABELS.get(id) ?? null])) }, fixedClock(NOW));
  return { ranking, reads, periods: new GetMyResultPeriods(snapshot, tallies, ledgerRows, fixedClock(NOW)) };
}

const input = (overrides: Partial<GetMyWinnerRankingInput> = {}): GetMyWinnerRankingInput => ({
  workspaceId: WORKSPACE,
  businessIds: null,
  range: { fromMonth: null, throughMonth: null },
  includeCumulative: false,
  winnerId: null,
  ...overrides,
});

async function rankingOf(overrides: Partial<GetMyWinnerRankingInput> = {}): Promise<MyWinnerRankingRecord> {
  return await Effect.runPromise(harness().ranking.execute(input(overrides)));
}

const line = (rank: { rank: number; supplierPartyId: bigint; auctionCount: number; registeredBusinessId: bigint | null }) =>
  `${rank.rank}:${rank.supplierPartyId}:${rank.auctionCount}:${rank.registeredBusinessId ?? "-"}`;

describe("낙찰 업체 순위 getMyWinnerRanking", () => {
  test("기본은 이번 달까지 12달이고 공고 하나를 한 번만 세어 같은 수면 같은 순위로 낸다", async () => {
    const record = await rankingOf();

    expect(record.span).toEqual({ fromMonth: kstMonth("2026-01"), throughMonth: kstMonth("2026-12") });
    // 넣은 공고 7건(2025-11의 8005는 밖), 낙찰 업체를 아는 공고 6건(8004 유찰 제외), 낙찰한 업체 4곳.
    expect([record.entered, record.awarded, record.winnerCount]).toEqual([7, 6, 4]);
    // 8001은 두 사업장이 넣었지만 9001의 낙찰 1건이다. 같은 수 안에서는 이름순(가람푸드 < 다온식품, 나래유통 < 마루상회)이다.
    expect(record.top.map(line)).toEqual(["1:7701:2:3", "1:9001:2:-", "3:9002:1:-", "3:7702:1:5"]);
    expect(record.top.map((rank) => rank.label)).toEqual(["가람푸드", "다온식품", "나래유통", "마루상회"]);
    expect(record.businesses).toEqual([
      { registeredBusinessId: 3n, linked: true, rank: 1, auctionCount: 2 },
      { registeredBusinessId: 5n, linked: true, rank: 3, auctionCount: 1 },
    ]);
    expect(record.cumulative).toBeNull();
    expect(record.winner).toBeNull();
  });

  test("사업장을 고르면 그 사업장이 넣은 공고로 세고 고르지 않은 내 사업장도 내 사업장으로 표시한다", async () => {
    // 사업장 5만 골랐다. 8008은 사업장 3(7701)이 낙찰했고 사업장 5는 하한미달이었다.
    const record = await rankingOf({ businessIds: [5n] });

    expect(record.entered).toBe(4);
    expect(record.top.map(line)).toEqual(["1:9001:2:-", "2:7701:1:3", "2:7702:1:5"]);
    expect(record.businesses).toEqual([{ registeredBusinessId: 5n, linked: true, rank: 2, auctionCount: 1 }]);
  });

  test("고른 구간으로 세고 첫 달을 고르지 않으면 끝 달까지 12달이다", async () => {
    const november = await rankingOf({ range: { fromMonth: null, throughMonth: kstMonth("2026-11") } });
    expect(november.span).toEqual({ fromMonth: kstMonth("2025-12"), throughMonth: kstMonth("2026-11") });
    expect(november.top.find((rank) => rank.supplierPartyId === 9002n)).toBeUndefined();

    const longer = await rankingOf({ range: { fromMonth: kstMonth("2025-01"), throughMonth: null } });
    expect(longer.top.find((rank) => rank.supplierPartyId === 9002n)?.auctionCount).toBe(2);
  });

  test("누적을 물으면 달마다 그 달까지의 순위와 선 그림 수를 싣는다", async () => {
    const record = await rankingOf({ includeCumulative: true });
    if (record.cumulative === null) throw new Error("누적이 있어야 한다");

    expect(record.cumulative.months).toHaveLength(12);
    expect(record.cumulative.months.find((month) => month.month === "2026-06")?.top).toEqual([]);
    expect(record.cumulative.months.find((month) => month.month === "2026-08")?.top.map(line)).toEqual(["1:7701:1:3", "1:9001:1:-"]);
    expect(record.cumulative.months.at(-1)?.top.map(line)).toEqual(record.top.map(line));
    expect(record.cumulative.series.find((series) => series.supplierPartyId === 7701n)).toEqual({
      supplierPartyId: 7701n,
      label: "가람푸드",
      counts: [0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2],
      ranks: [null, null, null, null, null, null, 1, 1, 1, 1, 1, 1],
    });
    // 7702는 10월에 셋이 1건씩이라 1위, 11월에 7701·9001이 2건이 되어 3위다. 첫 낙찰 전 달은 순위가 없다.
    expect(record.cumulative.series.find((series) => series.supplierPartyId === 7702n)?.ranks)
      .toEqual([null, null, null, null, null, null, null, null, null, 1, 3, 3]);
  });

  test("업체를 고르면 그 업체가 낙찰한 내 공고만 장부와 같은 값으로 사업장마다 싣는다", async () => {
    const { ranking, reads } = harness();
    const record = await Effect.runPromise(ranking.execute(input({ winnerId: 9001n })));
    if (record.winner === null) throw new Error("고른 업체가 있어야 한다");

    // 9001이 딴 공고만 장부 사실로 읽는다 — 구간 전체를 읽지 않는다.
    expect(reads).toEqual(["roster:8007,8001"]);
    // 두 공고 모두 낙찰 90.2880% − 하한 89.1000% = 1.1880%p다.
    expect(record.winner).toMatchObject({ supplierPartyId: 9001n, label: "다온식품", rank: 1, auctionCount: 2, total: 2, medianAboveFloor: "1.1880", medianCount: 2 });
    expect(record.winner.auctions.map((auction) => auction.auctionAttemptId)).toEqual([8001n, 8007n]);
    const november = myWinnerRankingV1ResponseSchema.parse(toMyWinnerRankingResponse(record, { withTitle: false })).winner?.auctions[0];
    expect(november).toMatchObject({
      auctionId: "8001",
      organization: { organizationId: "41", label: "학교-8001" },
      itemLabel: "육류",
      bidderCount: 9,
      floor: { rate: { value: "89.1000", unit: "percentage-points" }, amount: { amount: "891000.00", currency: "KRW" } },
      winning: { rate: { value: "90.2880", unit: "percentage-points" } },
    });
    // 제목은 물은 응답에만 key가 있다.
    expect(Object.keys(november ?? {})).not.toContain("title");
    const titled = myWinnerRankingV1ResponseSchema.parse(toMyWinnerRankingResponse(record, { withTitle: true })).winner?.auctions[0];
    expect(titled).toEqual({ ...november!, title: record.winner.auctions[0]!.title });
    expect(titled?.title).toBeTruthy();
    expect(november?.mine.map((row) => [row.businessId, row.result, row.value?.rate.value ?? null])).toEqual([
      ["3", "below-floor", "88.2090"],
      ["5", "above-floor", "89.5950"],
    ]);
  });

  test("순위에 없는 업체를 고르면 순위가 없고 공고도 없다", async () => {
    const record = await rankingOf({ winnerId: 9999n });

    expect(record.winner).toEqual({
      supplierPartyId: 9999n, label: null, rank: null, auctionCount: 0, total: 0, medianAboveFloor: null, medianCount: 0, auctions: [],
    });
  });

  test("응답은 계약대로이고 묻지 않은 칸은 key가 없다", async () => {
    const response = myWinnerRankingV1ResponseSchema.parse(toMyWinnerRankingResponse(await rankingOf(), { withTitle: false }));

    expect("cumulative" in response).toBe(false);
    expect("winner" in response).toBe(false);
    expect(response.top[0]).toEqual({ rank: 1, supplierPartyId: "7701", name: "가람푸드", auctionCount: 2, businessId: "3" });
    expect(response.basis.roundSummaryBuildId).toBe("601");
    expect(response.basis).not.toHaveProperty("collected");
    expect(toMyWinnerRankingResponse(await rankingOf(), { collected: true }).basis.collected).toEqual({ resultsThrough: null, publicationsAfterBuild: 0 });
  });

  test("같은 구간·사업장이면 넣은 공고는 결과 기간 집계와 같고 내 사업장 낙찰 수의 합은 결과의 낙찰과 같다", async () => {
    const record = await rankingOf();
    const periods = await Effect.runPromise(harness().periods.execute({
      workspaceId: WORKSPACE, businessIds: null, range: { fromMonth: kstMonth("2026-01"), throughMonth: kstMonth("2026-12") },
    }));

    expect(record.entered).toBe(periods.total.figures.entered);
    // 8003은 eaT 결정 없이 하한 위 최저가 7702 하나라 낙찰 업체로 정한 공고다. 결과 화면도 같은 판정으로 사업장 5의 낙찰로 센다.
    expect(record.businesses.reduce((sum, business) => sum + business.auctionCount, 0)).toBe(periods.total.figures.won);
  });

  test("내가 넣지 않은 공고는 순위와 고른 업체의 공고에 들지 않는다", async () => {
    // 사업장 3만 골랐다. 8007은 사업장 5만 넣은 9001의 낙찰이라 9001의 공고는 8001 하나다.
    const record = await rankingOf({ businessIds: [3n], winnerId: 9001n });

    expect(record.winner?.auctions.map((auction) => auction.auctionAttemptId)).toEqual([8001n]);
    expect(record.winner?.auctions.every((auction) => auction.mine.every((row) => row.registeredBusinessId === 3n))).toBe(true);
    expect(record.top.find((rank) => rank.supplierPartyId === 9001n)?.auctionCount).toBe(1);
  });

  test("남의 사업장을 고르면 읽기 전에 403이다", async () => {
    const result = await Effect.runPromise(Effect.match(harness().ranking.execute(input({ businessIds: [99n] })), {
      onFailure: (left) => ({ _tag: "Left" as const, left }),
      onSuccess: (right) => ({ _tag: "Right" as const, right }),
    }));

    expect(result._tag === "Left" && result.left).toBeInstanceOf(RegisteredBusinessForbidden);
  });
});
