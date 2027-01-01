import { describe, expect, test } from "bun:test";
import { canonicalDecimal, krw } from "@eatbid/domain";

import { LongComputation } from "../../../platform/event-loop/long-computation";
import { kstDate } from "../domain/kst-day";
import { kstMonth } from "../domain/kst-month";
import type { LedgerReplay } from "./auction-ledger-replay";
import { replayComparisonOf } from "./replay-comparison";
import { ResultTallies, resultPeriodsOf, yearSpansOf, type ResultSpan, type ResultTallyRow } from "./result-period-tally";

const work = new LongComputation();

/** 홈 `놓쳤지만 eatbid면 낙찰`과 같은 셈이다 — 그 달 선정 값으로 견준다. */
const replayOfSelected = (tallies: ResultTallies, span: ResultSpan, businessIds?: readonly bigint[]) =>
  replayComparisonOf(work, tallies.auctions(span, businessIds), "selected");

const valued = (won: boolean, inSample = false, amount = "886410.00"): LedgerReplay => ({
  state: "value",
  value: { rate: "88.6410" as never, amount: krw(canonicalDecimal(amount, 2)) },
  modelId: "k2",
  won,
  inSample,
});
const notOffered: LedgerReplay = { state: "none", reason: "not-offered" };
const notComputed: LedgerReplay = { state: "none", reason: "not-computed" };

let nextAuction = 1000n;
/** 줄 하나다. 공고를 주지 않으면 줄마다 다른 공고다(사업장 하나가 넣은 공고). */
function row(
  month: string,
  registeredBusinessId: bigint,
  result: ResultTallyRow["result"],
  replay: LedgerReplay = notComputed,
  auctionAttemptId: bigint = (nextAuction += 1n),
  wonAmount: ResultTallyRow["wonAmount"] = null,
  day = `${month}-15`,
): ResultTallyRow {
  return { month: kstMonth(month), day: kstDate(day), auctionAttemptId, registeredBusinessId, result, replay, wonAmount };
}

