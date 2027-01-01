import { describe, expect, test } from "bun:test";
import { canonicalDecimal, krw } from "@eatbid/domain";

import { LongComputation } from "../../../platform/event-loop/long-computation";
import { kstDate } from "../domain/kst-day";
import { kstMonth } from "../domain/kst-month";
import { FLOOR_RELATIVE_RATIO_SCALE, floorRelativeRatio } from "../domain/market-position-pick";
import type { SelectableValueModel } from "../domain/value-model-selection";
import { cellValueOf } from "../shared/value-split/application/cell-value";
import { pastWinnerOf } from "../shared/value-split/domain/past-value-split";
import { REPLAY_NOT_COMPUTED, type LedgerReplay } from "./auction-ledger-replay";
import type { LedgerValue } from "./auction-ledger-row";
import { comparisonOf, replayComparisonOf, selectedSourceOf, type ReplayPick } from "./replay-comparison";
import { ResultTallies, type ResultTallyRow } from "./result-period-tally";

const work = new LongComputation();
const money = (amount: string) => krw(canonicalDecimal(amount, 2));
const month = kstMonth("2026-12");
const span = { fromMonth: month, throughMonth: month };
const day = kstDate("2026-12-11");
const replay = (value: LedgerValue, won: boolean, modelId: SelectableValueModel = "k2"): LedgerReplay =>
  ({ state: "value", value, won, modelId, inSample: false });

function row(auctionAttemptId: bigint, registeredBusinessId: bigint, selected: LedgerReplay): ResultTallyRow {
  return { month, day, auctionAttemptId, registeredBusinessId, result: "above-floor", replay: selected, wonAmount: null };
}

