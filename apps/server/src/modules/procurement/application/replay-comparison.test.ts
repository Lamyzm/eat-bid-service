import { describe, expect, test } from "bun:test";
import { canonicalDecimal, krw } from "@eatbid/domain";

import { LongComputation } from "../../../platform/event-loop/long-computation";
import { kstDate } from "../domain/kst-day";
import { kstMonth } from "../domain/kst-month";
import type { SelectableValueModel } from "../domain/value-model-selection";
import type { LedgerReplay } from "./auction-ledger-replay";
import { comparisonOf, replayComparisonOf, selectedSourceOf } from "./replay-comparison";
import type { ResultTallyAuction, ResultTallyEntry } from "./result-period-tally";

const work = new LongComputation();
const NOT_COMPUTED: LedgerReplay = { state: "none", reason: "not-computed" };
const value = (won: boolean, amount: string, modelId: SelectableValueModel = "k2"): LedgerReplay => ({
  state: "value",
  value: { rate: "88.6410" as never, amount: krw(canonicalDecimal(amount, 2)) },
  modelId,
  won,
  inSample: false,
});

function entry(registeredBusinessId: bigint, result: ResultTallyEntry["result"], replay: LedgerReplay, models: Partial<Record<SelectableValueModel, LedgerReplay>> = {}): ResultTallyEntry {
  return {
    day: kstDate("2026-11-05"),
    registeredBusinessId,
    result,
    replay,
    wonAmount: result === "won" ? krw(canonicalDecimal("900000.00", 2)) : null,
    winnerPartyId: null,
    models: new Map(Object.entries(models) as [SelectableValueModel, LedgerReplay][]),
  };
}

const auction = (auctionAttemptId: bigint, entries: readonly ResultTallyEntry[], month = "2026-11"): ResultTallyAuction =>
  ({ month: kstMonth(month), auctionAttemptId, entries });

describe("견준 공고의 방식별 비교", () => {
  test("방식 하나를 고르면 그 방식 줄만 보고 줄이 없으면 견준 공고가 아니며 선정 값으로 물러서지 않는다", async () => {
    // 공고 1: 선정 값(V6)과 K2가 모두 낙찰. 공고 2: 선정 값은 B0로 물러선 값이라 있지만 K2 줄이 없다.
    const auctions = [
      auction(1n, [entry(3n, "below-floor", value(true, "880000.00", "v6"), { k2: value(true, "882000.00"), b0: value(false, "885000.00", "b0") })]),
      auction(2n, [entry(3n, "below-floor", value(true, "870000.00", "b0"), { b0: value(true, "870000.00", "b0") })]),
    ];

    expect(await replayComparisonOf(work, auctions, "selected")).toMatchObject({ compared: 2, replayWon: 2 });
    expect(await replayComparisonOf(work, auctions, "k2")).toMatchObject({ compared: 1, replayWon: 1, replayAmount: krw(canonicalDecimal("882000.00", 2)) });
    expect(await replayComparisonOf(work, auctions, "b0")).toMatchObject({ compared: 2, replayWon: 1, replayAmount: krw(canonicalDecimal("870000.00", 2)) });
    expect(await replayComparisonOf(work, auctions, "v6")).toBeNull();
  });

  test("놓친 공고는 견준 공고에서 실제 낙찰을 뺀 수이고 두 사업장 값이 모두 낙찰이면 가장 낮은 값 하나다", async () => {
    const auctions = [
      auction(1n, [entry(3n, "won", value(true, "900000.00")), entry(5n, "above-floor", value(true, "880000.00"))]),
      auction(2n, [entry(3n, "below-floor", value(true, "891020.00")), entry(5n, "above-floor", value(true, "886410.00"))]),
      auction(3n, [entry(3n, "above-floor", value(false, "899000.00"))]),
      auction(4n, [entry(3n, "failed", NOT_COMPUTED)]),
    ];

    expect(await replayComparisonOf(work, auctions, "selected")).toEqual({
      compared: 3,
      won: 1,
      wonAmount: krw(canonicalDecimal("900000.00", 2)),
      replayWon: 2,
      replayAmount: krw(canonicalDecimal("1766410.00", 2)),
      missed: 2,
      replayWonMissed: 1,
      replayAmountMissed: krw(canonicalDecimal("886410.00", 2)),
    });
    const rows = auctions.flatMap((each) => comparisonOf(each, "selected") ?? []).map((row) => ({
      auction: row.auctionAttemptId,
      winner: row.winner?.registeredBusinessId ?? null,
      amount: row.replayWin === null ? null : String(row.replayWin.amount.amount),
    }));
    expect(rows).toEqual([
      { auction: 1n, winner: 3n, amount: "880000.00" },
      { auction: 2n, winner: null, amount: "886410.00" },
      { auction: 3n, winner: null, amount: null },
    ]);
  });

  test("사업장 세 곳 1년 공고가 시안 표와 같은 꼴(내 값 30·K2 27·B0 31·V6 29)로 접힌다", async () => {
    // 견준 공고 60건, 사업장 3·5·6이 번갈아 넣었다. 실제 낙찰은 공고 1~30, K2는 1~27, B0는 1~31, V6는 1~29가 그 값이면 낙찰이다.
    const auctions = Array.from({ length: 60 }, (_, index) => {
      const notice = index + 1;
      const wins = (upTo: number, model: SelectableValueModel) => value(notice <= upTo, "880000.00", model);
      const models = { k2: wins(27, "k2"), b0: wins(31, "b0"), v6: wins(29, "v6") };
      const business = [3n, 5n, 6n][index % 3] ?? 3n;
      return auction(BigInt(6000 + notice), [entry(business, notice <= 30 ? "won" : "below-floor", models.k2, models)], `2026-${String((index % 12) + 1).padStart(2, "0")}`);
    });

    const counts = await work.map(["k2", "b0", "v6"] as const, (model) => replayComparisonOf(work, auctions, model));
    expect(counts.map((figures) => [figures?.compared, figures?.won, figures?.replayWon])).toEqual([[60, 30, 27], [60, 30, 31], [60, 30, 29]]);
    expect(counts.map((figures) => figures?.replayWonMissed)).toEqual([0, 1, 0]);
    expect(counts[0]?.replayAmount).toEqual(krw(canonicalDecimal("23760000.00", 2)));
  });
});

