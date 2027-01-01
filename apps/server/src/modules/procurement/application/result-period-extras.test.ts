import { describe, expect, test } from "bun:test";
import { baseRelativeBidRate, canonicalDecimal, krw, Temporal } from "@eatbid/domain";

import { LongComputation } from "../../../platform/event-loop/long-computation";
import { kstDate } from "../domain/kst-day";
import { kstMonth } from "../domain/kst-month";
import type { LedgerReplay } from "./auction-ledger-replay";
import type { LedgerOwnBid, LedgerValue } from "./auction-ledger-row";
import type { MyAuctionLedgerResult } from "./my-auction-ledger-result";
import { nearMissOf, nearMissPeriodsOf, RESULT_POINTS_LIMIT, resultPointsOf } from "./result-period-extras";
import { ResultTallies, type ResultTallyRow } from "./result-period-tally";

const value = (rate: string): LedgerValue => ({ rate: baseRelativeBidRate(canonicalDecimal(rate, 4)), amount: krw(canonicalDecimal("1000.00", 2)) });
const NONE: LedgerReplay = { state: "none", reason: "not-computed" };
const FLOOR = value("89.1000");

interface RowInput {
  readonly auction: bigint;
  readonly business?: bigint;
  readonly openedAt: string;
  readonly result: MyAuctionLedgerResult;
  readonly own?: string | null;
  readonly winning?: string | null;
  readonly wonAmount?: string;
  readonly k2?: { readonly rate: string; readonly won: boolean };
}

function row(input: RowInput): ResultTallyRow {
  const openedAt = Temporal.Instant.from(input.openedAt);
  const ownValue: LedgerOwnBid | null = input.own === null || input.own === undefined
    ? null
    : { value: value(input.own), won: input.result === "won", belowFloor: input.result === "below-floor" };
  const k2: LedgerReplay = input.k2 === undefined ? NONE : { state: "value", value: value(input.k2.rate), modelId: "k2", won: input.k2.won, inSample: false };
  return {
    month: kstMonth(input.openedAt.slice(0, 7)),
    day: kstDate(input.openedAt.slice(0, 10)),
    auctionAttemptId: input.auction,
    registeredBusinessId: input.business ?? 3n,
    result: input.result,
    replay: k2,
    wonAmount: input.wonAmount === undefined ? null : krw(canonicalDecimal(input.wonAmount, 2)),
    models: new Map([["k2", k2], ["b0", NONE], ["v6", NONE]]),
    openedAt,
    own: ownValue,
    floor: FLOOR,
    winning: input.winning === null ? null : value(input.winning ?? "89.2000"),
  };
}

function talliesOf(rows: readonly RowInput[]): ResultTallies {
  const tallies = new ResultTallies();
  for (const input of rows) tallies.add(row(input));
  return tallies;
}

const work = new LongComputation();
const NOVEMBER = { fromMonth: kstMonth("2026-11"), throughMonth: kstMonth("2026-11") };

