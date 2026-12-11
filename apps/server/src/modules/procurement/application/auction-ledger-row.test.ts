import { describe, expect, test } from "bun:test";
import { baseRelativeBidRate, bidRate, canonicalDecimal, krw, observedBidRate, Temporal } from "@eatbid/domain";

import { kstMonth } from "../domain/kst-month";
import type { LedgerAccountFirms } from "../domain/learned-firm-history";
import type { AccountPassPeriod, AuctionLedgerFactRecord } from "./auction-ledger-reader";
import {
  baseRelativeOf,
  beforePassOf,
  eatbidOf,
  insidePass,
  ledgerAmount,
  ledgerRow,
  roundOutcomeOf,
  roundWinnerOf,
  type LedgerRoundOutcomeFacts,
} from "./auction-ledger-row";
import type { LearnedPickLookup } from "./learned-pick-reader";

const money = (amount: string) => krw(canonicalDecimal(amount, 2));
const rate = (value: string) => observedBidRate(value);

function fact(overrides: Partial<AuctionLedgerFactRecord> = {}): AuctionLedgerFactRecord {
  return {
    auctionAttemptId: 8101n,
    supplierPartyId: 7701n,
    // KST 2026-09-05 14:00
    openedAt: Temporal.Instant.from("2026-09-05T05:00:00Z"),
    organizationId: 41n,
    organizationLabel: "남산초",
    displayBidNo: null,
    title: "농산물 구매",
    baseAmount: money("1000000.00"),
    plannedAmount: money("990000.00"),
    floorRate: bidRate(canonicalDecimal("90.000", 3)),
    rosterObserved: true,
    bidderCount: 3,
    lowestValidRate: rate("90.002"),
    ownBidCount: 2,
    ownLowestRate: rate("89.001"),
    ownLowestValidRate: null,
    validSupplierCount: 2,
    soloBid: "not-allowed",
    awardDecision: null,
    ...overrides,
  };
}

const learned = (multipleTenThousandths: number): LearnedPickLookup => ({
  kind: "value",
  multipleTenThousandths,
  memoryRounds: 412,
  model: {
    modelBuildId: 701n,
    sha256: "207040fa141238a4f7268fe56968eb205c799bd18b71ff34169713e15f1a00c2",
    trainedBy: "research-freeze",
    codeVersion: "learned-pick-1",
    openedMonth: kstMonth("2026-09"),
    trainingFromMonth: kstMonth("2023-08"),
    trainingThroughMonth: kstMonth("2026-07"),
    validationMonth: kstMonth("2026-08"),
    validationRatioToB0: canonicalDecimal("1.047613", 6),
  },
});

describe("공고 장부 값 환산", () => {
  test("원 금액은 기초금액 대비 %에서 올림 한 식으로만 만든다", () => {
    // 8,255,500 × 89.685% = 7,403,945.175 → 7,403,946원
    expect(ledgerAmount(money("8255500.00"), baseRelativeBidRate(canonicalDecimal("89.6850", 4))).amount).toBe<string>("7403946.00");
    // 나누어떨어지면 올리지 않는다.
    expect(ledgerAmount(money("1000000.00"), baseRelativeBidRate(canonicalDecimal("89.6000", 4))).amount).toBe<string>("896000.00");
  });

  test("투찰률은 예정가격 ÷ 기초금액을 곱해 기초금액 대비 % 소수 넷째로 반올림한다", () => {
    // 89.001 × 990,000 / 1,000,000 = 88.11099
    expect(baseRelativeOf("89.001", money("990000.00"), money("1000000.00"))).toBe(baseRelativeBidRate(canonicalDecimal("88.1110", 4)));
    expect(baseRelativeOf("90.000", money("990000.00"), money("0.00"))).toBeNull();
  });
});

