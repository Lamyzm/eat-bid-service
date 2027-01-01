import { describe, expect, test } from "bun:test";
import { baseRelativeBidRate, bidRate, canonicalDecimal, fixedClock, krw, observedBidRate, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import { createUnitOfWork } from "../../../platform/database/unit-of-work";
import type { RegisteredBusinessRecord } from "../../account/application/account-repository";
import type { RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import { auctionId } from "../domain/auction-id";
import { percentagePointDifference } from "../domain/percentage-point-difference";
import { kstMonth } from "../domain/kst-month";
import type { AuctionLedgerFactRecord, AuctionLedgerReader } from "./auction-ledger-reader";
import type { LedgerEatbid } from "./auction-ledger-row";
import { GetMyAuctionOutcome } from "./auction-outcome";
import type { ServedValueRecord } from "../auction-detail/application/before-opening-fact-reader";
import type { AuctionReader, AuctionRecord } from "./auction-reader";
import type { AuctionRosterReader, AuctionRosterRecord } from "./auction-roster-reader";
import { AuctionNotFound } from "./find-auction";
import type { LearnedPickReader } from "./learned-pick-reader";
import type { MyAuctionLedgerReader, ObservedLedgerRoundRecord } from "./my-auction-ledger-reader";
import { ReceivedValues } from "../shared/value-split/application/received-values";

const WORKSPACE = 4n;
const AUCTION = 900n;
const OPENED_AT = Temporal.Instant.from("2026-11-05T05:00:00Z");

const business = (registeredBusinessId: bigint, supplierPartyId: bigint | null): RegisteredBusinessRecord => ({
  registeredBusinessId,
  businessNumber: "9000000016",
  registeredAt: Temporal.Instant.from("2026-10-10T02:25:00Z"),
  supplier: supplierPartyId === null ? { kind: "unobserved" } : { kind: "linked", supplierPartyId },
  location: null,
});

function fact(supplierPartyId: bigint, overrides: Partial<AuctionLedgerFactRecord> = {}): AuctionLedgerFactRecord {
  return {
    auctionAttemptId: AUCTION,
    supplierPartyId,
    openedAt: OPENED_AT,
    organizationId: 41n,
    organizationLabel: "남산초",
    displayBidNo: "B-900",
    title: "농산물 구매",
    baseAmount: krw(canonicalDecimal("1000000.00", 2)),
    plannedAmount: krw(canonicalDecimal("1000000.00", 2)),
    floorRate: bidRate(canonicalDecimal("90.000", 3)),
    rosterObserved: true,
    bidderCount: 3,
    lowestValidRate: observedBidRate("90.002"),
    lowestValidAmount: null,
    ownBidCount: 0,
    ownLowestRate: null,
    ownLowestAmount: null,
    ownLowestValidRate: null,
    validSupplierCount: 2,
    soloBid: "not-allowed",
    awardDecision: null,
    ...overrides,
  };
}

const own = (rate: string) => ({ ownBidCount: 1, ownLowestRate: observedBidRate(rate), ownLowestValidRate: observedBidRate(rate) });

/** 마감 전에 마지막으로 본 값이다. */
const servedValue = (rate: string): ServedValueRecord => ({
  supplierPartyId: null,
  method: "learned",
  methodVersion: "learned-1",
  baseRelativeRate: baseRelativeBidRate(canonicalDecimal(rate, 4)),
  lastServedAt: Temporal.Instant.from("2026-11-05T04:00:00Z"),
});

/** 사업장 다섯이다. 1 낙찰, 2 하한 위, 3 업체는 있으나 안 넣음, 4 업체 미연결·확장이 넣은 금액을 봄, 5 업체 미연결·관측 없음. */
const BUSINESSES = [business(1n, 7701n), business(2n, 7702n), business(3n, 7703n), business(4n, null), business(5n, null)];
const FACTS = [fact(7701n, own("90.002")), fact(7702n, own("90.500")), fact(7703n)];

function harness(options: {
  readonly now: string;
  readonly auction?: Partial<AuctionRecord> | null;
  readonly facts?: readonly AuctionLedgerFactRecord[];
  readonly observed?: readonly ObservedLedgerRoundRecord[];
  readonly reads?: string[];
  readonly businesses?: readonly RegisteredBusinessRecord[];
  readonly noPass?: boolean;
  readonly withBeforePass?: boolean;
  readonly withBeforeOpening?: boolean;
  readonly received?: ReceivedValues;
  /** 사업장마다 마감 전에 마지막으로 본 값이다. 없으면 아무도 보지 않았다. */
  readonly served?: ReadonlyMap<bigint, ServedValueRecord>;
  readonly servedCalls?: (readonly bigint[])[];
  readonly beforeOpeningCalls?: { readonly businesses: readonly bigint[]; readonly asOf: Temporal.Instant }[];
}) {
  const reads = options.reads ?? [];
  const businesses: RegisteredBusinessReader = { find: async () => { throw new Error("쓰지 않는다"); }, list: async () => options.businesses ?? BUSINESSES };
  const auctions: AuctionReader = {
    findById: async () => options.auction === null ? null : ({
      openedAt: OPENED_AT,
      organization: { organizationId: 41n, name: "남산초", type: "school" },
      ...options.auction,
    }) as unknown as AuctionRecord,
  } as unknown as AuctionReader;
  const ledger: AuctionLedgerReader = {
    roundSummaryBasis: async () => ({ buildId: 601n, publicationsAfterBuild: 0, resultsThrough: null }),
    findBySupplier: async () => [],
    findByOrganization: async (_snapshot, input) => {
      reads.push("facts");
      // 기관별 장부처럼 물은 업체마다 한 줄을 낸다. 넣지 않은 업체는 업체 칸이 빈 줄이다.
      const facts = options.facts ?? FACTS;
      return input.supplierPartyIds.map((party) => facts.find((row) => row.supplierPartyId === party) ?? { ...facts[0]!, ...fact(party), rosterObserved: facts[0]!.rosterObserved });
    },
    organizationExists: async () => true,
    findCodeReferences: async () => new Map(),
    listPassPeriods: async () => options.noPass === true ? [] : [{ startsAt: Temporal.Instant.from("2026-10-01T00:00:00Z"), endsAt: Temporal.Instant.from("2027-01-01T00:00:00Z") }],
  };
  const myLedger = {
    findObservedRounds: async (_snapshot: unknown, input: { readonly registeredBusinessIds: readonly bigint[] }) =>
      (options.observed ?? []).filter((row) => input.registeredBusinessIds.includes(row.registeredBusinessId)),
  } as unknown as MyAuctionLedgerReader;
  const roster: AuctionRosterReader = {
    find: async () => {
      reads.push("roster");
      return {
        rows: [
          { supplierPartyId: 7702n, rank: 2 },
          { supplierPartyId: 7701n, rank: 1 },
          { supplierPartyId: 8800n, rank: 3 },
        ],
      } as unknown as AuctionRosterRecord;
    },
  };
  const learned: LearnedPickReader = {
    read: async (input) => ({
      valueBuild: { buildId: 900n, computedAt: Temporal.Instant.from("2026-11-01T00:00:00Z") },
      byAuction: new Map(input.supplierPartyId === 7701n
        ? [[AUCTION, {
          kind: "value" as const,
          multipleTenThousandths: 10000,
          memoryRounds: 300,
          model: {
            modelBuildId: 77n,
            sha256: "0123456789abcdef".repeat(4),
            trainedBy: "operational" as const,
            codeVersion: "learned-pick-2026.12.0",
            openedMonth: kstMonth("2026-11"),
            trainingFromMonth: kstMonth("2023-10"),
            trainingThroughMonth: kstMonth("2026-09"),
            validationMonth: kstMonth("2026-10"),
            validationRatioToB0: canonicalDecimal("1.065600", 6),
          },
        }]]
        : []),
    }),
  };
  const snapshot = createUnitOfWork({ transaction: (work) => work({} as never) });
  // 개찰 전 칸의 값 고르기는 자기 시험(`before-opening-values.test.ts`)이 맡는다. 여기서는 언제 부르고 무엇을 넘기는지만 본다.
  const beforeOpening = {
    decide: async (input: { readonly businesses: readonly { readonly registeredBusinessId: bigint }[]; readonly asOf: Temporal.Instant }) => {
      options.beforeOpeningCalls?.push({ businesses: input.businesses.map((entry) => entry.registeredBusinessId), asOf: input.asOf });
      return {
        rows: input.businesses.map((entry) => ({ registeredBusinessId: entry.registeredBusinessId, bid: null, eatbid: { kind: "not-computed" as const } })),
        calculationVersion: "before-opening-1",
      };
    },
    servedBeforeClose: async (input: { readonly businesses: readonly { readonly registeredBusinessId: bigint }[] }) => {
      options.servedCalls?.push(input.businesses.map((entry) => entry.registeredBusinessId));
      return options.served ?? new Map();
    },
  };
  const subject = new GetMyAuctionOutcome(
    snapshot, businesses, auctions, ledger, myLedger, roster, learned, fixedClock(Temporal.Instant.from(options.now)), beforeOpening,
    options.received ?? new ReceivedValues(null),
  );
  return Effect.runPromise(Effect.match(subject.execute({
    workspaceId: WORKSPACE,
    auctionAttemptId: AUCTION,
    withBeforePass: options.withBeforePass,
    withBeforeOpening: options.withBeforeOpening,
  }), {
    onFailure: (left) => ({ _tag: "Left" as const, left }),
    onSuccess: (right) => ({ _tag: "Right" as const, right }),
  }));
}

async function right(result: ReturnType<typeof harness>) {
  const settled = await result;
  if (settled._tag !== "Right") throw settled.left;
  return settled.right;
}

describe("공고 상세 사업장별 결과(getMyAuctionOutcome, #931)", () => {
  test("개찰 뒤 20분 전에는 명단 사실이 이미 있어도 결과를 싣지 않고 명단 대기로 답한다(결정 9)", async () => {
    const reads: string[] = [];
    const record = await right(harness({ now: "2026-11-05T05:19:59Z", reads }));
    expect(record).toEqual({
      state: "roster-pending",
      asOf: Temporal.Instant.from("2026-11-05T05:19:59Z"),
      openedAt: OPENED_AT,
      rosterExpectedAt: Temporal.Instant.from("2026-11-05T05:20:00Z"),
      businessIds: [1n, 2n, 3n, 4n, 5n],
    });
    // 경계 전에는 회차 사실을 읽지도 않는다 — 읽고 숨기면 다음 변경이 숨김을 빠뜨릴 수 있다.
    expect(reads).toEqual([]);
  });

  test("20분이 지나 명단이 관측되면 사업장마다 결과·순위·낙찰과의 %p 차·eatbid 값과 같은지를 싣는다", async () => {
    const record = await right(harness({
      now: "2026-11-05T05:20:00Z",
      served: new Map([[1n, servedValue("90.1000")]]),
      observed: [{ registeredBusinessId: 4n, round: (({ supplierPartyId: _party, ...rest }) => rest)(fact(0n)) }],
    }));
    if (record.state !== "opened") throw new Error("개찰 결과여야 한다");
    expect(record.outcome.state).toBe("awarded");
    expect(record.bidderCount).toBe(3);
    expect(record.rows.map((row) => [row.registeredBusinessId, row.result, row.rank, row.gapPp])).toEqual([
      [1n, "won", { rank: 1, of: 3 }, percentagePointDifference("0.0000")],
      [2n, "above-floor", { rank: 2, of: 3 }, percentagePointDifference("0.4980")],
      [3n, "not-bid", null, null],
      [4n, "unknown", null, null],
      [5n, "not-bid", null, null],
    ]);
    const [won, lost] = record.rows;
    expect(won!.shownValue.state).toBe("value");
    expect(won!.sameAsShown).toBe(false);
    // 마감 전에 본 값이 없는 사업장은 값 칸이 비고 같음을 견주지 않는다.
    expect([lost!.shownValue, lost!.sameAsShown]).toEqual([{ state: "none", reason: "not-computed" }, null]);
    expect(record.roundSummaryBuildId).toBe(601n);
    // 이용권 전 값을 묻지 않았으면 학습 값을 읽지 않는다.
    expect(record.learnedValueBuild).toBeNull();
  });

  test("넣은 금액, 낙찰 금액, eatbid 값과 같은지, %p 차는 모두 명단에 적힌 금액으로 낸다", async () => {
    const won = (amount: string) => krw(canonicalDecimal(amount, 2));
    // 투찰률이 90.000으로 같아도 금액이 다르면 다르게 넣은 것이다. 1번 업체의 eatbid 값은 900,000원이다.
    const rows = async (amount: string) => {
      const awardDecision = { supplierPartyId: 7701n, awardedRate: observedBidRate("90.000"), awardedAmount: won(amount) };
      const record = await right(harness({
        now: "2026-11-05T05:20:00Z",
        served: new Map([[1n, servedValue("90.0000")]]),
        facts: [
          fact(7701n, { ...own("90.000"), ownLowestAmount: won(amount), awardDecision }),
          fact(7702n, { ...own("90.500"), ownLowestAmount: won("905007.00"), awardDecision }),
          fact(7703n, { awardDecision }),
        ],
      }));
      if (record.state !== "opened") throw new Error("개찰 결과여야 한다");
      if (record.outcome.state !== "awarded") throw new Error("낙찰이어야 한다");
      expect(record.outcome.winning?.amount).toEqual(won(amount));
      return record.rows.slice(0, 2).map((row) => [row.bid?.amount.amount as string, row.sameAsShown, row.gapPp as string]);
    };
    expect(await rows("900000.00")).toEqual([["900000.00", true, "0.0000"], ["905007.00", null, "0.5007"]]);
    expect(await rows("900007.00")).toEqual([["900007.00", false, "0.0000"], ["905007.00", null, "0.5000"]]);
  });

  test("넣지 않은 사업장과 업체로 이어지지 않은 사업장도 마감 전에 본 값을 보인다. 본 적이 없으면 다시 계산한 값으로 채우지 않는다(#1617)", async () => {
    const servedCalls: (readonly bigint[])[] = [];
    // 1에는 학습 값이 있지만(가짜 `learned`) 마감 전에 본 적이 없다.
    const served = new Map([[2n, servedValue("90.5000")], [3n, servedValue("90.1000")], [4n, servedValue("90.2000")]]);
    const record = await right(harness({ now: "2026-11-05T05:20:00Z", served, servedCalls }));
    if (record.state !== "opened") throw new Error("개찰 결과여야 한다");
    expect(record.rows.map((row) => [
      row.registeredBusinessId, row.result, row.shownValue.state === "value" ? `${row.shownValue.value.rate} ${row.shownValue.value.amount.amount}` : row.shownValue.reason, row.sameAsShown,
    ])).toEqual([
      [1n, "won", "not-computed", null],
      [2n, "above-floor", "90.5000 905000.00", true],
      [3n, "not-bid", "90.1000 901000.00", null],
      [4n, "not-bid", "90.2000 902000.00", null],
      [5n, "not-bid", "not-computed", null],
    ]);
    // 넣었는지와 상관없이 사업장마다 한 번에 묻는다.
    expect(servedCalls).toEqual([[1n, 2n, 3n, 4n, 5n]]);
  });

  test("이용권 밖이면 마감 전에 본 값이 장부에 있어도 이용권 밖이다", async () => {
    const record = await right(harness({ now: "2026-11-05T05:20:00Z", noPass: true, served: new Map([[3n, servedValue("90.1000")]]) }));
    if (record.state !== "opened") throw new Error("개찰 결과여야 한다");
    expect(record.rows.map((row) => row.shownValue)).toEqual(record.rows.map(() => ({ state: "none", reason: "outside-pass" })));
  });

  test("번호로 받은 값이 화면 장부의 값보다 먼저고, 넣은 금액도 그 값과 견준다(#1416)", async () => {
    const received = { read: async () => (registeredBusinessId: bigint, _baseAmount: unknown, otherwise: LedgerEatbid): LedgerEatbid =>
      registeredBusinessId === 2n ? { state: "value", value: { rate: baseRelativeBidRate(canonicalDecimal("90.5000", 4)), amount: krw(canonicalDecimal("905000.00", 2)) }, modelVersion: "split" } : otherwise } as unknown as ReceivedValues;
    const served = new Map([[1n, servedValue("90.1000")], [2n, servedValue("90.1000")]]);
    const record = await right(harness({ now: "2026-11-05T05:20:00Z", received, served }));
    if (record.state !== "opened") throw new Error("개찰 결과여야 한다");
    expect(record.rows.slice(0, 2).map((row) => [row.shownValue.state === "value" && row.shownValue.modelVersion, row.sameAsShown])).toEqual([["learned-1", false], ["split", true]]);
  });

  test("20분이 지났어도 요약이 명단을 관측하지 못했으면 명단 대기다 — 안 넣음으로 단정하지 않는다", async () => {
    const record = await right(harness({ now: "2026-11-05T06:00:00Z", facts: FACTS.map((row) => ({ ...row, rosterObserved: false })) }));
    expect(record.state).toBe("roster-pending");
  });

  test("업체로 이어진 사업장이 없어도 회차 결과는 싣고 사업장 칸은 모두 안 넣음이다 — 회차 칸을 읽은 남의 업체 줄을 내 칸에 쓰지 않는다", async () => {
    const record = await right(harness({ now: "2026-11-05T06:00:00Z", businesses: [business(4n, null), business(5n, null)] }));
    if (record.state !== "opened") throw new Error("개찰 결과여야 한다");
    expect(record.outcome.state).toBe("awarded");
    expect(record.rows.map((row) => [row.registeredBusinessId, row.result, row.bid])).toEqual([[4n, "not-bid", null], [5n, "not-bid", null]]);
  });

  test("이용권이 없던 계정도 물으면 지난 공고의 이용권 전 값을 받고, 받은 값 칸은 그대로 이용권 밖이다(#1150)", async () => {
    const asked = await right(harness({ now: "2026-11-05T06:00:00Z", noPass: true, withBeforePass: true }));
    if (asked.state !== "opened") throw new Error("개찰 결과여야 한다");
    const [won, lost] = asked.rows;
    expect(won!.shownValue).toEqual({ state: "none", reason: "outside-pass" });
    expect(won!.beforePass?.modelVersion).toBe("0123456789ab");
    expect(asked.learnedValueBuild?.buildId).toBe(900n);
    expect(won!.sameAsShown).toBeNull();
    expect(lost!.beforePass).toBeNull();
    const plain = await right(harness({ now: "2026-11-05T06:00:00Z", noPass: true }));
    if (plain.state !== "opened") throw new Error("개찰 결과여야 한다");
    expect(plain.rows.some((row) => "beforePass" in row)).toBe(false);
  });

  test("개찰 전 칸을 물으면 개찰 전·명단 대기에 사업장마다 한 줄과 명단 공개 경계를 싣고, 묻지 않으면 옛 모양 그대로다(#1245)", async () => {
    const calls: { readonly businesses: readonly bigint[]; readonly asOf: Temporal.Instant }[] = [];
    const before = await right(harness({ now: "2026-11-05T04:59:59Z", withBeforeOpening: true, beforeOpeningCalls: calls }));
    if (before.state !== "not-opened") throw new Error("개찰 전이어야 한다");
    expect(before.rosterExpectedAt).toEqual(Temporal.Instant.from("2026-11-05T05:20:00Z"));
    expect(before.beforeOpening?.rows.map((row) => row.registeredBusinessId)).toEqual([1n, 2n, 3n, 4n, 5n]);
    expect(before.beforeOpening?.calculationVersion).toBe("before-opening-1");
    // 개찰 시각을 모르면 경계도 모른다.
    const unknownOpening = await right(harness({ now: "2026-11-05T04:59:59Z", auction: { openedAt: null }, withBeforeOpening: true }));
    expect(unknownOpening.state === "not-opened" && unknownOpening.rosterExpectedAt).toBeNull();
    const pending = await right(harness({ now: "2026-11-05T05:19:59Z", withBeforeOpening: true, beforeOpeningCalls: calls }));
    expect(pending.state === "roster-pending" && pending.beforeOpening?.rows).toHaveLength(5);
    expect(calls.map((call) => call.asOf.toString())).toEqual(["2026-11-05T04:59:59Z", "2026-11-05T05:19:59Z"]);
    // 묻지 않으면 key 자체가 없다 — 옛 web의 strict parse가 모르는 key에서 깨진다.
    expect(await right(harness({ now: "2026-11-05T04:59:59Z" }))).toEqual({ state: "not-opened", asOf: Temporal.Instant.from("2026-11-05T04:59:59Z") });
    // 명단이 나온 회차는 개찰 전 칸을 부르지 않는다.
    const opened = await right(harness({ now: "2026-11-05T05:20:00Z", withBeforeOpening: true, beforeOpeningCalls: calls }));
    expect(opened.state).toBe("opened");
    expect(calls).toHaveLength(2);
  });

  test("개찰 전 공고는 아직 열리지 않음이고, 없는 공고는 404 실패다", async () => {
    expect((await right(harness({ now: "2026-11-05T04:59:59Z" }))).state).toBe("not-opened");
    expect((await right(harness({ now: "2026-11-05T06:00:00Z", auction: { openedAt: null } }))).state).toBe("not-opened");
    const missing = await harness({ now: "2026-11-05T06:00:00Z", auction: null });
    expect(missing._tag === "Left" && missing.left).toBeInstanceOf(AuctionNotFound);
    expect(missing._tag === "Left" && (missing.left as AuctionNotFound).auctionId).toEqual(auctionId(AUCTION));
  });
});