describe("결과 기간 집계에 덧붙이는 칸(#1244)", () => {
  test("아깝게 놓친 공고는 0 이상 0.1%p 이하만 세고 차이가 0보다 작은 공고는 세지 않는다", async () => {
    const tallies = talliesOf([
      { auction: 1n, openedAt: "2026-11-02T02:00:00Z", result: "above-floor", own: "89.2420" },
      { auction: 2n, openedAt: "2026-11-03T02:00:00Z", result: "above-floor", own: "89.3000" },
      { auction: 3n, openedAt: "2026-11-04T02:00:00Z", result: "above-floor", own: "89.3001" },
      // 내 하한 위 값이 낙찰값보다 낮은데 낙찰이 아니다 — 값 차이로 놓친 공고가 아니다.
      { auction: 4n, openedAt: "2026-11-05T02:00:00Z", result: "above-floor", own: "89.1500" },
      { auction: 5n, openedAt: "2026-11-06T02:00:00Z", result: "won", own: "89.2000", wonAmount: "892000.00" },
    ]);
    const record = await nearMissOf(work, tallies.auctions(NOVEMBER));
    expect(record.within).toBe(2);
    expect(record.closest).toMatchObject({ auctionAttemptId: 1n, gap: "0.0420" });
  });

  test("가장 가까운 공고는 차이가 같으면 늦게 개찰한 공고, 그다음 id 큰 공고다", async () => {
    const tallies = talliesOf([
      { auction: 10n, openedAt: "2026-11-02T02:00:00Z", result: "above-floor", own: "89.2500" },
      { auction: 12n, openedAt: "2026-11-09T02:00:00Z", result: "above-floor", own: "89.2500" },
      { auction: 11n, openedAt: "2026-11-09T02:00:00Z", result: "above-floor", own: "89.2500" },
    ]);
    expect((await nearMissOf(work, tallies.auctions(NOVEMBER))).closest?.auctionAttemptId).toBe(12n);
  });

  test("달·해·구간마다 같은 규칙으로 세고 고른 사업장들의 합만 센다", async () => {
    const tallies = talliesOf([
      { auction: 1n, openedAt: "2026-10-02T02:00:00Z", result: "above-floor", own: "89.2100" },
      { auction: 2n, openedAt: "2026-11-02T02:00:00Z", result: "above-floor", own: "89.2600" },
      { auction: 2n, business: 5n, openedAt: "2026-11-02T02:00:00Z", result: "above-floor", own: "89.2300" },
    ]);
    const periods = await nearMissPeriodsOf(work, tallies, { fromMonth: kstMonth("2026-10"), throughMonth: kstMonth("2026-11") });
    expect(periods.months.map((month) => month.within)).toEqual([1, 1]);
    // 사업장 둘의 하한 위 값 가운데 가장 낮은 값(89.2300)으로 잰다.
    expect(periods.months[1]?.closest?.gap).toBe("0.0300" as never);
    expect(periods.total.within).toBe(2);
    expect(periods.total.closest?.auctionAttemptId).toBe(1n);
  });

  test("낙찰 금액 합은 물은 셈에만 있고 낙찰한 사업장의 금액이다", async () => {
    const tallies = talliesOf([
      { auction: 5n, openedAt: "2026-11-06T02:00:00Z", result: "won", own: "89.2000", wonAmount: "892000.00" },
      { auction: 5n, business: 5n, openedAt: "2026-11-06T02:00:00Z", result: "above-floor", own: "89.4000" },
      { auction: 6n, openedAt: "2026-11-07T02:00:00Z", result: "won", own: "89.3000", wonAmount: "450000.00" },
    ]);
    expect((await tallies.figures(work, NOVEMBER)).wonAmount).toBeUndefined();
    expect((await tallies.figures(work, NOVEMBER, undefined, true)).wonAmount?.amount).toBe(canonicalDecimal("1342000.00", 2));
    expect((await tallies.figures(work, NOVEMBER, [5n], true)).wonAmount?.amount).toBe(canonicalDecimal("0.00", 2));
  });

  test("점은 개찰 이른 순이고 대표 내 값·안쪽 여부·사업장마다 값과 방식 값을 싣는다", async () => {
    const tallies = talliesOf([
      { auction: 2n, openedAt: "2026-11-05T02:00:00Z", result: "below-floor", own: "89.0000" },
      { auction: 2n, business: 5n, openedAt: "2026-11-05T02:00:00Z", result: "above-floor", own: "89.2500", k2: { rate: "89.1500", won: true } },
      { auction: 1n, openedAt: "2026-11-02T02:00:00Z", result: "failed", own: "88.0000", winning: null },
    ]);
    const plain = await resultPointsOf(work, tallies, NOVEMBER, { withMethods: false });
    expect(plain.rows.map((point) => point.auctionAttemptId)).toEqual([1n, 2n]);
    const point = plain.rows[1];
    expect(point).toMatchObject({ result: "above-floor", own: "89.2500", near: true, floor: "89.1000", winning: "89.2000" });
    expect(point?.mine.map((own) => `${own.registeredBusinessId}:${String(own.rate)}`)).toEqual(["3:89.0000", "5:89.2500"]);
    expect(point?.mine[0]?.methods).toBeUndefined();
    const withMethods = await resultPointsOf(work, tallies, NOVEMBER, { withMethods: true });
    expect(withMethods.rows[1]?.mine[1]?.methods?.k2).toEqual({ rate: baseRelativeBidRate(canonicalDecimal("89.1500", 4)), won: true, belowFloor: false });
    expect(withMethods.rows[1]?.mine[0]?.methods?.k2).toBeNull();
  });

  test("점이 한도를 넘으면 최근 공고부터 한도만큼 남기고 전체 수를 알린다", async () => {
    const rows: RowInput[] = Array.from({ length: RESULT_POINTS_LIMIT + 1 }, (_, index) => ({
      auction: BigInt(index + 1),
      openedAt: Temporal.Instant.from("2026-11-01T00:00:00Z").add({ minutes: index }).toString(),
      result: "below-floor",
      own: "88.0000",
    }));
    const points = await resultPointsOf(work, talliesOf(rows), NOVEMBER, { withMethods: false });
    expect(points.total).toBe(RESULT_POINTS_LIMIT + 1);
    expect(points.rows.length).toBe(RESULT_POINTS_LIMIT);
    expect(points.rows[0]?.auctionAttemptId).toBe(2n);
  });
});