describe("결과 기간 셈", () => {
  test("한 달의 여섯 결과 갈래 합이 넣은 공고와 같다", async () => {
    const tallies = new ResultTallies();
    for (const result of ["won", "above-floor", "below-floor", "below-floor", "failed", "unknown", "roster-pending"] as const) {
      tallies.add(row("2026-11", 3n, result));
    }

    const figures = await tallies.figures(work, { fromMonth: kstMonth("2026-11"), throughMonth: kstMonth("2026-11") });

    expect(figures).toEqual({
      entered: 7, won: 1, aboveFloor: 1, belowFloor: 2, failed: 1, unknown: 1, rosterPending: 1, replay: { kind: "none" },
    });
  });

  test("실제 낙찰은 값과 상관없이 세고 eatbid 낙찰은 다시 계산한 값이 있는 공고만 센다", async () => {
    const tallies = new ResultTallies();
    tallies.add(row("2026-11", 3n, "won", notOffered));
    tallies.add(row("2026-11", 3n, "below-floor", valued(true, true)));
    tallies.add(row("2026-11", 3n, "above-floor", valued(false)));

    const figures = await tallies.figures(work, { fromMonth: kstMonth("2026-11"), throughMonth: kstMonth("2026-11") });

    expect(figures.won).toBe(1);
    expect(figures.replay).toEqual({ kind: "counted", compared: 2, won: 1, inSample: 1 });
  });

  test("다시 계산한 값이 하나도 없는 달은 0건이 아니라 없음이다", async () => {
    const tallies = new ResultTallies();
    tallies.add(row("2019-03", 3n, "won", notComputed));
    tallies.add(row("2026-11", 3n, "above-floor", valued(false)));

    expect((await tallies.figures(work, { fromMonth: kstMonth("2019-03"), throughMonth: kstMonth("2019-03") })).replay).toEqual({ kind: "none" });
    expect((await tallies.figures(work, { fromMonth: kstMonth("2026-11"), throughMonth: kstMonth("2026-11") })).replay)
      .toEqual({ kind: "counted", compared: 1, won: 0, inSample: 0 });
  });

  test("고른 사업장들의 합이고 사업장 하나만 고르면 그 사업장만 센다", async () => {
    const tallies = new ResultTallies();
    tallies.add(row("2026-10", 3n, "won"));
    tallies.add(row("2026-10", 4n, "below-floor"));
    tallies.add(row("2026-11", 4n, "won"));
    const span = { fromMonth: kstMonth("2026-08"), throughMonth: kstMonth("2026-11") };

    expect(await tallies.figures(work, span)).toMatchObject({ entered: 3, won: 2 });
    expect(await tallies.figures(work, span, [4n])).toMatchObject({ entered: 2, won: 1, belowFloor: 1 });
    expect(await tallies.figures(work, span, [9n])).toMatchObject({ entered: 0, won: 0, replay: { kind: "none" } });
  });

  test("같은 공고에 사업장 둘이 넣으면 넣은 공고는 1건이고 결과는 가장 좋은 사업장의 결과다", async () => {
    const tallies = new ResultTallies();
    // 공고 1: 사업장 3 낙찰, 사업장 4 하한 위. 공고 2: 사업장 3 하한미달, 사업장 4 하한 위. 공고 3: 사업장 3 유찰.
    tallies.add(row("2026-11", 3n, "won", notComputed, 1n));
    tallies.add(row("2026-11", 4n, "above-floor", notComputed, 1n));
    tallies.add(row("2026-11", 3n, "below-floor", notComputed, 2n));
    tallies.add(row("2026-11", 4n, "above-floor", notComputed, 2n));
    tallies.add(row("2026-11", 3n, "failed", notComputed, 3n));
    const span = { fromMonth: kstMonth("2026-11"), throughMonth: kstMonth("2026-11") };

    expect(await tallies.figures(work, span)).toMatchObject({ entered: 3, won: 1, aboveFloor: 1, belowFloor: 0, failed: 1 });
    // 사업장 하나만 고르면 장부 줄과 같은 숫자다.
    expect(await tallies.figures(work, span, [4n])).toMatchObject({ entered: 2, aboveFloor: 2 });
    expect(await tallies.figures(work, span, [3n])).toMatchObject({ entered: 3, won: 1, belowFloor: 1, failed: 1 });
  });

  test("사업장 세 곳의 108줄이 공고 66건(낙찰 2·하한 위 31·하한미달 33)으로 접히고 사업장별로는 20·46·42건이다", async () => {
    // 펼침판 결과 시안 11월과 같은 꼴이다. 사업장 5는 공고 1~46, 사업장 6은 25~66, 사업장 4는 1~20에 넣었다. 공고 1·2는 사업장 5가 낙찰,
    // 3~33은 하한 위, 34~66은 하한미달이 그 공고의 가장 좋은 결과이고, 사업장 4의 줄은 모두 하한미달이다.
    const tallies = new ResultTallies();
    const best = (notice: number): ResultTallyRow["result"] => (notice <= 2 ? "won" : notice <= 33 ? "above-floor" : "below-floor");
    const add = (business: bigint, from: number, through: number, result?: ResultTallyRow["result"]) => {
      for (let notice = from; notice <= through; notice += 1) tallies.add(row("2026-11", business, result ?? best(notice), notComputed, BigInt(5000 + notice)));
    };
    add(5n, 1, 46);
    add(6n, 25, 66);
    add(4n, 1, 20, "below-floor");
    const span = { fromMonth: kstMonth("2026-11"), throughMonth: kstMonth("2026-11") };

    expect(await tallies.figures(work, span)).toMatchObject({ entered: 66, won: 2, aboveFloor: 31, belowFloor: 33 });
    expect(await work.map([4n, 5n, 6n], async (business) => (await tallies.figures(work, span, [business])).entered)).toEqual([20, 46, 42]);
  });

  test("세 결과가 없는 공고는 유찰·명단 대기·결과 모름 갈래로 넣은 공고에만 든다", async () => {
    const tallies = new ResultTallies();
    tallies.add(row("2026-11", 3n, "roster-pending", notComputed, 1n));
    tallies.add(row("2026-11", 4n, "unknown", notComputed, 1n));
    tallies.add(row("2026-11", 3n, "unknown", notComputed, 2n));

    const figures = await tallies.figures(work, { fromMonth: kstMonth("2026-11"), throughMonth: kstMonth("2026-11") });

    expect(figures).toMatchObject({ entered: 2, won: 0, aboveFloor: 0, belowFloor: 0, rosterPending: 1, unknown: 1 });
  });

  test("놓쳤지만 eatbid면 낙찰은 내 사업장 어느 곳도 낙찰하지 못한 견준 공고에서 센다", async () => {
    const tallies = new ResultTallies();
    const won = krw(canonicalDecimal("900000.00", 2));
    // 공고 1: 사업장 3이 낙찰(금액 90만 원), 사업장 4 값은 eatbid면 낙찰. 공고 2: 둘 다 놓쳤고 사업장 4 값은 eatbid면 낙찰. 공고 3: 값 없음.
    tallies.add(row("2026-11", 3n, "won", notComputed, 1n, won));
    tallies.add(row("2026-11", 4n, "above-floor", valued(true), 1n));
    tallies.add(row("2026-11", 3n, "below-floor", valued(false), 2n));
    tallies.add(row("2026-11", 4n, "above-floor", valued(true), 2n));
    tallies.add(row("2026-11", 3n, "below-floor", notOffered, 3n));
    const span = { fromMonth: kstMonth("2026-11"), throughMonth: kstMonth("2026-11") };

    expect(await replayOfSelected(tallies, span)).toEqual({
      compared: 2,
      won: 1,
      wonAmount: won,
      replayWon: 2,
      replayAmount: krw(canonicalDecimal("1772820.00", 2)),
      missed: 1,
      replayWonMissed: 1,
      replayAmountMissed: krw(canonicalDecimal("886410.00", 2)),
    });
    expect(await replayOfSelected(tallies, { fromMonth: kstMonth("2026-10"), throughMonth: kstMonth("2026-10") })).toBeNull();
  });

  test("놓친 공고에서 두 사업장의 eatbid 값이 모두 낙찰이면 공고 1건이고 금액은 가장 낮은 값 하나다", async () => {
    const tallies = new ResultTallies();
    tallies.add(row("2026-11", 3n, "below-floor", valued(true, false, "891020.00"), 1n));
    tallies.add(row("2026-11", 4n, "above-floor", valued(true, false, "886410.00"), 1n));
    const span = { fromMonth: kstMonth("2026-11"), throughMonth: kstMonth("2026-11") };

    expect(await replayOfSelected(tallies, span)).toMatchObject({
      compared: 1,
      missed: 1,
      replayWon: 1,
      replayAmount: krw(canonicalDecimal("886410.00", 2)),
      replayWonMissed: 1,
      replayAmountMissed: krw(canonicalDecimal("886410.00", 2)),
    });
  });

  test("사업장 하나만 고르면 고르지 않은 사업장이 낙찰한 공고도 그 사업장에게는 놓친 공고다", async () => {
    const tallies = new ResultTallies();
    tallies.add(row("2026-11", 3n, "above-floor", valued(true), 1n));
    tallies.add(row("2026-11", 4n, "won", notComputed, 1n, krw(canonicalDecimal("900000.00", 2))));
    const span = { fromMonth: kstMonth("2026-11"), throughMonth: kstMonth("2026-11") };

    expect(await replayOfSelected(tallies, span)).toMatchObject({ compared: 1, won: 1, missed: 0, replayWonMissed: 0 });
    expect(await replayOfSelected(tallies, span, [3n])).toMatchObject({ compared: 1, won: 0, missed: 1, replayWonMissed: 1 });
    expect(await tallies.figures(work, span, [3n])).toMatchObject({ entered: 1, won: 0, aboveFloor: 1 });
  });

  test("고른 달의 날짜별 숫자는 공고 단위이고 넣은 공고가 있는 날만 싣으며 더하면 그 달 숫자다", async () => {
    const tallies = new ResultTallies();
    // 11월 3일: 공고 1에 사업장 둘(낙찰·하한 위). 11월 20일: 공고 2 하한미달, 공고 3 명단 대기. 10월 31일 줄은 11월에 들지 않는다.
    tallies.add(row("2026-11", 3n, "won", notComputed, 1n, null, "2026-11-03"));
    tallies.add(row("2026-11", 4n, "above-floor", notComputed, 1n, null, "2026-11-03"));
    tallies.add(row("2026-11", 3n, "below-floor", valued(true), 2n, null, "2026-11-20"));
    tallies.add(row("2026-11", 4n, "roster-pending", notComputed, 3n, null, "2026-11-20"));
    tallies.add(row("2026-10", 3n, "won", notComputed, 4n, null, "2026-10-31"));

    const days = tallies.daysOf(kstMonth("2026-11"));

    expect(days.map(({ day, figures }) => [day as string, figures.entered, figures.won, figures.aboveFloor, figures.belowFloor, figures.rosterPending]))
      .toEqual([["2026-11-03", 1, 1, 0, 0, 0], ["2026-11-20", 2, 0, 0, 1, 1]]);
    expect(days[1]?.figures.replay).toEqual({ kind: "counted", compared: 1, won: 1, inSample: 0 });
    const month = await tallies.figures(work, { fromMonth: kstMonth("2026-11"), throughMonth: kstMonth("2026-11") });
    expect(days.reduce((sum, day) => sum + day.figures.entered, 0)).toBe(month.entered);
    expect(tallies.daysOf(kstMonth("2026-11"), [4n]).map(({ day, figures }) => [day as string, figures.aboveFloor, figures.rosterPending]))
      .toEqual([["2026-11-03", 1, 0], ["2026-11-20", 0, 1]]);
    expect(tallies.daysOf(kstMonth("2026-09"))).toEqual([]);
  });

  test("기록 구간을 첫 해는 첫 달부터 마지막 해는 끝 달까지 해로 나눈다", () => {
    expect(yearSpansOf({ fromMonth: kstMonth("2017-12"), throughMonth: kstMonth("2019-04") }).map((year) => `${year.fromMonth}~${year.throughMonth}`))
      .toEqual(["2017-12~2017-12", "2018-01~2018-12", "2019-01~2019-04"]);
  });

  test("달마다·해마다·전체 기간 숫자가 같은 줄에서 나와 서로 합이 맞는다", async () => {
    const tallies = new ResultTallies();
    tallies.add(row("2017-12", 3n, "won"));
    tallies.add(row("2018-05", 3n, "below-floor"));
    tallies.add(row("2018-05", 4n, "above-floor", valued(true)));
    tallies.add(row("2019-01", 4n, "failed"));

    const periods = await resultPeriodsOf(work, tallies, { fromMonth: kstMonth("2017-12"), throughMonth: kstMonth("2019-02") });

    expect(periods.months.map((month) => month.month)).toHaveLength(15);
    expect(periods.months.find((month) => month.month === "2018-06")?.figures.entered).toBe(0);
    expect(periods.years.map((year) => `${year.fromMonth}:${year.figures.entered}`)).toEqual(["2017-12:1", "2018-01:2", "2019-01:1"]);
    const monthSum = periods.months.reduce((sum, month) => sum + month.figures.entered, 0);
    const yearSum = periods.years.reduce((sum, year) => sum + year.figures.entered, 0);
    expect([monthSum, yearSum, periods.total.figures.entered]).toEqual([4, 4, 4]);
    expect(periods.total.figures.replay).toEqual({ kind: "counted", compared: 1, won: 1, inSample: 0 });
  });
});
