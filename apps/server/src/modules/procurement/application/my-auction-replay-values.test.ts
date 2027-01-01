import { describe, expect, test } from "bun:test";
import { baseRelativeBidRate, bidRate, canonicalDecimal, fixedClock, krw, observedBidRate, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import { createUnitOfWork } from "../../../platform/database/unit-of-work";
import { RegisteredBusinessForbidden, type RegisteredBusinessRecord } from "../../account/application/account-repository";
import type { RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import { kstMonth } from "../domain/kst-month";
import type { SelectableValueModel } from "../domain/value-model-selection";
import type { AuctionLedgerFactRecord, AuctionLedgerReader } from "./auction-ledger-reader";
import type { FirmReplayRecord, ReplayRoundRecord, ReplayValueReader } from "./auction-ledger-replay";
import { ProcurementDependencyUnavailable } from "./failures";
import { GetAuctionLedger } from "./get-auction-ledger";
import type { LearnedPickReader } from "./learned-pick-reader";
import { GetMyAuctionReplayValues, type ReplayAuctionFactRecord, type ReplayAuctionFactReader } from "./my-auction-replay-values";
import { AccountReplayValues } from "../shared/value-split/application/account-replay-values";

const WORKSPACE = 4n;
const NOW = Temporal.Instant.from("2026-12-08T03:00:00Z");
const BUILD = { buildId: 5441n, computedAt: Temporal.Instant.from("2026-12-08T02:55:00Z") };

const linked = (registeredBusinessId: bigint, supplierPartyId: bigint): RegisteredBusinessRecord => ({
  registeredBusinessId,
  businessNumber: "9000000016",
  registeredAt: Temporal.Instant.from("2026-10-10T02:25:00Z"),
  supplier: { kind: "linked", supplierPartyId },
  location: null,
});

const fact = (auctionAttemptId: bigint, overrides: Partial<ReplayAuctionFactRecord> = {}): ReplayAuctionFactRecord => ({
  auctionAttemptId,
  openedAt: Temporal.Instant.from("2026-11-05T05:00:00Z"),
  floorRate: bidRate(canonicalDecimal("90.000", 3)),
  baseAmount: krw(canonicalDecimal("10000000.00", 2)),
  ...overrides,
});

const round = (modelId: SelectableValueModel, multiple: number, won = false): ReplayRoundRecord => ({
  modelId,
  multipleTenThousandths: multiple,
  won,
  inSample: false,
});

/**
 * 업체 7701의 재생 재료다. 5~10월 성적은 V6가 달마다 5건으로 1등이라 11월 선정은 V6다. 공고 1은 V6 줄이 있고, 공고 2는 V6 줄이 없어 B0로
 * 내려간다. 공고 3(88%)과 공고 4(개찰 전)에는 줄이 없다.
 */
const firm: FirmReplayRecord = {
  months: ["2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10"].flatMap((month) =>
    (["k2", "v6", "b0"] as const).map((modelId) => ({ month, modelId, replayWins: modelId === "v6" ? 5 : 0, auctionCount: 30 }))),
  rounds: new Map([
    [1n, new Map([["k2", round("k2", 9913)], ["v6", round("v6", 9925, true)], ["b0", round("b0", 9940)]])],
    [2n, new Map([["k2", round("k2", 9913)], ["b0", round("b0", 9940)]])],
  ]),
};

const facts = [
  fact(1n),
  fact(2n),
  fact(3n, { floorRate: bidRate(canonicalDecimal("88.000", 3)) }),
  fact(4n, { openedAt: null }),
];

function harness(options: {
  readonly businesses?: readonly RegisteredBusinessRecord[];
  readonly rounds?: readonly ReplayAuctionFactRecord[];
  readonly replay?: ReplayValueReader;
} = {}) {
  const calls = { facts: [] as (readonly bigint[])[], replay: [] as { supplierPartyIds: readonly bigint[]; auctionAttemptIds: readonly bigint[] }[] };
  const businesses: RegisteredBusinessReader = {
    find: async () => ({ kind: "found", business: linked(3n, 7701n) }),
    list: async () => options.businesses ?? [linked(3n, 7701n), linked(5n, 7702n)],
  };
  const reader: ReplayAuctionFactReader = {
    find: async (_snapshot, ids) => {
      calls.facts.push(ids);
      return { roundSummaryBuildId: 601n, rounds: (options.rounds ?? facts).filter((row) => ids.includes(row.auctionAttemptId)) };
    },
  };
  const replay: ReplayValueReader = options.replay ?? {
    read: async (input) => {
      calls.replay.push(input);
      return { build: BUILD, byParty: new Map(input.supplierPartyIds.includes(7701n) ? [[7701n, firm]] : []) };
    },
  };
  const snapshot = createUnitOfWork({ transaction: (work) => work({} as never) });
  const useCase = new GetMyAuctionReplayValues(snapshot, businesses, reader, new AccountReplayValues(replay), fixedClock(NOW));
  const run = (registeredBusinessId: bigint, auctionAttemptIds: readonly bigint[]) =>
    Effect.runPromise(Effect.match(useCase.execute({ workspaceId: WORKSPACE, query: { registeredBusinessId, auctionAttemptIds } }), {
      onFailure: (left) => ({ _tag: "Left" as const, left }),
      onSuccess: (right) => ({ _tag: "Right" as const, right }),
    }));
  return { calls, run };
}

describe("기준 사업장의 공고별 다시 계산한 값", () => {
  test("물은 순서대로 공고마다 선정 모델 값, 없으면 B0 값을 내고 88% 공고는 드리지 않는 값, 줄 없는 공고는 계산 전이다", async () => {
    const { run } = harness();

    const result = await run(3n, [2n, 1n, 3n, 4n, 99n]);

    if (result._tag !== "Right") throw new Error("성공해야 한다");
    expect(result.right.values.map((value) => value.auctionAttemptId)).toEqual([2n, 1n, 3n, 4n, 99n]);
    // 공고 1: 90.000 × 0.9925 = 89.3250%, 올림(10,000,000 × 89.3250 / 100) = 8,932,500원. 공고 2: 선정 V6 줄이 없어 B0 0.9940 → 89.4600%.
    expect(result.right.values.map((value) => value.replay)).toEqual([
      { state: "value", value: { rate: baseRelativeBidRate(canonicalDecimal("89.4600", 4)), amount: krw(canonicalDecimal("8946000.00", 2)) }, modelId: "b0", won: false, inSample: false },
      { state: "value", value: { rate: baseRelativeBidRate(canonicalDecimal("89.3250", 4)), amount: krw(canonicalDecimal("8932500.00", 2)) }, modelId: "v6", won: true, inSample: false },
      { state: "none", reason: "not-offered" },
      { state: "none", reason: "not-computed" },
      { state: "none", reason: "not-computed" },
    ]);
    expect(result.right.replayBuild).toEqual(BUILD);
    expect(result.right.roundSummaryBuildId).toBe(601n);
    expect(result.right.registeredBusinessId).toBe(3n);
    expect(result.right.asOf).toEqual(NOW);
  });

  test("재생 성적에는 기준 사업장의 업체 하나와 그 업체가 값을 받을 수 있는 개찰 회차만 묻는다", async () => {
    const { calls, run } = harness();

    await run(3n, [1n, 2n, 3n, 4n]);

    expect(calls.replay).toEqual([{ supplierPartyIds: [7701n], auctionAttemptIds: [1n, 2n] }]);
  });

  test("기준 사업장이 계정의 등록 사업장이 아니면 회차도 재생 성적도 읽기 전에 거절한다", async () => {
    const { calls, run } = harness();

    const result = await run(77n, [1n]);

    expect(result._tag === "Left" && result.left).toBeInstanceOf(RegisteredBusinessForbidden);
    expect(calls.facts).toEqual([]);
    expect(calls.replay).toEqual([]);
  });

  test("원본 업체로 이어지지 않은 사업장은 재생 성적을 읽지 않고, 88% 공고만 드리지 않는 값이며 나머지는 계산 전이다", async () => {
    const unobserved: RegisteredBusinessRecord = { ...linked(3n, 7701n), supplier: { kind: "unobserved" } };
    const { calls, run } = harness({ businesses: [unobserved] });

    const result = await run(3n, [1n, 3n]);

    if (result._tag !== "Right") throw new Error("성공해야 한다");
    expect(result.right.values.map((value) => value.replay)).toEqual([
      { state: "none", reason: "not-computed" },
      { state: "none", reason: "not-offered" },
    ]);
    expect(result.right.replayBuild).toBeNull();
    expect(calls.replay).toEqual([]);
  });

  test("재생 성적 build가 아직 없으면 근거 build는 null이고 값은 계산 전이다", async () => {
    const { run } = harness({ replay: { read: async () => ({ build: null, byParty: new Map() }) } });

    const result = await run(3n, [1n]);

    if (result._tag !== "Right") throw new Error("성공해야 한다");
    expect(result.right.replayBuild).toBeNull();
    expect(result.right.values[0]?.replay).toEqual({ state: "none", reason: "not-computed" });
  });

  test("재생 성적 읽기가 실패하면 계산 전으로 삼키지 않고 의존성 장애다", async () => {
    const { run } = harness({ replay: { read: async () => { throw new Error("mart down"); } } });

    const result = await run(3n, [1n]);

    expect(result._tag === "Left" && result.left).toBeInstanceOf(ProcurementDependencyUnavailable);
  });
});

describe("장부 include=replay와 같은 값", () => {
  test("같은 공고·같은 사업장이면 사업장별 장부 줄의 replay와 같은 값을 낸다", async () => {
    // 장부 사실은 같은 하한율·기초금액·개찰 시각이다. 두 use case가 같은 재생 reader를 읽는다.
    const ledgerFact = (row: ReplayAuctionFactRecord): AuctionLedgerFactRecord => ({
      auctionAttemptId: row.auctionAttemptId,
      supplierPartyId: 7701n,
      openedAt: row.openedAt ?? NOW,
      organizationId: 41n,
      organizationLabel: "남산초",
      displayBidNo: null,
      title: null,
      baseAmount: row.baseAmount,
      plannedAmount: krw(canonicalDecimal("9900000.00", 2)),
      floorRate: row.floorRate,
      rosterObserved: true,
      bidderCount: 3,
      lowestValidRate: observedBidRate("90.002"),
      lowestValidAmount: null,
      ownBidCount: 1,
      ownLowestRate: observedBidRate("90.002"),
      ownLowestAmount: null,
      ownLowestValidRate: observedBidRate("90.002"),
      validSupplierCount: 2,
      soloBid: "allowed",
      awardDecision: null,
    });
    const opened = facts.filter((row) => row.openedAt !== null);
    const { run } = harness();
    const replay: ReplayValueReader = { read: async () => ({ build: BUILD, byParty: new Map([[7701n, firm]]) }) };
    const ledgerReader: AuctionLedgerReader = {
      roundSummaryBasis: async () => ({ buildId: 601n, publicationsAfterBuild: 0, resultsThrough: null }),
      findBySupplier: async () => opened.map(ledgerFact),
      findByOrganization: async () => [],
      organizationExists: async () => true,
      findCodeReferences: async () => new Map(),
      listPassPeriods: async () => [],
    };
    const learned: LearnedPickReader = { read: async () => ({ valueBuild: null, byAuction: new Map() }) };
    const businesses: RegisteredBusinessReader = {
      find: async () => ({ kind: "found", business: linked(3n, 7701n) }),
      list: async () => [linked(3n, 7701n)],
    };
    const ledger = await Effect.runPromise(new GetAuctionLedger(
      createUnitOfWork({ transaction: (work) => work({} as never) }), businesses, ledgerReader, learned, fixedClock(NOW), new AccountReplayValues(replay),
    ).execute({
      workspaceId: WORKSPACE,
      scope: { kind: "business", registeredBusinessId: 3n, fromMonth: kstMonth("2026-11"), throughMonth: kstMonth("2026-11"), withBeforePass: false, withReplay: true },
    }));

    const mine = await run(3n, opened.map((row) => row.auctionAttemptId));

    if (mine._tag !== "Right") throw new Error("성공해야 한다");
    expect(mine.right.values.map((value) => value.replay)).toEqual(ledger.rows.map((row) => row.replay!));
    expect(ledger.rows.map((row) => row.replay?.state)).toEqual(["value", "value", "none"]);
  });
});