describe("공고 장부 한 줄 판정", () => {
  test("낙찰은 하한 위 최저이고 하한 아래 투찰은 하한미달이며 낙찰이 아니다", () => {
    const row = ledgerRow(fact(), 3n, { state: "none", reason: "not-computed" });
    expect(row.floor).toEqual({ rate: baseRelativeBidRate(canonicalDecimal("89.1000", 4)), amount: money("891000.00") });
    expect(row.outcome).toEqual({
      state: "awarded",
      winning: { rate: baseRelativeBidRate(canonicalDecimal("89.1020", 4)), amount: money("891020.00") },
    });
    expect(row.own).toEqual({
      value: { rate: baseRelativeBidRate(canonicalDecimal("88.1110", 4)), amount: money("881110.00") },
      belowFloor: true,
      won: false,
    });
    expect(row.openedMonth).toBe(kstMonth("2026-09"));
  });

  test("한 업체가 두 줄을 냈으면 넣은 값은 낮은 줄이지만 낙찰은 하한 위 줄로 가린다", () => {
    const row = ledgerRow(fact({ ownLowestValidRate: rate("90.002") }), 3n, { state: "none", reason: "not-computed" });
    expect(row.own?.belowFloor).toBe(true);
    expect(row.own?.won).toBe(true);
  });

  test("하한 위 투찰이 없으면 유찰이고, 하한율이나 명단을 모르면 유찰로 세지 않고 판정 불가다", () => {
    const eatbid = { state: "none", reason: "not-computed" } as const;
    expect(ledgerRow(fact({ lowestValidRate: null }), 3n, eatbid).outcome).toEqual({ state: "failed" });
    expect(ledgerRow(fact({ floorRate: null, lowestValidRate: null }), 3n, eatbid).outcome).toEqual({ state: "undetermined" });
    expect(ledgerRow(fact({ rosterObserved: false, bidderCount: 0, lowestValidRate: null }), 3n, eatbid).outcome)
      .toEqual({ state: "undetermined" });
    const unknownFloor = ledgerRow(fact({ floorRate: null }), 3n, eatbid);
    expect(unknownFloor.own?.belowFloor).toBeNull();
    expect(unknownFloor.floor).toBeNull();
  });

  test("하한 위가 한 곳뿐이면 단독입찰 허용안함은 유찰, 허용함은 낙찰, 모르면 판정 불가다", () => {
    const eatbid = { state: "none", reason: "not-computed" } as const;
    const solo = (soloBid: AuctionLedgerFactRecord["soloBid"]) => ledgerRow(
      fact({ validSupplierCount: 1, ownLowestValidRate: rate("90.002"), soloBid }),
      3n,
      eatbid,
    );
    expect(solo("not-allowed").outcome).toEqual({ state: "failed" });
    // 유찰이면 혼자 하한 위였던 내 값도 낙찰이 아니다.
    expect(solo("not-allowed").own?.won).toBe(false);
    expect(solo("allowed").outcome.state).toBe("awarded");
    expect(solo("allowed").own?.won).toBe(true);
    expect(solo(null).outcome).toEqual({ state: "undetermined" });
    expect(solo(null).own?.won).toBe(false);
  });

  test("eaT 낙찰 결정이 관측돼 있으면 하한 위 최저 계산보다 그 결정이 결과이고 낙찰 업체도 그 결정으로 가린다", () => {
    const eatbid = { state: "none", reason: "not-computed" } as const;
    // 하한 위 최저는 내 업체(90.002)지만 eaT는 다른 업체의 90.500을 낙찰로 냈다.
    const decided = ledgerRow(fact({
      ownLowestValidRate: rate("90.002"),
      awardDecision: { supplierPartyId: 7702n, awardedRate: rate("90.500") },
    }), 3n, eatbid);
    expect(decided.outcome).toEqual({
      state: "awarded",
      // 90.500 × 0.99 = 89.595%
      winning: { rate: baseRelativeBidRate(canonicalDecimal("89.5950", 4)), amount: money("895950.00") },
    });
    expect(decided.own?.won).toBe(false);
    // 단독입찰 허용안함·하한 위 한 곳이어도 eaT가 낙찰로 냈으면 낙찰이다.
    const soloAwarded = ledgerRow(fact({
      validSupplierCount: 1,
      ownLowestValidRate: rate("90.002"),
      awardDecision: { supplierPartyId: 7701n, awardedRate: rate("90.002") },
    }), 3n, eatbid);
    expect(soloAwarded.outcome.state).toBe("awarded");
    expect(soloAwarded.own?.won).toBe(true);
  });

  test("예정가격을 모르면 판정은 하되 기초금액 대비 %와 금액은 싣지 않는다", () => {
    const row = ledgerRow(fact({ plannedAmount: null }), 3n, { state: "none", reason: "not-computed" });
    expect(row.floor).toBeNull();
    expect(row.outcome).toEqual({ state: "awarded", winning: null });
    expect(row.own).toEqual({ value: null, belowFloor: true, won: false });
  });

  test("넣지 않은 공고는 내 값이 null이다", () => {
    expect(ledgerRow(fact({ ownBidCount: 0, ownLowestRate: null }), 3n, { state: "none", reason: "outside-pass" }).own).toBeNull();
  });

  test("낙찰 업체는 물었을 때만 싣고 결과가 낙찰일 때만 이름을 내며 누가 땄는지 모르면 null이다", () => {
    const none = { state: "none", reason: "not-computed" } as const;
    expect("winner" in ledgerRow(fact(), 3n, none)).toBe(false);
    const named = { supplierPartyId: 7702n, label: "외부 업체" };
    expect(ledgerRow(fact({ winnerParty: named }), 3n, none).winner).toEqual({ label: "외부 업체" });
    expect(ledgerRow(fact({ winnerParty: { supplierPartyId: 7702n, label: null } }), 3n, none).winner).toEqual({ label: null });
    // 같은 값을 둘이 내 추첨을 관측하지 못한 공고다.
    expect(ledgerRow(fact({ winnerParty: null }), 3n, none).winner).toBeNull();
    // 하한 위 투찰이 없어 유찰이면 후보가 있어도 낙찰 업체가 없다.
    expect(ledgerRow(fact({ lowestValidRate: null, winnerParty: named }), 3n, none).winner).toBeNull();
  });
});