describe("그 달 선정 값의 출처", () => {
  const k2 = value(true, "882000.00") as Extract<LedgerReplay, { state: "value" }>;
  const v6 = value(false, "885000.00", "v6");

  test("모든 사업장·공고에서 선정 값이 한 방식의 값과 같으면 그 방식이다", async () => {
    expect(await selectedSourceOf(work, [
      auction(1n, [entry(3n, "below-floor", k2, { k2, v6 })]),
      auction(2n, [entry(3n, "won", k2, { k2 }), entry(5n, "failed", NOT_COMPUTED, {})]),
    ])).toBe("k2");
  });

  test("달마다 방식이 다르거나 견준 값이 없으면 null이다", async () => {
    expect(await selectedSourceOf(work, [auction(1n, [entry(3n, "won", k2, { k2, v6 })]), auction(2n, [entry(3n, "won", v6, { k2, v6 })])])).toBeNull();
    expect(await selectedSourceOf(work, [auction(1n, [entry(3n, "failed", NOT_COMPUTED)])])).toBeNull();
    expect(await selectedSourceOf(work, [])).toBeNull();
  });

  test("방식 이름이 같아도 나눈 값이거나 낙찰 여부가 다르거나 한쪽에만 값이 있으면 null이다", async () => {
    const split: LedgerReplay = { ...k2, value: { ...k2.value, rate: "88.7000" as never } };
    expect(await selectedSourceOf(work, [auction(1n, [entry(3n, "won", split, { k2 })])])).toBeNull();
    expect(await selectedSourceOf(work, [auction(1n, [entry(3n, "won", value(false, "882000.00"), { k2 })])])).toBeNull();
    expect(await selectedSourceOf(work, [auction(1n, [entry(3n, "won", k2, { k2 })]), auction(2n, [entry(3n, "won", NOT_COMPUTED, { k2 })])])).toBeNull();
  });
});
