import { describe, expect, test } from "bun:test";
import { baseRelativeBidRate, bidRate, canonicalDecimal, krw, observedBidRate, Temporal } from "@eatbid/domain";

import { kstMonth } from "../domain/kst-month";
import type { AccountPassPeriod, AuctionLedgerFactRecord } from "./auction-ledger-reader";
import {
  baseRelativeOf,
  beforePassOf,
  belowFloorAmount,
  eatbidOf,
  insidePass,
  ledgerAmount,
  ledgerResultOf,
  ledgerRow,
  ledgerShareOf,
  roundOutcomeOf,
  roundWinnerOf,
  submittedValueOf,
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
    lowestValidAmount: null,
    ownBidCount: 2,
    ownLowestRate: rate("89.001"),
    ownLowestAmount: null,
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
    // 음수나 10,000% 이상인 사정률은 던지지 않고 값 없음이다. 하나가 던지면 그 회차가 든 응답 전체가 실패한다.
    for (const rate of ["-0.001", "10000.000"]) expect(baseRelativeOf(rate, money("990000.00"), money("1000000.00"))).toBeNull();
    expect(baseRelativeOf("9999.999", money("1000000.00"), money("1000000.00"))).toBe(baseRelativeBidRate(canonicalDecimal("9999.9990", 4)));
  });

  // 운영 attempt 6970195(국방부 적격심사, 2026-12-13 읽기 전용 조회): 기초금액 81,304,000원에 예정가격이 단가 14,509원으로 적혔다.
  test("예정가격이 단가로 적힌 단가 계약 공고(비 0.5 미만)는 하한·값을 기초금액 대비 %로 옮기지 않고 값 없음으로 둔다", () => {
    expect(baseRelativeOf("82.995", money("14509.00"), money("81304000.00"))).toBeNull();
    const row = ledgerRow(
      fact({
        baseAmount: money("81304000.00"),
        plannedAmount: money("14509.00"),
        floorRate: bidRate(canonicalDecimal("82.995", 3)),
        lowestValidRate: rate("86.120"),
        lowestValidAmount: null,
        ownLowestRate: rate("85.000"),
        ownLowestAmount: null,
        ownLowestValidRate: rate("85.000"),
      }),
      3n,
      { state: "none", reason: "not-computed" },
    );
    expect(row.floor).toBeNull();
    expect(row.outcome).toEqual({ state: "awarded", winning: null });
    expect(row.own?.value).toBeNull();
    // 하한 위·아래와 낙찰은 예정가격 축의 관측이라 그대로 가린다.
    expect(row.own?.belowFloor).toBe(false);
  });

  test("예정가격이 기초금액의 두 배를 넘는 공고(비 2 초과)도 값 없음으로 둔다", () => {
    expect(baseRelativeOf("88.000", money("2000000.01"), money("1000000.00"))).toBeNull();
  });

  test("비가 0.5배·2배 경계에 딱 걸린 공고는 mart와 같이 옮긴다", () => {
    expect(baseRelativeOf("90.000", money("500000.00"), money("1000000.00"))).toBe(baseRelativeBidRate(canonicalDecimal("45.0000", 4)));
    expect(baseRelativeOf("90.000", money("2000000.00"), money("1000000.00"))).toBe(baseRelativeBidRate(canonicalDecimal("180.0000", 4)));
    expect(baseRelativeOf("90.000", money("499999.99"), money("1000000.00"))).toBeNull();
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
      awardDecision: { supplierPartyId: 7702n, awardedRate: rate("90.500"), awardedAmount: null },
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
      awardDecision: { supplierPartyId: 7701n, awardedRate: rate("90.002"), awardedAmount: null },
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
    expect(ledgerRow(fact({ winnerParty: named }), 3n, none).winner).toEqual({ supplierPartyId: 7702n, label: "외부 업체" });
    expect(ledgerRow(fact({ winnerParty: { supplierPartyId: 7702n, label: null } }), 3n, none).winner)
      .toEqual({ supplierPartyId: 7702n, label: null });
    // 같은 값을 둘이 내 추첨을 관측하지 못한 공고다.
    expect(ledgerRow(fact({ winnerParty: null }), 3n, none).winner).toBeNull();
    // 하한 위 투찰이 없어 유찰이면 후보가 있어도 낙찰 업체가 없다.
    expect(ledgerRow(fact({ lowestValidRate: null, winnerParty: named }), 3n, none).winner).toBeNull();
  });
});