describe("업체 칸 없는 회차 낙찰 판정", () => {
  /** 업체 칸을 떼어 낸 회차 사실이다. 지도 낙찰 소식의 "안 넣은 공고"가 받는 모양이다(ADR 0106 결정 5). */
  function roundOnly(record: AuctionLedgerFactRecord): LedgerRoundOutcomeFacts {
    const { awardDecision, floorRate, rosterObserved, lowestValidRate, validSupplierCount, soloBid, baseAmount, plannedAmount } = record;
    return { awardDecision, floorRate, rosterObserved, lowestValidRate, validSupplierCount, soloBid, baseAmount, plannedAmount };
  }

  test("업체 칸 없이도 장부 줄과 같은 결과를 낸다 — 관측 결정·하한 위 최저·단독입찰·명단 미관측·예정가격 모름", () => {
    const none = { state: "none", reason: "not-computed" } as const;
    const cases: readonly Partial<AuctionLedgerFactRecord>[] = [
      {},
      { awardDecision: { supplierPartyId: 7702n, awardedRate: rate("90.500") } },
      { lowestValidRate: null },
      { floorRate: null },
      { rosterObserved: false, bidderCount: 0, lowestValidRate: null },
      { validSupplierCount: 1, soloBid: "not-allowed" },
      { validSupplierCount: 1, soloBid: "allowed" },
      { validSupplierCount: 1, soloBid: null },
      { plannedAmount: null },
    ];
    for (const overrides of cases) {
      const record = fact(overrides);
      expect(roundOutcomeOf(roundOnly(record))).toEqual(ledgerRow(record, 3n, none).outcome);
    }
  });

  test("낙찰 업체는 결과가 낙찰일 때만 내고, 후보를 묻지 않았으면 없음이다", () => {
    const named = { supplierPartyId: 7702n, label: "외부 업체" };
    const awarded = roundOutcomeOf(roundOnly(fact()));
    expect(roundWinnerOf({ winnerParty: named }, awarded)).toEqual({ label: "외부 업체" });
    expect(roundWinnerOf({ winnerParty: null }, awarded)).toBeNull();
    expect(roundWinnerOf({}, awarded)).toBeUndefined();
    expect(roundWinnerOf({ winnerParty: named }, { state: "failed" })).toBeNull();
  });
});

