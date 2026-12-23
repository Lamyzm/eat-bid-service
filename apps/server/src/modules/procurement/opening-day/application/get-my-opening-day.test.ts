import { describe, expect, test } from "bun:test";
import { baseRelativeBidRate, bidRate, canonicalDecimal, fixedClock, krw, observedBidRate, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import { createUnitOfWork } from "../../../../platform/database/unit-of-work";
import type { RegisteredBusinessRecord } from "../../../account/application/account-repository";
import type { RegisteredBusinessReader } from "../../../account/application/registered-business-reader";
import type { AuctionLedgerFactRecord } from "../../application/auction-ledger-reader";
import type { ReplayValueReader } from "../../application/auction-ledger-replay";
import type { MyAuctionLedgerReader } from "../../application/my-auction-ledger-reader";
import { GetMyOpeningDay } from "./get-my-opening-day";
import type { OwnSubmissionReader } from "./own-submission-reader";

const won = (amount: string) => krw(canonicalDecimal(amount, 2));
const OPENING = Temporal.Instant.from("2026-02-24T02:00:00Z");
const BUILD = { buildId: 5441n, computedAt: Temporal.Instant.from("2026-02-28T02:55:00Z") };

const business = (registeredBusinessId: bigint, supplierPartyId: bigint | null): RegisteredBusinessRecord => ({
  registeredBusinessId,
  businessNumber: "9000000016",
  registeredAt: Temporal.Instant.from("2026-01-10T02:25:00Z"),
  supplier: supplierPartyId === null ? { kind: "unobserved" } : { kind: "linked", supplierPartyId },
  location: null,
});

/** 기초금액 1,000만 원, 하한 90%, 내 업체(7701)가 하한 위로 넣고 다른 업체(7702)가 낙찰된 공고다. */
const fact = (overrides: Partial<AuctionLedgerFactRecord> = {}): AuctionLedgerFactRecord => ({
  auctionAttemptId: 81n,
  supplierPartyId: 7701n,
  openedAt: OPENING,
  organizationId: 71n,
  organizationLabel: "가온중학교",
  displayBidNo: "20260224001-00",
  title: "3월 식재료 구매",
  baseAmount: won("10000000.00"),
  plannedAmount: won("10000000.00"),
  floorRate: bidRate(canonicalDecimal("90.000", 3)),
  rosterObserved: true,
  bidderCount: 3,
  lowestValidRate: observedBidRate("90.080"),
  ownBidCount: 1,
  ownLowestRate: observedBidRate("90.500"),
  ownLowestValidRate: observedBidRate("90.500"),
  validSupplierCount: 2,
  soloBid: "not-allowed",
  awardDecision: { supplierPartyId: 7702n, awardedRate: observedBidRate("90.080") },
  ...overrides,
});

function harness(options: {
  readonly now?: Temporal.Instant;
  readonly businesses?: readonly RegisteredBusinessRecord[];
  readonly facts?: readonly AuctionLedgerFactRecord[];
  readonly buildId?: bigint | null;
} = {}) {
  const calls = { facts: [] as (readonly bigint[])[], replay: [] as (readonly bigint[])[] };
  const businesses: RegisteredBusinessReader = {
    find: async () => ({ kind: "not-found" }),
    list: async () => options.businesses ?? [business(3n, 7701n)],
  };
  const ledger: Pick<MyAuctionLedgerReader, "findRosterFacts"> = {
    findRosterFacts: async (_snapshot, input) => {
      calls.facts.push(input.supplierPartyIds);
      return options.facts ?? [fact()];
    },
  };
  const submissions: OwnSubmissionReader = {
    find: async () => (options.facts ?? [fact()]).map((row) => ({
      auctionAttemptId: row.auctionAttemptId, supplierPartyId: row.supplierPartyId, amount: won("9049990.00"), rank: 2, awardedAmount: won("9008000.00"),
    })),
  };
  const replay: ReplayValueReader = {
    read: async (input) => {
      calls.replay.push(input.auctionAttemptIds);
      return {
        build: BUILD,
        byParty: new Map([[7701n, {
          months: [],
          rounds: new Map([[81n, new Map([["b0" as const, { modelId: "b0" as const, multipleTenThousandths: 9940, won: true, inSample: false }]])]]),
        }]]),
      };
    },
  };
  const useCase = new GetMyOpeningDay(
    createUnitOfWork({ transaction: (work) => work({} as never) }),
    businesses,
    { activeRoundSummaryBuildId: async () => options.buildId === undefined ? 601n : options.buildId },
    ledger,
    submissions,
    replay,
    fixedClock(options.now ?? OPENING.add({ minutes: 60 })),
  );
  return { calls, run: () => Effect.runPromise(useCase.execute({ workspaceId: 4n, day: "2026-02-24" })) };
}

describe("내 사업장의 개찰 하루", () => {
  test("명단 공개 전 공고는 자료에 내 줄이 있어도 싣지 않고 eatbid 값도 묻지 않는다", async () => {
    for (const minutes of [-1, 0, 19]) {
      const { calls, run } = harness({ now: OPENING.add({ minutes }) });
      const record = await run();
      expect(record.rows).toEqual([]);
      expect(record.replayBuild).toBeNull();
      expect(calls.replay).toEqual([]);
    }
  });

  test("넣은 금액·낙찰 금액·순위는 명단에 적힌 그대로, 넣은 값·결과·eatbid 값은 장부와 같은 셈으로 낸다", async () => {
    const record = await harness().run();
    expect(record.rows).toEqual([{
      auctionAttemptId: 81n,
      registeredBusinessId: 3n,
      representative: true,
      submittedAmount: won("9049990.00"),
      awardedAmount: won("9008000.00"),
      rank: 2,
      own: { value: { rate: baseRelativeBidRate(canonicalDecimal("90.5000", 4)), amount: won("9050000.00") }, belowFloor: false, won: false },
      result: "above-floor",
      // 90.000 × 0.9940 = 89.4600%, 올림(10,000,000 × 89.4600 / 100) = 8,946,000원.
      replay: { state: "value", value: { rate: baseRelativeBidRate(canonicalDecimal("89.4600", 4)), amount: won("8946000.00") }, modelId: "b0", won: true, inSample: false },
    }]);
    expect(record.replayBuild).toEqual(BUILD);
    expect(record.roundSummaryBuildId).toBe(601n);
  });

  test("한 공고에 내 업체가 여럿이면 결과 화면과 같은 규칙으로 하나만 대표로 고른다", async () => {
    const own = (supplierPartyId: bigint, rate: string, valid: boolean) => fact({
      supplierPartyId, ownLowestRate: observedBidRate(rate), ownLowestValidRate: valid ? observedBidRate(rate) : null,
    });
    const businesses = [business(3n, 7701n), business(4n, 7703n), business(5n, 7704n)];
    const representatives = async (facts: readonly AuctionLedgerFactRecord[]) =>
      (await harness({ businesses, facts }).run()).rows.filter((row) => row.representative).map((row) => row.registeredBusinessId);
    // 하한 위 값이 있으면 그 가운데 가장 낮은 값이다. 하한에 더 가까운 하한미달 값(89.990)을 고르지 않는다.
    expect(await representatives([own(7701n, "90.500", true), own(7703n, "89.990", false), own(7704n, "90.300", true)])).toEqual([5n]);
    // 모두 하한미달이면 가장 높은 값이다.
    expect(await representatives([own(7701n, "89.500", false), own(7703n, "89.990", false)])).toEqual([4n]);
  });

  test("업체 하나에 사업장 둘이 이어져 있어도 대표 줄은 공고에 하나다", async () => {
    const record = await harness({ businesses: [business(3n, 7701n), business(5n, 7701n)] }).run();
    expect(record.rows.map((row) => row.representative)).toEqual([true, false]);
  });

  test("하한 88% 공고는 드리지 않는 값이고 줄은 그대로 있다", async () => {
    const record = await harness({ facts: [fact({ floorRate: bidRate(canonicalDecimal("88.000", 3)) })] }).run();
    expect(record.rows.map((row) => row.replay)).toEqual([{ state: "none", reason: "not-offered" }]);
  });

  test("이 계정에 이어진 업체만 묻고, 업체 하나에 사업장이 둘이면 줄도 둘이다", async () => {
    const { calls, run } = harness({ businesses: [business(3n, 7701n), business(4n, null), business(5n, 7701n)] });
    const record = await run();
    expect(calls.facts).toEqual([[7701n]]);
    expect(record.rows.map((row) => row.registeredBusinessId)).toEqual([3n, 5n]);
  });

  test("업체로 이어진 사업장이 없거나 회차 요약이 아직 없으면 명단을 읽지 않고 빈 목록이다", async () => {
    for (const options of [{ businesses: [business(4n, null)] }, { buildId: null }]) {
      const { calls, run } = harness(options);
      expect((await run()).rows).toEqual([]);
      expect(calls.facts).toEqual([]);
    }
  });
});