describe("사업장을 고르기 전과 후의 기간 실적과 추천 비교", () => {
  test("A가 실제로 이기고 B가 추천으로 이기면 전체와 달리 B의 실적에는 놓친 낙찰로 잡힌다", async () => {
    // 개발 시도 981014를 줄였다. 분배가 끝난 칸부터 재현하고 외부 경쟁자는 최저 유효 줄만 남긴다.
    const base = money("5204000.00");
    const notice = {
      baseAmount: base,
      plannedAmount: money("5188388.00"),
      bids: [{ supplierPartyId: null, ratio: floorRelativeRatio(canonicalDecimal("1.00320355", FLOOR_RELATIVE_RATIO_SCALE)) }],
    };
    const firms = [
      { party: 71n, business: 11n, value: cellValueOf(10062, base) },
      { party: 72n, business: 12n, value: cellValueOf(10002, base) },
      { party: 73n, business: 13n, value: cellValueOf(9931, base) },
    ];
    expect(firms.map(({ value }) => value.amount)).toEqual([money("4712639.00"), money("4684537.00"), money("4651284.00")]);
    const winner = pastWinnerOf(notice, new Map(firms.map(({ party, value }) => [party, value.amount.amount])));
    expect(winner).toBe(72n);

    const tallies = new ResultTallies();
    const solo = cellValueOf(9931, base);
    for (const { party, business, value } of firms) {
      const soloWinner = pastWinnerOf(notice, new Map([[party, solo.amount.amount]]));
      expect(soloWinner).toBeNull();
      tallies.add({
        ...row(981014n, business, replay(value, party === winner)),
        result: party === 71n ? "won" : "above-floor",
        wonAmount: party === 71n ? money("4697568.00") : null,
        models: new Map([["k2", replay(solo, party === soloWinner)]]),
      });
    }

    const selected = (ids?: readonly bigint[]) => replayComparisonOf(work, tallies.auctions(span, ids), "selected");
    expect(await tallies.figures(work, span)).toMatchObject({ entered: 1, won: 1, replay: { compared: 1, won: 1 } });
    expect(await selected()).toMatchObject({
      compared: 1, won: 1, wonAmount: money("4697568.00"), replayWon: 1, replayAmount: money("4684537.00"),
      missed: 0, replayWonMissed: 0, replayAmountMissed: money("0.00"),
    });
    expect(await selected([11n])).toMatchObject({ won: 1, replayWon: 0 });
    expect(await selected([12n])).toMatchObject({
      compared: 1, won: 0, replayWon: 1, replayAmount: money("4684537.00"),
      missed: 1, replayWonMissed: 1, replayAmountMissed: money("4684537.00"),
    });
    expect(await selected([13n])).toMatchObject({ compared: 1, won: 0, replayWon: 0 });
    expect(await replayComparisonOf(work, tallies.auctions(span), "k2")).toMatchObject({ compared: 1, replayWon: 0 });
    expect(await selectedSourceOf(work, tallies.auctions(span))).toBeNull();
  });

  test("세 사업장의 K2 단독 낙찰 9줄은 세 시도이고 추천 낙찰은 사업장마다 한 시도씩이다", async () => {
    const tallies = new ResultTallies();
    const base = money("10000000.00");
    const solo = replay(cellValueOf(10002, base), true);
    const businesses = [11n, 12n, 13n];
    const attempts = [21n, 22n, 23n];
    for (const [index, attempt] of attempts.entries()) {
      for (const [order, business] of businesses.entries()) {
        const selected = index === order ? solo : replay(cellValueOf(10010 + order, base), false);
        tallies.add({ ...row(attempt, business, selected), models: new Map([["k2", solo]]) });
      }
    }

    const wins = (pick: ReplayPick, ids?: readonly bigint[]) =>
      [...tallies.auctions(span, ids)].flatMap((auction) => comparisonOf(auction, pick) ?? [])
        .filter((item) => item.replayWin !== null)
        .map((item) => item.auctionAttemptId)
        .sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
    expect(wins("k2")).toEqual(attempts);
    expect(wins("selected")).toEqual(attempts);
    expect(await replayComparisonOf(work, tallies.auctions(span), "k2")).toMatchObject({
      compared: 3, replayWon: 3, replayAmount: money("27005400.00"),
    });
    expect(await selectedSourceOf(work, tallies.auctions(span))).toBeNull();
    for (const [index, business] of businesses.entries()) {
      expect(wins("k2", [business])).toEqual(attempts);
      expect(wins("selected", [business])).toEqual([attempts[index]]);
      expect((await tallies.figures(work, span, [business])).replay).toMatchObject({ compared: 3, won: 1 });
    }
    expect((await tallies.figures(work, span)).replay).toMatchObject({ compared: 3, won: 3 });
  });

  test("두 사업장이 단독으로 각각 101원과 100원에 이긴 시도는 순서에 관계없이 한 건과 100원으로 센다", async () => {
    const base = money("111.00");
    const first = row(31n, 11n, replay(cellValueOf(10011, base), true, "b0"));
    const second = row(31n, 12n, replay(cellValueOf(10002, base), true, "b0"));
    for (const rows of [[first, second], [second, first]]) {
      const tallies = new ResultTallies();
      for (const entry of rows) tallies.add(entry);
      expect((await replayComparisonOf(work, tallies.auctions(span, [11n]), "selected"))?.replayAmount).toEqual(money("101.00"));
      expect((await replayComparisonOf(work, tallies.auctions(span, [12n]), "selected"))?.replayAmount).toEqual(money("100.00"));
      expect((await tallies.figures(work, span)).replay).toMatchObject({ compared: 1, won: 1 });
      expect(await replayComparisonOf(work, tallies.auctions(span), "selected")).toMatchObject({
        compared: 1, replayWon: 1, replayAmount: money("100.00"), replayWonMissed: 1, replayAmountMissed: money("100.00"),
      });
    }
  });

  test("값 없는 실제 낙찰은 전체에 남고 미달한 다른 시도만 비교 1건과 추천 0승으로 센다", async () => {
    const tallies = new ResultTallies();
    tallies.add({ ...row(41n, 11n, REPLAY_NOT_COMPUTED), result: "won", wonAmount: money("9000000.00") });
    expect((await tallies.figures(work, span)).replay).toEqual({ kind: "none" });
    expect(await replayComparisonOf(work, tallies.auctions(span), "selected")).toBeNull();

    tallies.add(row(42n, 11n, replay(cellValueOf(9931, money("10000000.00")), false)));
    expect(await tallies.figures(work, span, undefined, true)).toMatchObject({
      entered: 2, won: 1, wonAmount: money("9000000.00"), replay: { kind: "counted", compared: 1, won: 0 },
    });
    expect([...tallies.auctions(span)].flatMap((auction) => comparisonOf(auction, "selected") ?? []).map((item) => item.auctionAttemptId)).toEqual([42n]);
    expect(await replayComparisonOf(work, tallies.auctions(span), "selected")).toMatchObject({
      compared: 1, won: 0, wonAmount: money("0.00"), replayWon: 0, replayAmount: money("0.00"),
    });
  });
});
