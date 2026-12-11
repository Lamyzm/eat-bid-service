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
import type { LearnedFirmDesignationPeriod } from "../domain/learned-firm-history";
import { learnedFirmOf } from "../domain/number-holding";
import type { AccountLearnedFirmReader } from "./account-learned-firm";
import type { AccountPassPeriod, AuctionLedgerFactRecord, AuctionLedgerReader } from "./auction-ledger-reader";
import type { CodeReferenceRecord } from "./auction-reader";
import type { BusinessAreaReader } from "./business-area-reader";
import { AuctionLedgerWindowInvalid, GetAuctionLedger, type AuctionLedgerScope } from "./get-auction-ledger";
import type { LearnedPickLookup, LearnedPickReader } from "./learned-pick-reader";
import { OrganizationNotFound } from "./organization-not-found";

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
    sourceRosterSize: 3,
    bidderCount: 3,
    lowestValidRate: observedBidRate("90.002"),
    ownBidCount: 1,
    ownLowestRate: observedBidRate("90.002"),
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
}

function harness(options: {
  readonly businesses?: readonly RegisteredBusinessRecord[];
  readonly lookup?: RegisteredBusinessLookup;
  readonly facts?: readonly AuctionLedgerFactRecord[];
  readonly passPeriods?: readonly AccountPassPeriod[];
  /** 운영자가 정한 값 받는 업체다. 없으면 업체로 이어진 첫 사업장이 값 받는 업체다(오늘 값 판정과 같은 규칙). */
  readonly designatedSupplierPartyId?: bigint;
  /** 학습 지정 이력이다. 주지 않으면 `designatedSupplierPartyId`를 오래전부터 열린 지정 하나로 본다. */
  readonly designations?: readonly LearnedFirmDesignationPeriod[];
  readonly organizationExists?: boolean;
  /** 사업장 지역 reader가 낼 지역이다. 사업장 id별로 준다. */
  readonly businessAreas?: ReadonlyMap<bigint, readonly CodeReferenceRecord[]>;
  readonly soleAreaIds?: ReadonlyMap<bigint, readonly bigint[]>;
  /** 학습 값이 있는 업체다. 주지 않으면 모든 공고가 값 없음이다. */
  readonly valuedParties?: readonly bigint[];
}) {
  const calls: Calls = { bySupplier: [], byOrganization: [], learned: [] };
  const businesses: RegisteredBusinessReader = {
    find: async () => options.lookup ?? { kind: "found", business: options.businesses?.[0] ?? linked(3n, 7701n) },
    list: async () => options.businesses ?? [linked(3n, 7701n)],
  };
  const facts = options.facts ?? [];
  const reader: AuctionLedgerReader = {
    activeRoundSummaryBuildId: async () => 601n,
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
    listPassPeriods: async () => options.passPeriods ?? [],
    listDesignationPeriods: async () => options.designations
      ?? (options.designatedSupplierPartyId === undefined
        ? []
        : [{ supplierPartyId: options.designatedSupplierPartyId, startsAt: Temporal.Instant.from("2025-01-01T00:00:00Z"), endsAt: null }]),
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
  const accounts: Pick<AccountLearnedFirmReader, "readForValues"> = {
    readForValues: async () => {
      const held = (options.businesses ?? [linked(3n, 7701n)]).map((business) => ({
        registeredBusinessId: business.registeredBusinessId,
        businessNumber: business.businessNumber,
        supplierPartyId: business.supplier.kind === "linked" ? business.supplier.supplierPartyId : null,
        holds: true,
      }));
      return { businesses: held, designation: null, learnedFirm: learnedFirmOf(held, options.designatedSupplierPartyId ?? null) };
    },
  };
  const snapshot = createUnitOfWork({ transaction: (work) => work({} as never) });
  const areaReads: number[] = [];
  const areas: BusinessAreaReader = {
    read: async () => {
      areaReads.push(1);
      return [...(options.businessAreas ?? new Map<bigint, readonly CodeReferenceRecord[]>())].map(([registeredBusinessId, list]) => ({
        registeredBusinessId,
        source: "past-bids" as const,
        areas: list,
        ...(options.soleAreaIds?.has(registeredBusinessId) ? { soleAreaIds: options.soleAreaIds.get(registeredBusinessId) } : {}),
      }));
    },
  };
  const useCase = new GetAuctionLedger(snapshot, businesses, reader, learned, accounts, fixedClock(NOW), areas);
  const run = (scope: AuctionLedgerScope) => Effect.runPromise(Effect.match(useCase.execute({ workspaceId: WORKSPACE, scope }), {
    onFailure: (left) => ({ _tag: "Left" as const, left }),
    onSuccess: (right) => ({ _tag: "Right" as const, right }),
  }));
  return { calls, run, areaReads };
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

  test("기관별 장부는 지난 12달을 이어진 사업장마다 한 줄씩 싣고, 학습 값은 이용권 안 값 받는 업체의 하한율 90 공고만 묻는다", async () => {
    // 스위치 없이 이용권만 있는 계정이다. 대표 사업장(7701)이 값 받는 업체이고, 집 안의 다른 사업장(7702)은 조율 값이라 밖이다.
    const pass: AccountPassPeriod = {
      startsAt: Temporal.Instant.from("2026-11-20T00:00:00Z"),
      endsAt: Temporal.Instant.from("2026-12-20T15:00:00Z"),
    };
    const { calls, run } = harness({
      businesses: [linked(3n, 7701n), linked(5n, 7702n), unobserved(6n)],
      facts: [
        fact(1n, 7701n),
        fact(2n, 7701n, { floorRate: bidRate(canonicalDecimal("88.000", 3)) }),
        fact(1n, 7702n, { ownBidCount: 0, ownLowestRate: null, ownLowestValidRate: null }),
      ],
      passPeriods: [pass],
    });
    const result = await run({ kind: "organization", organizationId: 41n, months: 12, withWinner: false });
    expect(calls.byOrganization).toEqual([{ organizationId: 41n, supplierPartyIds: [7701n, 7702n] }]);
    expect(calls.learned).toEqual([{ supplierPartyId: 7701n, auctionAttemptIds: [1n] }]);
    if (result._tag !== "Right") throw new Error("기관별 장부가 실패했다");
    expect(result.right.window).toEqual({ fromMonth: kstMonth("2026-01"), throughMonth: kstMonth("2026-12") });
    expect(result.right.learnedValueBuild?.buildId).toBe(712n);
    expect(result.right.rows.map((row) => [row.auctionAttemptId, row.registeredBusinessId, row.eatbid])).toEqual([
      [1n, 3n, { state: "none", reason: "not-computed" }],
      [2n, 3n, { state: "none", reason: "not-computed" }],
      [1n, 5n, { state: "none", reason: "outside-pass" }],
    ]);
  });

  test("운영자가 값 받는 업체를 정하면 그 업체가 안이고 대표 사업장은 밖이다", async () => {
    const { calls, run } = harness({
      businesses: [linked(3n, 7701n), linked(5n, 7702n)],
      facts: [fact(1n, 7701n), fact(1n, 7702n)],
      passPeriods: [{ startsAt: Temporal.Instant.from("2026-11-01T00:00:00Z"), endsAt: Temporal.Instant.from("2026-12-31T15:00:00Z") }],
      designatedSupplierPartyId: 7702n,
    });
    const result = await run({ kind: "organization", organizationId: 41n, months: 12, withWinner: false });
    if (result._tag !== "Right") throw new Error("기관별 장부가 실패했다");
    expect(calls.learned).toEqual([{ supplierPartyId: 7702n, auctionAttemptIds: [1n] }]);
    expect(result.right.rows.map((row) => [row.registeredBusinessId, row.eatbid])).toEqual([
      [3n, { state: "none", reason: "outside-pass" }],
      [5n, { state: "none", reason: "not-computed" }],
    ]);
  });

  test("값 받는 업체를 바꿔도 지난 달 장부는 그 달에 값을 받던 업체 기준이다(#628)", async () => {
    // 11월 공고 뒤, 12월 1일 KST에 운영자가 값 받는 업체를 첫 사업장(7701)에서 7702로 바꿨다. 지금 지정은 7702다.
    const { calls, run } = harness({
      businesses: [linked(3n, 7701n), linked(5n, 7702n)],
      facts: [fact(1n, 7701n), fact(1n, 7702n)],
      passPeriods: [{ startsAt: Temporal.Instant.from("2026-11-01T00:00:00Z"), endsAt: Temporal.Instant.from("2026-12-31T15:00:00Z") }],
      designations: [{ supplierPartyId: 7702n, startsAt: Temporal.Instant.from("2026-11-30T15:00:00Z"), endsAt: null }],
    });
    const result = await run({ kind: "organization", organizationId: 41n, months: 12, withWinner: false });
    if (result._tag !== "Right") throw new Error("기관별 장부가 실패했다");
    expect(calls.learned).toEqual([{ supplierPartyId: 7701n, auctionAttemptIds: [1n] }]);
    expect(result.right.rows.map((row) => [row.registeredBusinessId, row.eatbid])).toEqual([
      [3n, { state: "none", reason: "not-computed" }],
      [5n, { state: "none", reason: "outside-pass" }],
    ]);
  });

  test("이용권이 없으면 값 받는 업체도 밖이고, 취소·해지로 비운 이용권은 달과 겹쳐도 이용권이 아니다", async () => {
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
    const facts = [fact(1n, 7701n), fact(1n, 7702n, { ownBidCount: 0, ownLowestRate: null, ownLowestValidRate: null })];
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
  test("사업장 지역을 물으면 시도 전체 코드를 뺀 시군구로 공고마다 안·밖을 가리고, 묻지 않으면 지역을 읽지 않는다", async () => {
    const area = (codeValueId: bigint, code: string, label: string): CodeReferenceRecord => ({
      codeValueId, code, scheme: "eat:eligibility-area", label,
    });
    const gimhae = area(460n, "15653", "경남/김해시");
    const gyeongnam = area(189n, "15000", "경남/전체");
    const yangsan = area(85700n, "15659", "경남/양산시");
    const facts = [
      fact(1n, 7701n, { eligibilityAreas: [gimhae], sourceRosterSize: 44 }),
      fact(2n, 7701n, { eligibilityAreas: [gyeongnam], bidderCount: 0, sourceRosterSize: 14 }),
      fact(3n, 7701n, { eligibilityAreas: [gimhae, yangsan], sourceRosterSize: 90 }),
      fact(4n, 7701n, { eligibilityAreas: null, sourceRosterSize: 3 }),
    ];
    const businessAreas = new Map([[3n, [gyeongnam, gimhae]]]);
    const asked = harness({ facts, businessAreas });
    const result = await asked.run({
      kind: "organization", organizationId: 41n, months: 12, withWinner: false, withBusinessArea: true, withRosterSource: true,
    });
    if (result._tag !== "Right") throw new Error("장부가 실패했다");
    expect(result.right.businessAreas).toEqual([{ registeredBusinessId: 3n, areas: [gimhae] }]);
    expect(result.right.rows.map((row) => row.businessArea?.within)).toEqual([true, false, false, false]);
    expect(result.right.rows[3]?.businessArea?.eligibilityAreas).toBeNull();
    expect(result.right.rows[1]?.sourceRosterSize).toBe(14);

    const plain = harness({ facts, businessAreas });
    const without = await plain.run({ kind: "organization", organizationId: 41n, months: 12, withWinner: false });
    if (without._tag !== "Right") throw new Error("장부가 실패했다");
    expect(plain.areaReads).toEqual([]);
    expect(without.right.businessAreas).toBeUndefined();
    expect(without.right.rows[0]?.businessArea).toBeUndefined();
    expect(without.right.rows[0]?.sourceRosterSize).toBeUndefined();
  });

  test("여러 지역이 함께 붙은 공고에만 넣은 시군구는 내 시군구가 아니고 단독 지역 공고에 넣은 시군구만 남는다", async () => {
    const area = (codeValueId: bigint, code: string, label: string): CodeReferenceRecord => ({
      codeValueId, code, scheme: "eat:eligibility-area", label,
    });
    const gimhae = area(460n, "15653", "경남/김해시");
    const yangsan = area(85700n, "15659", "경남/양산시");
    const busan = area(2000n, "02000", "부산/전체");
    const { run } = harness({
      facts: [fact(1n, 7701n, { eligibilityAreas: [yangsan] }), fact(2n, 7701n, { eligibilityAreas: [gimhae] })],
      businessAreas: new Map([[3n, [busan, gimhae, yangsan]]]),
      soleAreaIds: new Map([[3n, [460n]]]),
    });
    const result = await run({ kind: "organization", organizationId: 41n, months: 12, withWinner: false, withBusinessArea: true });
    if (result._tag !== "Right") throw new Error("장부가 실패했다");
    expect(result.right.businessAreas).toEqual([{ registeredBusinessId: 3n, areas: [gimhae] }]);
    expect(result.right.rows.map((row) => row.businessArea?.within)).toEqual([false, true]);
  });

  test("단독 지역 공고에 넣은 시군구가 하나도 없으면 거르지 않고 넣은 시군구를 모두 쓴다", async () => {
    const area = (codeValueId: bigint, code: string, label: string): CodeReferenceRecord => ({
      codeValueId, code, scheme: "eat:eligibility-area", label,
    });
    const gwangsan = area(5101n, "05110", "광주/광산구");
    const nam = area(5102n, "05120", "광주/남구");
    const { run } = harness({
      facts: [fact(1n, 7701n, { eligibilityAreas: [gwangsan, nam] })],
      businessAreas: new Map([[3n, [gwangsan, nam]]]),
      soleAreaIds: new Map([[3n, []]]),
    });
    const result = await run({ kind: "organization", organizationId: 41n, months: 12, withWinner: false, withBusinessArea: true });
    if (result._tag !== "Right") throw new Error("장부가 실패했다");
    expect(result.right.businessAreas).toEqual([{ registeredBusinessId: 3n, areas: [gwangsan, nam] }]);
    expect(result.right.rows[0]?.businessArea?.within).toBe(true);
  });

  test("사업장 시군구가 하나도 없으면 안이라 말할 근거가 없어 모든 공고가 밖이고 머리의 빈 시군구로 가려낸다", async () => {
    const gyeongnam: CodeReferenceRecord = { codeValueId: 189n, code: "15000", scheme: "eat:eligibility-area", label: "경남/전체" };
    const { run } = harness({ facts: [fact(1n, 7701n, { eligibilityAreas: [gyeongnam] })], businessAreas: new Map([[3n, [gyeongnam]]]) });
    const result = await run({ kind: "organization", organizationId: 41n, months: 12, withWinner: false, withBusinessArea: true });
    if (result._tag !== "Right") throw new Error("장부가 실패했다");
    expect(result.right.businessAreas).toEqual([{ registeredBusinessId: 3n, areas: [] }]);
    expect(result.right.rows[0]?.businessArea).toEqual({ eligibilityAreas: [gyeongnam], within: false });
  });

  test("이용권 전 값은 그때 이 계정의 값 받는 업체 줄에만 싣고, 다른 계정이 받아 계산된 형제 사업장 값은 싣지 않는다(#615)", async () => {
    // 이 계정은 이용권이 없고 값 받는 업체는 첫 사업장(7701)이다. 형제 사업장 업체(7702)는 다른 계정이 값 받는 업체로 두어 학습 값이 있다.
    // 이 계정이 이용권을 가졌더라도 7702는 집 안 조율 값을 받았을 것이라, 그 학습 값은 이 계정의 "이용권 전" 값이 아니다.
    const { calls, run } = harness({
      businesses: [linked(3n, 7701n), linked(5n, 7702n)],
      facts: [fact(1n, 7701n), fact(1n, 7702n)],
      valuedParties: [7701n, 7702n],
      lookup: { kind: "found", business: linked(5n, 7702n) },
    });
    const result = await run(businessScope({ registeredBusinessId: 5n, withBeforePass: true }));
    if (result._tag !== "Right") throw new Error("장부가 실패했다");
    expect(calls.learned).toEqual([]);
    expect(result.right.rows.map((row) => [row.registeredBusinessId, row.eatbid, row.beforePass])).toEqual([
      [5n, { state: "none", reason: "outside-pass" }, null],
    ]);
    const own = await harness({
      businesses: [linked(3n, 7701n), linked(5n, 7702n)],
      facts: [fact(1n, 7701n), fact(1n, 7702n)],
      valuedParties: [7701n, 7702n],
    }).run(businessScope({ withBeforePass: true }));
    if (own._tag !== "Right") throw new Error("장부가 실패했다");
    expect(own.right.rows.map((row) => row.beforePass?.trainingThroughMonth)).toEqual([kstMonth("2026-08")]);
  });
});
