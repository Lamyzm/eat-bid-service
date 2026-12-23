import { describe, expect, test } from "bun:test";
import { bidRate, canonicalDecimal, fixedClock, krw, observedBidRate, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import { createUnitOfWork } from "../../../../platform/database/unit-of-work";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { GetOpeningDay } from "./get-opening-day";
import type { OpeningDayReader, OpeningDayRoundRecord } from "./opening-day-reader";
import { OpeningDayNotOnCalendar } from "./opening-day-window";
import { submittedAmountDeltas } from "./submitted-amount-deltas";

const won = (amount: string) => krw(canonicalDecimal(amount, 2));
const OPENING = Temporal.Instant.from("2026-02-24T02:00:00Z");
const at = (minutes: number) => OPENING.add({ minutes });

/** 명단과 낙찰까지 모두 관측한 공고다. 시험마다 다른 칸만 바꾼다. */
const round = (overrides: Partial<OpeningDayRoundRecord> = {}): OpeningDayRoundRecord => ({
  auctionAttemptId: 81n,
  auctionRevisionId: 91n,
  scheduledOpeningAt: OPENING,
  organizationId: 71n,
  organizationLabel: "가온중학교",
  displayBidNo: "20260224001-00",
  title: "3월 식재료 구매",
  itemLabel: "농산물",
  sidoCodeValueId: 31n,
  sigunguCodeValueId: 32n,
  baseAmount: won("10000000.00"),
  plannedAmount: won("9980000.00"),
  floorRate: bidRate(canonicalDecimal("90.000", 3)),
  rosterObserved: true,
  sourceFailed: false,
  bidderCount: 3,
  submittedAmountDeltas: submittedAmountDeltas("8970000,20000,55000"),
  belowFloorCount: 1,
  lowestValidRate: observedBidRate("90.080"),
  validSupplierCount: 2,
  soloBid: "not-allowed",
  awardDecision: { supplierPartyId: 7702n, awardedRate: observedBidRate("90.080") },
  award: { supplierPartyId: 7702n, name: "업체 나", submittedAmount: won("8990000.00") },
  ...overrides,
});

/** 원천 낙찰 결정이 없는 공고다. */
const undecided = (overrides: Partial<OpeningDayRoundRecord> = {}) => round({ awardDecision: null, award: null, ...overrides });

function harness(rounds: readonly OpeningDayRoundRecord[], now: Temporal.Instant, options: { readonly fail?: boolean } = {}) {
  const asked: Parameters<OpeningDayReader["find"]>[1][] = [];
  const reader: OpeningDayReader = {
    find: async (_snapshot, input) => {
      asked.push(input);
      if (options.fail === true) throw new Error("connection refused");
      return { lineage: null, sidos: [], unknownRegionCount: 0, rounds, regions: [] };
    },
  };
  const useCase = new GetOpeningDay(createUnitOfWork({ transaction: (work) => work({} as never) }), reader, fixedClock(now));
  const run = (day = "2026-02-24", sidoCodeValueId: bigint | null = null) => Effect.runPromise(useCase.execute({ day, sidoCodeValueId }));
  return { asked, run };
}

const only = async (record: OpeningDayRoundRecord, now: Temporal.Instant) => (await harness([record], now).run()).auctions[0]!;

/** 명단이 공개돼야 알 수 있는 값이다. 자료에 이미 있어도 공개 전 줄에서는 어느 칸에도 나오면 안 된다. */
const SECRET_KEYS = ["plannedAmount", "floor", "bidderCount", "submittedAmountDeltas", "belowFloorCount", "award", "result", "awardDecision", "lowestValidRate", "validSupplierCount"];

describe("개찰 하루의 공개 전 공고", () => {
  test("개찰 예정 전이면 자료에 명단과 낙찰이 이미 있어도 scheduled이고 금액·업체 수·낙찰 칸이 없다", async () => {
    const auction = await only(round(), at(-1));
    expect(auction.state).toBe("scheduled");
    for (const key of SECRET_KEYS) expect(Object.keys(auction)).not.toContain(key);
  });

  test("개찰 예정 시각부터 20분이 지나기 전까지는 roster-pending이고 금액·업체 수·낙찰 칸이 없다", async () => {
    for (const minutes of [0, 19]) {
      const auction = await only(round(), at(minutes));
      expect(auction.state).toBe("roster-pending");
      for (const key of SECRET_KEYS) expect(Object.keys(auction)).not.toContain(key);
    }
  });

  test("원천이 개찰 전에 유찰로 적은 공고도 20분이 지나기 전에는 유찰이라 말하지 않는다", async () => {
    expect((await only(undecided({ sourceFailed: true }), at(-1))).state).toBe("scheduled");
    expect((await only(undecided({ sourceFailed: true }), at(5))).state).toBe("roster-pending");
  });

  test("개찰 예정 + 20분이면 낙찰과 넣은 금액을 낸다", async () => {
    const auction = await only(round(), at(20));
    if (auction.state !== "awarded") throw new Error("낙찰이어야 한다");
    expect(auction.award).toEqual({ supplierPartyId: 7702n, name: "업체 나", submittedAmount: won("8990000.00") });
    expect(auction.result.submittedAmountDeltas).toBe(submittedAmountDeltas("8970000,20000,55000"));
    expect(auction.result.belowFloorCount).toBe(1);
    expect(auction.result.bidderCount).toBe(3);
  });
});

describe("개찰 하루의 결과 상태", () => {
  test("명단이 공개될 때가 지났어도 받지 못했으면 roster-pending이고 0곳이라 말하지 않는다", async () => {
    const auction = await only(undecided({ rosterObserved: false, bidderCount: 0, submittedAmountDeltas: submittedAmountDeltas(""), belowFloorCount: null, lowestValidRate: null, validSupplierCount: 0 }), at(60));
    expect(auction.state).toBe("roster-pending");
    expect(Object.keys(auction)).not.toContain("result");
  });

  test("원천 상태가 유찰이면 명단을 받지 못했어도 failed이고 업체 수는 0이 아니라 모름이다", async () => {
    const auction = await only(undecided({ sourceFailed: true, rosterObserved: false, bidderCount: 0, plannedAmount: null, submittedAmountDeltas: submittedAmountDeltas(""), belowFloorCount: null, lowestValidRate: null, validSupplierCount: 0 }), at(60));
    if (auction.state !== "failed") throw new Error("유찰이어야 한다");
    expect(auction.result).toEqual({ plannedAmount: null, floor: null, bidderCount: null, submittedAmountDeltas: submittedAmountDeltas(""), belowFloorCount: null });
  });

  test("혼자 넣은 공고는 단독입찰 허용안함이면 failed이고 업체 수 1을 그대로 낸다", async () => {
    const auction = await only(undecided({ bidderCount: 1, validSupplierCount: 1, submittedAmountDeltas: submittedAmountDeltas("9000000"), belowFloorCount: 0 }), at(60));
    if (auction.state !== "failed") throw new Error("유찰이어야 한다");
    expect(auction.result.bidderCount).toBe(1);
    expect(auction.result.submittedAmountDeltas).toBe(submittedAmountDeltas("9000000"));
  });

  test("원천 낙찰 결정이 없으면 하한 위 최저가 있어도 낙찰로 세지 않고 unknown이다", async () => {
    const auction = await only(undecided(), at(60));
    expect(auction.state).toBe("unknown");
    expect(Object.keys(auction)).not.toContain("award");
  });

  test("예정가격을 모르거나 단가로 적힌 공고는 하한과 하한미달 수를 모른다고 낸다", async () => {
    for (const plannedAmount of [null, won("1250.00")]) {
      const auction = await only(round({ plannedAmount }), at(60));
      if (auction.state !== "awarded") throw new Error("낙찰이어야 한다");
      expect(auction.result.floor).toBeNull();
      expect(auction.result.belowFloorCount).toBeNull();
    }
  });

  test("하한은 장부와 같은 셈이다", async () => {
    const auction = await only(round(), at(60));
    if (auction.state !== "awarded") throw new Error("낙찰이어야 한다");
    // 90.000 × 9,980,000 ÷ 10,000,000 = 89.8200%, 올림(10,000,000 × 89.8200 / 100) = 8,982,000원.
    expect(auction.result.floor).toEqual({ rate: expect.stringMatching(/^89\.8200$/), amount: won("8982000.00") });
  });
});

describe("개찰 하루 조회의 입력과 실패", () => {
  test("KST 하루를 시각 구간으로 넘기고 고른 시도를 그대로 묻는다", async () => {
    const { asked, run } = harness([], at(60));
    const record = await run("2026-02-24", 31n);
    expect(asked).toHaveLength(1);
    expect(asked[0]!.openedFrom.toString()).toBe("2026-02-23T15:00:00Z");
    expect(asked[0]!.openedBefore.toString()).toBe("2026-02-24T15:00:00Z");
    expect(asked[0]!.sidoCodeValueId).toBe(31n);
    expect(record.day).toBe("2026-02-24" as typeof record.day);
    expect(record.sidoCodeValueId).toBe(31n);
  });

  test("달력에 없는 날은 읽기 전에 거절한다", async () => {
    const { asked, run } = harness([], at(60));
    await expect(run("2026-02-30").catch((error) => Promise.reject(new Error(String(error))))).rejects.toThrow(/calendar/i);
    expect(asked).toHaveLength(0);
    expect(new OpeningDayNotOnCalendar(null).code).toBe("VALIDATION_ERROR");
  });

  test("읽기가 실패하면 빈 하루가 아니라 의존성 실패다", async () => {
    const { run } = harness([], at(60), { fail: true });
    await expect(run().catch((error) => Promise.reject(new Error(String(error))))).rejects.toThrow(new RegExp(new ProcurementDependencyUnavailable(null).message));
  });
});