describe("명단에 적힌 금액으로 만드는 투찰 값", () => {
  /** 기초금액 1,000만 원, 예정가격 9,873,211원, 하한율 90%다. 하한은 8,885,889.9원이다. */
  const PLANNED = 9_873_211;
  const notice = { baseAmount: money("10000000.00"), plannedAmount: money(`${PLANNED}.00`) };
  /** eaT 투찰률이다. 예정가격 대비 %를 소수 셋째 자리에서 버린다. */
  const sourceRate = (amount: number) => rate((Math.floor((amount * 100_000) / PLANNED) / 1_000).toFixed(3));
  const none = { state: "none", reason: "not-computed" } as const;
  const wire = (value: ReturnType<typeof submittedValueOf>) => (value === null ? null : [value.rate as string, value.amount.amount as string]);

  test("명단에 금액이 있으면 그 금액 그대로이고 %도 개찰 전과 같은 금액 ÷ 기초금액이다", () => {
    const row = ledgerRow(fact({ ...notice, ownLowestRate: sourceRate(8_901_234), ownLowestAmount: money("8901234.00") }), 3n, none);
    expect(sourceRate(8_901_234)).toBe(rate("90.155"));
    expect(wire(row.own!.value)).toEqual(["89.0123", "8901234.00"]);
    expect(row.own!.value).toEqual(submittedValueOf(money("8901234.00"), notice.baseAmount));
  });

  test("명단에 금액이 없을 때만 투찰률에서 환산한다", () => {
    const row = ledgerRow(fact({ ...notice, ownLowestRate: sourceRate(8_901_234), ownLowestAmount: null }), 3n, none);
    // 90.155 × 9,873,211 ÷ 10,000,000 = 89.0119%, 올림(10,000,000 × 89.0119%) = 8,901,190원이다.
    expect(wire(row.own!.value)).toEqual(["89.0119", "8901190.00"]);
  });

  test("금액이 기초금액의 1,000배에 이르는 줄은 그 값만 모름이다", () => {
    // 공개 계약의 %는 정수부가 다섯 자리까지다. 넘는 값을 그대로 내면 그 공고가 든 응답 전체가 실패한다.
    expect(wire(submittedValueOf(money("9999999000.00"), notice.baseAmount))).toEqual(["99999.9900", "9999999000.00"]);
    const row = ledgerRow(fact({ ...notice, ownLowestRate: rate("90.155"), ownLowestAmount: money("10000000000.00") }), 3n, none);
    expect(row.own).toEqual({ value: null, belowFloor: false, won: false });
  });

  test("낙찰 값은 낙찰 결정이 가리키는 줄의 금액이고, 결정이 없으면 하한 위 최저 줄의 금액이다", () => {
    const winning = (overrides: Partial<AuctionLedgerFactRecord>) => {
      const outcome = roundOutcomeOf(fact({ ...notice, lowestValidRate: sourceRate(8_890_055), lowestValidAmount: money("8890055.00"), ...overrides }));
      return outcome.state === "awarded" ? wire(outcome.winning) : outcome.state;
    };
    const decision = { supplierPartyId: 7702n, awardedRate: sourceRate(8_905_678) };
    expect(winning({ awardDecision: { ...decision, awardedAmount: money("8905678.00") } })).toEqual(["89.0568", "8905678.00"]);
    // 결정이 있는데 그 줄의 금액만 없으면 하한 위 최저 줄의 금액을 빌리지 않는다.
    expect(winning({ awardDecision: { ...decision, awardedAmount: null } })).toEqual(["89.0564", "8905640.00"]);
    expect(winning({})).toEqual(["88.9006", "8890055.00"]);
    expect(winning({ lowestValidAmount: null })).toEqual(["88.9004", "8890040.00"]);
  });

  test("여러 번 넣은 업체의 값은 가장 낮은 줄의 금액이고, 낙찰은 하한 위 줄로 가린다", () => {
    const row = ledgerRow(fact({
      ...notice,
      lowestValidRate: sourceRate(8_890_055), lowestValidAmount: money("8890055.00"),
      ownBidCount: 2, ownLowestRate: sourceRate(8_880_000), ownLowestAmount: money("8880000.00"), ownLowestValidRate: sourceRate(8_890_055),
    }), 3n, none);
    expect(row.own).toMatchObject({ belowFloor: true, won: true, value: { amount: { amount: "8880000.00" } } });
  });

  test("하한에 딱 붙은 금액은 보이는 %가 하한과 같아도 하한 위아래가 갈린다", () => {
    const at = (amount: number) => {
      const row = ledgerRow(fact({ ...notice, ownLowestRate: sourceRate(amount), ownLowestAmount: money(`${amount}.00`) }), 3n, none);
      return [row.own!.value!.rate as string, row.floor!.rate as string, row.own!.belowFloor];
    };
    expect(at(8_885_890)).toEqual(["88.8589", "88.8589", false]);
    expect(at(8_885_889)).toEqual(["88.8589", "88.8589", true]);
  });

  test("예정가격이 단가이거나 모르는 공고는 금액이 있어도 기초금액 대비 %를 만들지 않는다", () => {
    for (const plannedAmount of [money("1200.00"), null]) {
      const row = ledgerRow(fact({
        baseAmount: notice.baseAmount, plannedAmount, ownLowestAmount: money("8901234.00"), lowestValidAmount: money("8890055.00"),
      }), 3n, none);
      expect(row.own?.value).toBeNull();
      expect(row.outcome).toEqual({ state: "awarded", winning: null });
    }
  });

  test("금액을 읽어도 승패와 하한 위아래는 달라지지 않는다", () => {
    for (let step = 0; step < 400; step += 1) {
      const own = 8_885_889 - 40 + step * 7;
      const lowest = 8_885_890 + (step * 131) % 2_000;
      const amounts = { ownLowestAmount: money(`${own}.00`), lowestValidAmount: money(`${lowest}.00`) };
      const record = fact({
        ...notice, ownLowestRate: sourceRate(own), lowestValidRate: sourceRate(lowest), validSupplierCount: 1 + step % 3,
        ownLowestValidRate: Number(sourceRate(own)) >= 90 ? sourceRate(own) : null,
        soloBid: ([null, "allowed", "not-allowed"] as const)[step % 3]!,
      });
      const [before, after] = [ledgerResultOf(record), ledgerResultOf({ ...record, ...amounts })];
      expect([after.outcome.state, after.own?.won, after.own?.belowFloor]).toEqual([before.outcome.state, before.own?.won, before.own?.belowFloor]);
      // 투찰률로 낸 판정이 원 금액으로 낸 판정과 같다. 명단 화면과 하루 그림이 서로 다른 쪽을 쓴다.
      expect(after.own?.belowFloor).toBe(belowFloorAmount(amounts.ownLowestAmount, record));
    }
  });
});