describe("eatbid 값과 이용권", () => {
  const pass = (startsAt: string, endsAt: string): AccountPassPeriod => ({
    startsAt: Temporal.Instant.from(startsAt),
    endsAt: Temporal.Instant.from(endsAt),
  });
  const open = pass("2026-08-01T00:00:00Z", "2027-01-01T00:00:00Z");
  /** 지정 이력이 없는 계정이다. 업체로 이어진 첫 사업장이 값 받는 업체다. */
  const firms = (...supplierPartyIds: bigint[]): LedgerAccountFirms => ({
    businesses: supplierPartyIds.map((supplierPartyId, index) => ({ registeredBusinessId: BigInt(index + 1), supplierPartyId, holds: true })),
    designations: [],
  });
  const only = firms(7701n);

  /** 개찰 시각이다. 장부 줄이 찍힌 시각이며 값 받는 업체를 이 시각으로 가린다. */
  const at = (instant: string) => Temporal.Instant.from(instant);
  const september = at("2026-09-15T03:00:00Z");

  test("이용권은 개찰 KST 달 단위라 그 달 어느 순간이라도 이용권이 있었으면 안이다", () => {
    // KST 2026-09-30 23:00에 시작했다 — 9월 공고 전부가 이용권 안이다.
    expect(insidePass([pass("2026-09-30T14:00:00Z", "2026-10-31T15:00:00Z")], only, 7701n, september)).toBe(true);
    // KST 10-01 0시에 시작했으면 9월은 밖이다.
    expect(insidePass([pass("2026-09-30T15:00:00Z", "2026-10-31T15:00:00Z")], only, 7701n, september)).toBe(false);
    // KST 9-01 0시에 끝났으면(반열림) 9월은 밖이다.
    expect(insidePass([pass("2026-08-01T00:00:00Z", "2026-08-31T15:00:00Z")], only, 7701n, september)).toBe(false);
    // 해지로 비운 줄(시작 = 끝)은 아무 시각도 품지 않는다.
    expect(insidePass([pass("2026-09-10T00:00:00Z", "2026-09-10T00:00:00Z")], only, 7701n, september)).toBe(false);
  });

  test("이용권 안이어도 계정의 값 받는 업체가 아니면 밖이다 — 옛 스위치 줄은 보지 않는다", () => {
    expect(insidePass([open], firms(7701n, 7702n), 7701n, september)).toBe(true);
    // 집 안의 나머지 사업장은 조율 값을 받으므로 학습 값 성적에 들지 않는다.
    expect(insidePass([open], firms(7701n, 7702n), 7702n, september)).toBe(false);
    // 업체로 이어진 사업장이 없는 계정은 값 받는 업체가 없다.
    expect(insidePass([open], firms(), 7701n, september)).toBe(false);
  });

  test("달 중간에 지정을 바꾸면 그 달 공고도 개찰 시각의 지정으로 갈리고, 지정 도입 전 줄은 첫 대조 사업장이다(#628)", () => {
    // 첫 사업장은 7701(청솔), 운영자가 KST 2026-10-15 0시에 7702(오뚜기)로 지정했고 지금도 열려 있다.
    const changed: LedgerAccountFirms = {
      ...firms(7701n, 7702n),
      designations: [{ supplierPartyId: 7702n, startsAt: at("2026-10-14T15:00:00Z"), endsAt: null }],
    };
    // 지정 이력이 시작되기 전(지정 도입 전) 줄은 그때 규칙대로 첫 대조 사업장의 업체가 값 받는 업체다.
    expect(insidePass([open], changed, 7701n, september)).toBe(true);
    expect(insidePass([open], changed, 7702n, september)).toBe(false);
    // 같은 10월이라도 바꾸기 전(KST 10-10) 개찰은 7701, 바꾼 뒤(KST 10-20) 개찰은 7702가 안이다.
    const beforeChange = at("2026-10-10T03:00:00Z");
    const afterChange = at("2026-10-20T03:00:00Z");
    expect(insidePass([open], changed, 7701n, beforeChange)).toBe(true);
    expect(insidePass([open], changed, 7702n, beforeChange)).toBe(false);
    expect(insidePass([open], changed, 7701n, afterChange)).toBe(false);
    expect(insidePass([open], changed, 7702n, afterChange)).toBe(true);
    // 바꾼 시각과 같은 시각의 개찰은 새 지정을 따른다(반열림 `[designated_at, ended_at)`).
    expect(insidePass([open], changed, 7702n, at("2026-10-14T15:00:00Z"))).toBe(true);
  });

  test("지정을 닫으면 그 뒤 줄은 첫 대조 사업장으로 돌아가고, 계정에 없는 업체를 가리킨 지정은 첫 사업장으로 물러선다", () => {
    // KST 9-10~10-10에만 7702를 지정했다가 닫았다.
    const closed: LedgerAccountFirms = {
      ...firms(7701n, 7702n),
      designations: [{ supplierPartyId: 7702n, startsAt: at("2026-09-09T15:00:00Z"), endsAt: at("2026-10-09T15:00:00Z") }],
    };
    expect(insidePass([open], closed, 7702n, at("2026-10-05T03:00:00Z"))).toBe(true);
    expect(insidePass([open], closed, 7702n, at("2026-10-09T15:00:00Z"))).toBe(false);
    expect(insidePass([open], closed, 7701n, at("2026-10-09T15:00:00Z"))).toBe(true);
    // 계정 사업장에 없는 업체를 가리키는 지정은 값 판정과 같이 첫 사업장으로 물러선다.
    const foreign: LedgerAccountFirms = {
      ...firms(7701n),
      designations: [{ supplierPartyId: 9999n, startsAt: at("2026-01-01T00:00:00Z"), endsAt: null }],
    };
    expect(insidePass([open], foreign, 7701n, september)).toBe(true);
  });

  test("이용권이 끝난 뒤 바꾼 지정은 같은 달 줄을 바꾸지 않는다 — 그 달의 이용권 기간 안 시각으로 본다", () => {
    // 이용권이 KST 10-05 0시에 끝났고 운영자가 10-15에 7702로 지정했다. 10-20 개찰 줄도 이용권 기간에 값을 받던 7701만 안이다.
    const ended = pass("2026-08-01T00:00:00Z", "2026-10-04T15:00:00Z");
    const later: LedgerAccountFirms = {
      ...firms(7701n, 7702n),
      designations: [{ supplierPartyId: 7702n, startsAt: at("2026-10-14T15:00:00Z"), endsAt: null }],
    };
    expect(insidePass([ended], later, 7701n, at("2026-10-20T03:00:00Z"))).toBe(true);
    expect(insidePass([ended], later, 7702n, at("2026-10-20T03:00:00Z"))).toBe(false);
    // 이용권이 KST 10-15에 시작했고 그 전 10-10에 7702로 지정했다가 10-12에 닫았다. 10-01 개찰 줄은 이용권 시작 시각의 7701이다.
    const started = pass("2026-10-14T15:00:00Z", "2027-01-01T00:00:00Z");
    const early: LedgerAccountFirms = {
      ...firms(7701n, 7702n),
      designations: [{ supplierPartyId: 7702n, startsAt: at("2026-10-09T15:00:00Z"), endsAt: at("2026-10-11T15:00:00Z") }],
    };
    expect(insidePass([started], early, 7701n, at("2026-10-01T03:00:00Z"))).toBe(true);
    expect(insidePass([started], early, 7702n, at("2026-10-01T03:00:00Z"))).toBe(false);
  });

  test("이용권 밖이면 값이 있어도 이용권 밖이고, 안이면 하한율 90의 학습 값만 내며 나머지는 계산 안 됨이다", () => {
    expect(eatbidOf(fact(), false, learned(9956))).toEqual({ state: "none", reason: "outside-pass" });
    expect(eatbidOf(fact(), true, learned(9956))).toEqual({
      state: "value",
      // 90.000 × 0.9956 = 89.604%, 1,000,000 × 89.604% = 896,040원
      value: { rate: baseRelativeBidRate(canonicalDecimal("89.6040", 4)), amount: money("896040.00") },
      modelVersion: "207040fa1412",
    });
    expect(eatbidOf(fact({ floorRate: bidRate(canonicalDecimal("88.000", 3)) }), true, learned(9956)))
      .toEqual({ state: "none", reason: "not-computed" });
    expect(eatbidOf(fact(), true, { kind: "auction-inputs-changed" })).toEqual({ state: "none", reason: "not-computed" });
    expect(eatbidOf(fact(), true, undefined)).toEqual({ state: "none", reason: "not-computed" });
  });

  test("이용권 밖 공고에 개찰 달보다 먼저 학습한 모형의 값이 있으면 이용권 전 값으로 근거와 함께 낸다", () => {
    expect(beforePassOf(fact(), "before-pass", learned(9956))).toEqual({
      value: { rate: baseRelativeBidRate(canonicalDecimal("89.6040", 4)), amount: money("896040.00") },
      modelVersion: "207040fa1412",
      trainingFromMonth: kstMonth("2023-08"),
      trainingThroughMonth: kstMonth("2026-07"),
    });
  });

  test("이용권 안이거나 값 받는 업체가 아니었거나 값이 없거나 학습 기간이 개찰 달에 닿은 모형이면 이용권 전 값을 내지 않는다", () => {
    expect(beforePassOf(fact(), "inside-pass", learned(9956))).toBeNull();
    // 이 계정의 값 받는 업체가 아니었을 줄(형제 사업장)은 다른 계정 몫 학습 값이 있어도 내지 않는다(#615).
    expect(beforePassOf(fact(), "elsewhere", learned(9956))).toBeNull();
    expect(beforePassOf(fact(), "before-pass", undefined)).toBeNull();
    expect(beforePassOf(fact(), "before-pass", { kind: "auction-inputs-changed" })).toBeNull();
    expect(beforePassOf(fact({ floorRate: bidRate(canonicalDecimal("88.000", 3)) }), "before-pass", learned(9956))).toBeNull();
    const touching = learned(9956);
    if (touching.kind !== "value") throw new Error("값 lookup이어야 한다");
    // 개찰 달(2026-09)까지 학습한 모형은 결과를 본 뒤의 값이다.
    expect(beforePassOf(fact(), "before-pass", { ...touching, model: { ...touching.model, trainingThroughMonth: kstMonth("2026-09") } }))
      .toBeNull();
  });

  test("이용권 전 값은 물었을 때만 줄에 싣는다", () => {
    const outside = eatbidOf(fact(), false, learned(9956));
    expect("beforePass" in ledgerRow(fact(), 3n, outside)).toBe(false);
    expect(ledgerRow(fact(), 3n, outside, null).beforePass).toBeNull();
    expect(ledgerRow(fact(), 3n, outside, beforePassOf(fact(), "before-pass", learned(9956))).beforePass?.modelVersion).toBe("207040fa1412");
  });
});
