import { describe, expect, test } from "bun:test";
import { bidRate, canonicalDecimal, fixedClock, krw, observedBidRate, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import { createUnitOfWork } from "../../../platform/database/unit-of-work";
import {
  RegisteredBusinessForbidden,
  RegisteredBusinessNotFound,
  type RegisteredBusinessRecord,
} from "../../account/application/account-repository";
import type { RegisteredBusinessLookup, RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import { kstMonth } from "../domain/kst-month";
import type { AccountPassPeriod, AuctionLedgerFactRecord, AuctionLedgerReader } from "./auction-ledger-reader";
import type { CodeReferenceRecord } from "./auction-reader";
import { AuctionLedgerWindowInvalid, GetAuctionLedger, type AuctionLedgerScope } from "./get-auction-ledger";
import type { LearnedPickLookup, LearnedPickReader } from "./learned-pick-reader";
import { OrganizationNotFound } from "./organization-not-found";
import type { ReplayValueReader } from "./auction-ledger-replay";
import { AccountReplayValues } from "../shared/value-split/application/account-replay-values";

const WORKSPACE = 4n;
const NOW = Temporal.Instant.from("2026-12-08T03:00:00Z");

const linked = (registeredBusinessId: bigint, supplierPartyId: bigint): RegisteredBusinessRecord => ({
  registeredBusinessId,
  businessNumber: "9000000016",
  registeredAt: Temporal.Instant.from("2026-10-10T02:25:00Z"),
  supplier: { kind: "linked", supplierPartyId },
  location: null,
});

const unobserved = (registeredBusinessId: bigint): RegisteredBusinessRecord => ({
  ...linked(registeredBusinessId, 1n),
  supplier: { kind: "unobserved" },
});

function fact(auctionAttemptId: bigint, supplierPartyId: bigint, overrides: Partial<AuctionLedgerFactRecord> = {}): AuctionLedgerFactRecord {
  return {
    auctionAttemptId,
    supplierPartyId,
    openedAt: Temporal.Instant.from("2026-11-05T05:00:00Z"),
    organizationId: 41n,
    organizationLabel: "남산초",
    displayBidNo: null,
    title: null,
    baseAmount: krw(canonicalDecimal("1000000.00", 2)),
    plannedAmount: krw(canonicalDecimal("990000.00", 2)),
    floorRate: bidRate(canonicalDecimal("90.000", 3)),
    rosterObserved: true,
    bidderCount: 3,
    lowestValidRate: observedBidRate("90.002"),
    lowestValidAmount: null,
    ownBidCount: 1,
    ownLowestRate: observedBidRate("90.002"),
    ownLowestAmount: null,
    ownLowestValidRate: observedBidRate("90.002"),
    validSupplierCount: 2,
    soloBid: "not-allowed",
    awardDecision: null,
    ...overrides,
  };
}

interface Calls {
  bySupplier: { supplierPartyId: bigint; openedFrom: string; openedBefore: string }[];
  byOrganization: { organizationId: bigint; supplierPartyIds: readonly bigint[] }[];
  learned: { supplierPartyId: bigint; auctionAttemptIds: readonly bigint[] }[];
  codes: (readonly bigint[])[];
}

function harness(options: {
  readonly businesses?: readonly RegisteredBusinessRecord[];
  readonly lookup?: RegisteredBusinessLookup;
  readonly facts?: readonly AuctionLedgerFactRecord[];
  readonly passPeriods?: readonly AccountPassPeriod[];
  readonly organizationExists?: boolean;
  /** 학습 값이 있는 업체다. 주지 않으면 모든 공고가 값 없음이다. */
  readonly valuedParties?: readonly bigint[];
  /** 코드 값 id → 공개 참조다. 주지 않으면 아무 코드도 찾지 못한다. */
  readonly codes?: ReadonlyMap<bigint, CodeReferenceRecord>;
  /** 다시 계산한 값 reader다. 주지 않으면 조립에 없다. */
  readonly replay?: ReplayValueReader;
}) {
  const calls: Calls = { bySupplier: [], byOrganization: [], learned: [], codes: [] };
  const businesses: RegisteredBusinessReader = {
    find: async () => options.lookup ?? { kind: "found", business: options.businesses?.[0] ?? linked(3n, 7701n) },
    list: async () => options.businesses ?? [linked(3n, 7701n)],
  };
  const facts = options.facts ?? [];
  const reader: AuctionLedgerReader = {
    roundSummaryBasis: async () => ({ buildId: 601n, publicationsAfterBuild: 0, resultsThrough: null }),
    findBySupplier: async (_snapshot, input) => {
      calls.bySupplier.push({
        supplierPartyId: input.supplierPartyId,
        openedFrom: input.openedFrom.toString(),
        openedBefore: input.openedBefore.toString(),
      });
      return facts.filter((row) => row.supplierPartyId === input.supplierPartyId && row.ownBidCount > 0);
    },
    findByOrganization: async (_snapshot, input) => {
      calls.byOrganization.push({ organizationId: input.organizationId, supplierPartyIds: input.supplierPartyIds });
      return facts.filter((row) => input.supplierPartyIds.includes(row.supplierPartyId));
    },
    organizationExists: async () => options.organizationExists ?? true,
    findCodeReferences: async (_snapshot, ids) => {
      calls.codes.push(ids);
      return options.codes ?? new Map();
    },
    listPassPeriods: async () => options.passPeriods ?? [],
  };
  const learned: LearnedPickReader = {
    read: async (input) => {
      calls.learned.push(input);
      return {
        valueBuild: { buildId: 712n, computedAt: Temporal.Instant.from("2026-11-01T00:00:00Z") },
        byAuction: new Map(input.auctionAttemptIds.map((id): [bigint, LearnedPickLookup] => [
          id,
          options.valuedParties?.includes(input.supplierPartyId) ? LEARNED_VALUE : { kind: "no-value", modelAvailable: true },
        ])),
      };
    },
  };
  const snapshot = createUnitOfWork({ transaction: (work) => work({} as never) });
  const useCase = new GetAuctionLedger(snapshot, businesses, reader, learned, fixedClock(NOW), new AccountReplayValues(options.replay ?? null));
  const run = (scope: AuctionLedgerScope) => Effect.runPromise(Effect.match(useCase.execute({ workspaceId: WORKSPACE, scope }), {
    onFailure: (left) => ({ _tag: "Left" as const, left }),
    onSuccess: (right) => ({ _tag: "Right" as const, right }),
  }));
  return { calls, run };
}

/** 학습 끝 달(9월)이 11월 개찰보다 앞선 모형의 값이다. 이용권 전 값이 될 수 있다. */
const LEARNED_VALUE: LearnedPickLookup = {
  kind: "value",
  multipleTenThousandths: 9913,
  memoryRounds: 412,
  model: {
    modelBuildId: 77n,
    sha256: "0123456789abcdef".repeat(4),
    trainedBy: "research-freeze",
    codeVersion: "learned-pick-2026.10.0",
    openedMonth: kstMonth("2026-10"),
    trainingFromMonth: kstMonth("2023-09"),
    trainingThroughMonth: kstMonth("2026-08"),
    validationMonth: kstMonth("2026-09"),
    validationRatioToB0: canonicalDecimal("1.065600", 6),
  },
};

const businessScope = (overrides: Partial<Extract<AuctionLedgerScope, { kind: "business" }>> = {}): AuctionLedgerScope => ({
  kind: "business",
  registeredBusinessId: 3n,
  fromMonth: kstMonth("2026-10"),
  throughMonth: kstMonth("2026-12"),
  withBeforePass: false,
  ...overrides,
});

describe("공고 장부 use case", () => {
  test("사업장별 창은 KST 달 경계로 열고 아직 개찰하지 않은 시각은 지금에서 자른다", async () => {
    const { calls, run } = harness({ facts: [fact(1n, 7701n)] });
    const result = await run(businessScope());
    expect(result._tag).toBe("Right");
    // KST 2026-10-01 0시 = UTC 09-30 15시, 끝은 2027-01-01 KST가 아니라 지금이다.
    expect(calls.bySupplier).toEqual([{ supplierPartyId: 7701n, openedFrom: "2026-09-30T15:00:00Z", openedBefore: NOW.toString() }]);
    if (result._tag === "Right") {
      expect(result.right.window).toEqual({ fromMonth: kstMonth("2026-10"), throughMonth: kstMonth("2026-12") });
      expect(result.right.rows.map((row) => [row.auctionAttemptId, row.registeredBusinessId])).toEqual([[1n, 3n]]);
    }
  });

  test("창이 뒤집혔거나 12달을 넘으면 사실을 읽기 전에 입력 오류로 닫는다", async () => {
    const { calls, run } = harness({});
    const reversed = await run(businessScope({ fromMonth: kstMonth("2026-12"), throughMonth: kstMonth("2026-10") }));
    const tooLong = await run(businessScope({ fromMonth: kstMonth("2025-12"), throughMonth: kstMonth("2026-12") }));
    expect(reversed._tag === "Left" && reversed.left instanceof AuctionLedgerWindowInvalid).toBe(true);
    expect(tooLong._tag === "Left" && tooLong.left instanceof AuctionLedgerWindowInvalid).toBe(true);
    expect(calls.bySupplier).toEqual([]);
  });

  test("남의 사업장과 없는 사업장, 없는 기관은 typed failure로 닫는다", async () => {
    const forbidden = await harness({ lookup: { kind: "forbidden" } }).run(businessScope());
    const missing = await harness({ lookup: { kind: "not-found" } }).run(businessScope());
    const organization = await harness({ organizationExists: false }).run({ kind: "organization", organizationId: 99n, months: 12, withWinner: false });
    expect(forbidden._tag === "Left" && forbidden.left instanceof RegisteredBusinessForbidden).toBe(true);
    expect(missing._tag === "Left" && missing.left instanceof RegisteredBusinessNotFound).toBe(true);
    expect(organization._tag === "Left" && organization.left instanceof OrganizationNotFound).toBe(true);
  });

  test("원본 업체로 이어지지 않은 사업장은 줄 없이 이어지지 않음으로 싣는다", async () => {
    const { calls, run } = harness({ lookup: { kind: "found", business: unobserved(3n) } });
    const result = await run(businessScope());
    expect(result._tag === "Right" && result.right.businesses).toEqual([{ registeredBusinessId: 3n, linked: false }]);
    expect(result._tag === "Right" && result.right.rows).toEqual([]);
    expect(calls.bySupplier).toEqual([]);
  });

  test("기관별 장부는 지난 12달을 이어진 사업장마다 한 줄씩 싣고, 학습 값은 이용권 안 등록 사업장 모두의 하한율 90 공고를 묻는다", async () => {
    // 계정이 등록한 사업장은 모두 자기 업체의 값을 받으므로(#827) 이용권 안이면 7701·7702 모두 안이다.
    const pass: AccountPassPeriod = {
      startsAt: Temporal.Instant.from("2026-11-20T00:00:00Z"),
      endsAt: Temporal.Instant.from("2026-12-20T15:00:00Z"),
    };
    const { calls, run } = harness({
      businesses: [linked(3n, 7701n), linked(5n, 7702n), unobserved(6n)],
      facts: [
        fact(1n, 7701n),
        fact(2n, 7701n, { floorRate: bidRate(canonicalDecimal("88.000", 3)) }),
        fact(1n, 7702n, { ownBidCount: 0, ownLowestRate: null, ownLowestAmount: null, ownLowestValidRate: null }),
      ],
      passPeriods: [pass],
    });
    const result = await run({ kind: "organization", organizationId: 41n, months: 12, withWinner: false });
    expect(calls.byOrganization).toEqual([{ organizationId: 41n, supplierPartyIds: [7701n, 7702n] }]);
    expect(calls.learned).toEqual([
      { supplierPartyId: 7701n, auctionAttemptIds: [1n] },
      { supplierPartyId: 7702n, auctionAttemptIds: [1n] },
    ]);
    if (result._tag !== "Right") throw new Error("기관별 장부가 실패했다");
    expect(result.right.window).toEqual({ fromMonth: kstMonth("2026-01"), throughMonth: kstMonth("2026-12") });
    expect(result.right.learnedValueBuild?.buildId).toBe(712n);
    expect(result.right.rows.map((row) => [row.auctionAttemptId, row.registeredBusinessId, row.eatbid])).toEqual([
      [1n, 3n, { state: "none", reason: "not-computed" }],
      [2n, 3n, { state: "none", reason: "not-computed" }],
      [1n, 5n, { state: "none", reason: "not-computed" }],
    ]);
  });

  test("값 받는 업체를 따로 고르지 않는다 — 이용권 기간이면 등록 사업장 모두가 안이다(#827)", async () => {
    const { calls, run } = harness({
      businesses: [linked(3n, 7701n), linked(5n, 7702n)],
      facts: [fact(1n, 7701n), fact(1n, 7702n)],
      passPeriods: [{ startsAt: Temporal.Instant.from("2026-11-01T00:00:00Z"), endsAt: Temporal.Instant.from("2026-12-31T15:00:00Z") }],
      valuedParties: [7701n, 7702n],
    });
    const result = await run({ kind: "organization", organizationId: 41n, months: 12, withWinner: false });
    if (result._tag !== "Right") throw new Error("기관별 장부가 실패했다");
    expect(calls.learned.map((call) => call.supplierPartyId)).toEqual([7701n, 7702n]);
    expect(result.right.rows.map((row) => [row.registeredBusinessId, row.eatbid.state])).toEqual([[3n, "value"], [5n, "value"]]);
  });

  test("이용권이 없으면 등록 사업장도 밖이고, 취소·해지로 비운 이용권은 달과 겹쳐도 이용권이 아니다", async () => {
    const empty = Temporal.Instant.from("2026-11-10T00:00:00Z");
    for (const passPeriods of [[], [{ startsAt: empty, endsAt: empty }]]) {
      const { calls, run } = harness({ facts: [fact(1n, 7701n)], passPeriods });
      const result = await run(businessScope());
      if (result._tag !== "Right") throw new Error("장부가 실패했다");
      expect(calls.learned).toEqual([]);
      expect(result.right.rows.map((row) => row.eatbid)).toEqual([{ state: "none", reason: "outside-pass" }]);
    }
  });

  test("같은 (공고, 사업장)은 사업장별로 읽어도 기관별로 읽어도 같은 줄이다", async () => {
    const facts = [fact(1n, 7701n), fact(1n, 7702n, { ownBidCount: 0, ownLowestRate: null, ownLowestAmount: null, ownLowestValidRate: null })];
    const options = { businesses: [linked(3n, 7701n), linked(5n, 7702n)], facts };
    const byBusiness = await harness(options).run(businessScope());
    const byOrganization = await harness(options).run({ kind: "organization", organizationId: 41n, months: 12, withWinner: false });
    if (byBusiness._tag !== "Right" || byOrganization._tag !== "Right") throw new Error("장부가 실패했다");
    const key = (row: { auctionAttemptId: bigint; registeredBusinessId: bigint }) => `${row.auctionAttemptId}:${row.registeredBusinessId}`;
    const fromOrganization = new Map(byOrganization.right.rows.map((row) => [key(row), row]));
    expect(byBusiness.right.rows.length).toBe(1);
    for (const row of byBusiness.right.rows) expect(fromOrganization.get(key(row))).toEqual(row);
  });
});

describe("이용권 전 값", () => {
  test("이용권 전 값을 묻지 않으면 이용권 밖 공고의 학습 값을 읽지 않고 줄에 이용권 전 칸도 없다", async () => {
    const { calls, run } = harness({ facts: [fact(1n, 7701n)] });
    const result = await run(businessScope());
    expect(result._tag).toBe("Right");
    if (result._tag !== "Right") return;
    expect(calls.learned).toEqual([]);
    expect(result.right.rows.map((row) => "beforePass" in row)).toEqual([false]);
  });

  test("이용권 전 값을 물으면 이용권 밖 공고도 학습 값을 읽고 값이 없으면 null을 싣는다", async () => {
    const { calls, run } = harness({ facts: [fact(1n, 7701n)] });
    const result = await run(businessScope({ withBeforePass: true }));
    expect(result._tag).toBe("Right");
    if (result._tag !== "Right") return;
    expect(calls.learned).toEqual([{ supplierPartyId: 7701n, auctionAttemptIds: [1n] }]);
    expect(result.right.rows.map((row) => [row.eatbid, row.beforePass])).toEqual([
      [{ state: "none", reason: "outside-pass" }, null],
    ]);
  });

  test("이용권 전 값은 계정의 등록 사업장 모두에 싣는다 — 형제 사업장이라고 빼지 않는다(#827)", async () => {
    const { calls, run } = harness({
      businesses: [linked(3n, 7701n), linked(5n, 7702n)],
      facts: [fact(1n, 7701n), fact(1n, 7702n)],
      valuedParties: [7701n, 7702n],
      lookup: { kind: "found", business: linked(5n, 7702n) },
    });
    const result = await run(businessScope({ registeredBusinessId: 5n, withBeforePass: true }));
    if (result._tag !== "Right") throw new Error("장부가 실패했다");
    expect(calls.learned).toEqual([{ supplierPartyId: 7702n, auctionAttemptIds: [1n] }]);
    expect(result.right.rows.map((row) => [row.registeredBusinessId, row.eatbid, row.beforePass?.trainingThroughMonth])).toEqual([
      [5n, { state: "none", reason: "outside-pass" }, kstMonth("2026-08")],
    ]);
  });
  test("월별 보고 칸을 물으면 서로 다른 낙찰방식 코드만 한 번 읽어 줄마다 싣고, 관측되지 않은 낙찰방식은 null이다(#1147)", async () => {
    const lowest: CodeReferenceRecord = { codeValueId: 71n, code: "003", scheme: "eat:award-method", label: "최저가" };
    const { calls, run } = harness({
      facts: [
        fact(9001n, 7701n, { awardMethodCodeValueId: 71n }),
        fact(9002n, 7701n, { awardMethodCodeValueId: 71n }),
        fact(9003n, 7701n, { awardMethodCodeValueId: null }),
        fact(9004n, 7701n, { awardMethodCodeValueId: 99n }),
      ],
      codes: new Map([[71n, lowest]]),
    });
    const result = await run(businessScope({ withReport: true, withBeforePass: true }));
    if (result._tag !== "Right") throw new Error("장부를 읽지 못했다");
    expect(calls.codes).toEqual([[71n, 99n]]);
    expect(result.right.rows.map((row) => row.awardMethod?.code ?? row.awardMethod)).toEqual(["003", "003", null, null]);
  });

  test("월별 보고 칸을 묻지 않으면 코드를 읽지 않고 줄에 낙찰방식 칸도 없다", async () => {
    const { calls, run } = harness({ facts: [fact(9001n, 7701n, { awardMethodCodeValueId: 71n })] });
    const result = await run(businessScope());
    if (result._tag !== "Right") throw new Error("장부를 읽지 못했다");
    expect(calls.codes).toEqual([]);
    expect("awardMethod" in (result.right.rows[0] ?? {})).toBe(false);
  });
});


describe("다시 계산한 값(include=replay)", () => {
  const replay: ReplayValueReader = {
    read: async () => ({
      build: { buildId: 5441n, computedAt: Temporal.Instant.from("2026-12-17T02:17:06Z") },
      byParty: new Map([[7701n, {
        months: [],
        rounds: new Map([[1n, new Map([["k2", { modelId: "k2", multipleTenThousandths: 9913, won: true, inSample: false }] as const])]]),
      }]]),
    }),
  };

  test("이용권 밖 달이어도 지난 줄마다 다시 계산한 값을 싣고 근거 build를 함께 낸다", async () => {
    const { run } = harness({ facts: [fact(1n, 7701n), fact(2n, 7701n)], replay });

    const result = await run({ kind: "business", registeredBusinessId: 3n, fromMonth: kstMonth("2026-11"), throughMonth: kstMonth("2026-11"), withBeforePass: false, withReplay: true });

    if (result._tag !== "Right") throw new Error("장부를 읽지 못했다");
    expect(result.right.replayBuild?.buildId).toBe(5441n);
    expect(result.right.rows.map((row) => row.replay?.state)).toEqual(["value", "none"]);
    // 이용권이 없는 계정이라 받은 값 칸은 그대로 이용권 밖이다 — 두 칸을 섞지 않는다.
    expect(result.right.rows[0]?.eatbid).toEqual({ state: "none", reason: "outside-pass" });
  });

  test("묻지 않으면 줄에 칸 자체가 없다(옛 web의 strict 검증)", async () => {
    const { run } = harness({ facts: [fact(1n, 7701n)], replay });

    const result = await run({ kind: "business", registeredBusinessId: 3n, fromMonth: kstMonth("2026-11"), throughMonth: kstMonth("2026-11"), withBeforePass: false });

    if (result._tag !== "Right") throw new Error("장부를 읽지 못했다");
    expect("replay" in (result.right.rows[0] ?? {})).toBe(false);
    expect("replayBuild" in result.right).toBe(false);
  });
});