describe("업체 칸 없는 회차 낙찰 판정", () => {
  /** 업체 칸을 떼어 낸 회차 사실이다. 지도 낙찰 소식의 "안 넣은 공고"가 받는 모양이다(ADR 0106 결정 5). */
  function roundOnly(record: AuctionLedgerFactRecord): LedgerRoundOutcomeFacts {
    const { awardDecision, floorRate, rosterObserved, lowestValidRate, lowestValidAmount, validSupplierCount, soloBid, baseAmount, plannedAmount } = record;
    return { awardDecision, floorRate, rosterObserved, lowestValidRate, lowestValidAmount, validSupplierCount, soloBid, baseAmount, plannedAmount };
  }

  test("업체 칸 없이도 장부 줄과 같은 결과를 낸다 — 관측 결정·하한 위 최저·단독입찰·명단 미관측·예정가격 모름", () => {
    const none = { state: "none", reason: "not-computed" } as const;
    const cases: readonly Partial<AuctionLedgerFactRecord>[] = [
      {},
      { awardDecision: { supplierPartyId: 7702n, awardedRate: rate("90.500"), awardedAmount: null } },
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
    expect(roundWinnerOf({ winnerParty: named }, awarded)).toEqual({ supplierPartyId: 7702n, label: "외부 업체" });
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
  /** 개찰 시각이다. 장부 줄이 찍힌 시각이며 이용권 기간을 이 시각의 KST 달로 가린다. */
  const at = (instant: string) => Temporal.Instant.from(instant);
  const september = at("2026-09-15T03:00:00Z");

  test("이용권은 개찰 KST 달 단위라 그 달 어느 순간이라도 이용권이 있었으면 안이다", () => {
    // KST 2026-09-30 23:00에 시작했다 — 9월 공고 전부가 이용권 안이다.
    expect(insidePass([pass("2026-09-30T14:00:00Z", "2026-10-31T15:00:00Z")], september)).toBe(true);
    // KST 10-01 0시에 시작했으면 9월은 밖이다.
    expect(insidePass([pass("2026-09-30T15:00:00Z", "2026-10-31T15:00:00Z")], september)).toBe(false);
    // KST 9-01 0시에 끝났으면(반열림) 9월은 밖이다.
    expect(insidePass([pass("2026-08-01T00:00:00Z", "2026-08-31T15:00:00Z")], september)).toBe(false);
    // 해지로 비운 줄(시작 = 끝)은 아무 시각도 품지 않는다.
    expect(insidePass([pass("2026-09-10T00:00:00Z", "2026-09-10T00:00:00Z")], september)).toBe(false);
  });

  test("장부 몫은 이용권 기간만으로 가른다 — 계정이 등록한 사업장은 모두 같은 몫이다(#827)", () => {
    expect(ledgerShareOf([open], september)).toBe("inside-pass");
    expect(ledgerShareOf([open], at("2026-07-15T03:00:00Z"))).toBe("before-pass");
    expect(ledgerShareOf([], september)).toBe("before-pass");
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

  test("이용권 안이거나 값이 없거나 학습 기간이 개찰 달에 닿은 모형이면 이용권 전 값을 내지 않는다", () => {
    expect(beforePassOf(fact(), "inside-pass", learned(9956))).toBeNull();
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
