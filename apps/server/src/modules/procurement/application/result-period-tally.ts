/**
 * @module 책임: 결과 기간 집계의 셈 — 장부 줄 하나(개찰 달·공고·사업장·결과 말·다시 계산한 값·낙찰 금액)를 달 × 공고 칸에 담고, 고른 달 구간과
 * 사업장의 줄을 공고 단위 숫자로 합치며, 기록 구간을 달·해·전체 기간으로 펴는 규칙 — 을 소유한다.
 *
 * 결과 화면의 숫자 줄·달 격자·연도 목록·월별 실적 표와 홈의 숫자가 이 한 셈을 쓴다(ADR 0129 결정 1). 기간마다 따로 세면 같은 달이 화면마다 다른
 * 숫자가 된다 — 결과와 성적이 같은 달을 두 번 세던 일(PDR-0035 배경, 불만 37)이 그것이었다.
 *
 * 숫자는 공고 단위다(PDR-0038 결정 9). 사업장 둘이 같은 공고에 넣으면 넣은 공고는 1건이고 결과는 가장 좋은 사업장의 결과다. 사업장 하나만 고르면
 * 장부의 줄(공고 × 사업장)과 같은 숫자가 된다.
 */
import type { Money } from "@eatbid/domain";

import type { KstDate } from "../domain/kst-day";
import { kstMonthsBetween, kstMonth, type KstMonth } from "../domain/kst-month";
import { sumKrw } from "../domain/krw-sum";
import type { LedgerReplay } from "./auction-ledger-replay";
import type { MyAuctionLedgerResult } from "./my-auction-ledger-result";

/** 장부 줄 하나다. 결과 말과 다시 계산한 값은 결과 장부가 같은 줄에 내는 값 그대로다. */
export interface ResultTallyRow {
  readonly month: KstMonth;
  /** 개찰 KST 날짜다. 고른 달의 날짜별 숫자(`daysOf`)가 쓴다. */
  readonly day: KstDate;
  readonly auctionAttemptId: bigint;
  readonly registeredBusinessId: bigint;
  readonly result: MyAuctionLedgerResult;
  readonly replay: LedgerReplay;
  /** 이 사업장이 실제로 낙찰했을 때 낸 금액이다. 낙찰이 아니거나 금액을 모르면 null이다. */
  readonly wonAmount: Money | null;
  /**
   * 이 공고의 낙찰 업체다(장부 `winner`와 같은 규칙, 결과가 낙찰일 때만). 모르거나 낙찰이 아니면 null이고, 낙찰 업체를 읽지 않은 셈이면 없다.
   * 회차의 사실이라 같은 공고의 줄은 모두 같은 값이다.
   */
  readonly winnerPartyId?: bigint | null;
}

/**
 * 다시 계산한 값의 낙찰이다. 값이 있는 공고가 하나도 없으면 `none`이다 — 0건(`counted`의 `won` 0)과 다르다. 재생 기간 밖 달에 0을 그리면
 * "eatbid 값이었어도 0건"으로 읽힌다(PDR-0035 결정 6).
 */
export type ResultReplayFigures =
  | { readonly kind: "counted"; readonly compared: number; readonly won: number; readonly inSample: number }
  | { readonly kind: "none" };

/** 한 기간의 숫자다. 여섯 결과 갈래의 합이 `entered`다. */
export interface ResultFigures {
  readonly entered: number;
  readonly won: number;
  readonly aboveFloor: number;
  readonly belowFloor: number;
  readonly failed: number;
  readonly unknown: number;
  readonly rosterPending: number;
  readonly replay: ResultReplayFigures;
}

/** 견준 공고(다시 계산한 값이 있는 공고)에서 센 실제 낙찰과 eatbid 값이었다면의 낙찰이다. 공개 계약 `MyHomeReplayFigures`와 같은 뜻이다. */
export interface ResultReplayComparison {
  readonly compared: number;
  readonly won: number;
  readonly wonAmount: Money;
  readonly replayWon: number;
  readonly replayAmount: Money;
  readonly missed: number;
  readonly replayWonMissed: number;
  readonly replayAmountMissed: Money;
}

/**
 * 공고 하나의 결과를 고르는 순서다. 낙찰 > 하한 위 > 하한미달이 세 결과이고, 셋이 없으면 유찰 > 명단 대기 > 결과 모름이다. 유찰은 공고의 사실이라
 * 사업장마다 같고, 명단 대기는 결과가 곧 올 공고라 결과 모름보다 앞에 둔다. 세 결과가 아닌 갈래는 넣은 공고에는 들지만 세 결과에는 들지 않는다 —
 * 그래서 `낙찰 + 하한 위 + 하한미달`이 넣은 공고와 다른 날을 화면이 그 갈래로 설명한다(PDR-0038 결정 9).
 */
const RESULT_ORDER: readonly MyAuctionLedgerResult[] = ["won", "above-floor", "below-floor", "failed", "roster-pending", "unknown"];

interface Tally {
  entered: number;
  won: number;
  aboveFloor: number;
  belowFloor: number;
  failed: number;
  unknown: number;
  rosterPending: number;
  compared: number;
  replayWon: number;
  inSample: number;
}

const RESULT_FIELD: Readonly<Record<MyAuctionLedgerResult, keyof Tally>> = {
  won: "won",
  "above-floor": "aboveFloor",
  "below-floor": "belowFloor",
  failed: "failed",
  unknown: "unknown",
  "roster-pending": "rosterPending",
};

function emptyTally(): Tally {
  return { entered: 0, won: 0, aboveFloor: 0, belowFloor: 0, failed: 0, unknown: 0, rosterPending: 0, compared: 0, replayWon: 0, inSample: 0 };
}

function figuresOf(tally: Tally): ResultFigures {
  return {
    entered: tally.entered,
    won: tally.won,
    aboveFloor: tally.aboveFloor,
    belowFloor: tally.belowFloor,
    failed: tally.failed,
    unknown: tally.unknown,
    rosterPending: tally.rosterPending,
    replay: tally.compared === 0
      ? { kind: "none" }
      : { kind: "counted", compared: tally.compared, won: tally.replayWon, inSample: tally.inSample },
  };
}

type Entry = Pick<ResultTallyRow, "day" | "registeredBusinessId" | "result" | "replay" | "wonAmount" | "winnerPartyId">;

/** 고른 기간·사업장의 공고 하나다. 낙찰 업체 순위가 달 순서로 더한다. */
export interface ResultAuctionWinner {
  readonly month: KstMonth;
  readonly auctionAttemptId: bigint;
  /** 낙찰 업체를 모르거나 결과가 낙찰이 아니면 null이다. */
  readonly winnerPartyId: bigint | null;
}

/** 공고 하나의 결과다. 줄이 없으면 부르지 않는다. */
function auctionResultOf(entries: readonly Pick<Entry, "result">[]): MyAuctionLedgerResult {
  let best = RESULT_ORDER.length - 1;
  for (const entry of entries) best = Math.min(best, RESULT_ORDER.indexOf(entry.result));
  return RESULT_ORDER[best] ?? "unknown";
}

/** 공고 하나를 칸에 더한다. 다시 계산한 값은 사업장 줄 가운데 하나라도 값이 있으면 견준 공고이고, 하나라도 낙찰이면 낙찰이다. */
function addAuction(tally: Tally, entries: readonly Pick<Entry, "result" | "replay">[]): void {
  tally.entered += 1;
  tally[RESULT_FIELD[auctionResultOf(entries)]] += 1;
  // 실제 낙찰은 값과 상관없이 위에서 세었다. 값이 있는 공고만 비교 표본이다(PDR-0034 결정 3).
  const valued = entries.filter((entry) => entry.replay.state === "value");
  if (valued.length === 0) return;
  tally.compared += 1;
  if (valued.some((entry) => entry.replay.state === "value" && entry.replay.won)) tally.replayWon += 1;
  if (valued.some((entry) => entry.replay.state === "value" && entry.replay.inSample)) tally.inSample += 1;
}

/** 줄 묶음을 공고 단위 숫자로 센다. 홈 줄(이번 달·날마다)이 결과 기간 집계와 같은 셈을 쓰게 한다. */
export function figuresOfRows(
  rows: readonly Pick<ResultTallyRow, "auctionAttemptId" | "registeredBusinessId" | "result" | "replay" | "wonAmount">[],
): ResultFigures {
  const byAuction = new Map<bigint, Pick<Entry, "result" | "replay">[]>();
  for (const row of rows) byAuction.set(row.auctionAttemptId, [...byAuction.get(row.auctionAttemptId) ?? [], row]);
  const tally = emptyTally();
  for (const entries of byAuction.values()) addAuction(tally, entries);
  return figuresOf(tally);
}

/** 한 기간(달·해·전체)이다. 양끝 달을 포함한다. */
export interface ResultSpan {
  readonly fromMonth: KstMonth;
  readonly throughMonth: KstMonth;
}

/**
 * 달 × 공고 칸이다. 줄은 한 번만 더한다 — 같은 (공고, 사업장)을 두 번 더하지 않는 일은 줄을 만드는 쪽(장부 후보 합치기)이 이미 했다.
 */
export class ResultTallies {
  readonly #cells = new Map<KstMonth, Map<bigint, Entry[]>>();

  add(row: ResultTallyRow): void {
    const byAuction = this.#cells.get(row.month) ?? new Map<bigint, Entry[]>();
    const entries = byAuction.get(row.auctionAttemptId) ?? [];
    entries.push({
      day: row.day,
      registeredBusinessId: row.registeredBusinessId,
      result: row.result,
      replay: row.replay,
      wonAmount: row.wonAmount,
      winnerPartyId: row.winnerPartyId ?? null,
    });
    byAuction.set(row.auctionAttemptId, entries);
    this.#cells.set(row.month, byAuction);
  }

  /** 고른 기간·사업장의 공고마다 그 사업장들의 줄이다. 사업장을 주지 않으면 칸에 있는 사업장 전부다. 오래된 달부터다. */
  *#auctions(span: ResultSpan, businessIds?: readonly bigint[]): Generator<readonly Entry[]> {
    for (const auction of this.#auctionsByMonth(span, businessIds)) yield auction.entries;
  }

  *#auctionsByMonth(span: ResultSpan, businessIds?: readonly bigint[]): Generator<{
    readonly month: KstMonth;
    readonly auctionAttemptId: bigint;
    readonly entries: readonly Entry[];
  }> {
    const wanted = businessIds === undefined ? null : new Set(businessIds);
    for (const month of kstMonthsBetween(span.fromMonth, span.throughMonth)) {
      for (const [auctionAttemptId, entries] of this.#cells.get(month) ?? []) {
        const picked = wanted === null ? entries : entries.filter((entry) => wanted.has(entry.registeredBusinessId));
        if (picked.length > 0) yield { month, auctionAttemptId, entries: picked };
      }
    }
  }

  /**
   * 고른 기간·사업장이 넣은 공고마다 낙찰 업체다(공고 단위, 오래된 달부터). 낙찰 업체 순위(`winner-ranking`)가 센다 — 같은 칸에서 세므로 같은
   * 구간이면 공고 수가 결과 기간 집계의 `entered`와 같다. 낙찰 업체를 읽지 않은 셈(`withWinner` 없이)이면 모두 null이다.
   */
  auctionWinners(span: ResultSpan, businessIds?: readonly bigint[]): ResultAuctionWinner[] {
    return [...this.#auctionsByMonth(span, businessIds)].map(({ month, auctionAttemptId, entries }) => ({
      month,
      auctionAttemptId,
      winnerPartyId: entries.find((entry) => entry.winnerPartyId !== null && entry.winnerPartyId !== undefined)?.winnerPartyId ?? null,
    }));
  }

  /** 고른 기간·사업장의 공고 단위 숫자다. 줄이 없는 기간은 0건이고 다시 계산한 값은 `none`이다. */
  figures(span: ResultSpan, businessIds?: readonly bigint[]): ResultFigures {
    const tally = emptyTally();
    for (const entries of this.#auctions(span, businessIds)) addAuction(tally, entries);
    return figuresOf(tally);
  }

  /**
   * 고른 달의 날짜마다 공고 단위 숫자다. 넣은 공고가 있는 날만 오래된 날부터 싣는다 — 홈 `이번 달 낙찰` 칸의 날짜 머리와 같은 셈이라 지난달
   * 날짜를 골라도 같은 숫자다. 한 공고의 줄은 모두 같은 개찰 시각이라 날짜 하나에만 든다.
   */
  daysOf(month: KstMonth, businessIds?: readonly bigint[]): { readonly day: KstDate; readonly figures: ResultFigures }[] {
    const byDay = new Map<KstDate, Tally>();
    for (const entries of this.#auctions({ fromMonth: month, throughMonth: month }, businessIds)) {
      const day = entries[0]?.day;
      if (day === undefined) continue;
      const tally = byDay.get(day) ?? emptyTally();
      addAuction(tally, entries);
      byDay.set(day, tally);
    }
    return [...byDay].sort(([left], [right]) => left.localeCompare(right)).map(([day, tally]) => ({ day, figures: figuresOf(tally) }));
  }

  /**
   * 견준 공고에서 센 실제 낙찰과 eatbid 값이었다면의 낙찰이다(홈 `놓쳤지만 eatbid면 낙찰`). 견준 공고가 없으면 null이다 — 0건과 다르다.
   *
   * 낙찰 금액은 낙찰한 사업장의 금액, eatbid 금액은 낙찰인 다시 계산한 값의 금액이다. 한 공고의 다시 계산한 값은 사업장마다 다를 수 있어(사업장별
   * 선정 방식) 낙찰인 값 가운데 가장 낮은 금액을 쓴다 — 같은 공고에서 그 값이면 낙찰이라는 말에 가장 보수적인 금액이다.
   */
  replayComparison(span: ResultSpan, businessIds?: readonly bigint[]): ResultReplayComparison | null {
    let compared = 0;
    let won = 0;
    let replayWon = 0;
    let missed = 0;
    let replayWonMissed = 0;
    const wonAmounts: Money[] = [];
    const replayAmounts: Money[] = [];
    const missedAmounts: Money[] = [];
    for (const entries of this.#auctions(span, businessIds)) {
      const valued = entries.flatMap((entry) => entry.replay.state === "value" ? [entry.replay] : []);
      if (valued.length === 0) continue;
      compared += 1;
      const winner = entries.find((entry) => entry.result === "won");
      if (winner === undefined) missed += 1;
      else {
        won += 1;
        if (winner.wonAmount !== null) wonAmounts.push(winner.wonAmount);
      }
      const replayAmount = lowestAmount(valued.filter((replay) => replay.won).map((replay) => replay.value.amount));
      if (replayAmount === null) continue;
      replayWon += 1;
      replayAmounts.push(replayAmount);
      if (winner === undefined) {
        replayWonMissed += 1;
        missedAmounts.push(replayAmount);
      }
    }
    if (compared === 0) return null;
    return {
      compared,
      won,
      wonAmount: sumKrw(wonAmounts),
      replayWon,
      replayAmount: sumKrw(replayAmounts),
      missed,
      replayWonMissed,
      replayAmountMissed: sumKrw(missedAmounts),
    };
  }
}

/** 금액 가운데 가장 낮은 것이다. 소수 둘째까지의 글을 정수 계수로 견준다. */
function lowestAmount(amounts: readonly Money[]): Money | null {
  let lowest: Money | null = null;
  for (const amount of amounts) {
    if (lowest === null || cents(amount) < cents(lowest)) lowest = amount;
  }
  return lowest;
}

function cents(money: Money): bigint {
  const [whole, fraction = ""] = money.amount.split(".");
  return BigInt(`${whole}${fraction.padEnd(2, "0")}`);
}

/** 기록 구간을 해로 나눈다. 첫 해는 기록 첫 달부터, 마지막 해는 끝 달까지다. 오래된 순이다. */
export function yearSpansOf(span: ResultSpan): ResultSpan[] {
  const firstYear = Number(span.fromMonth.slice(0, 4));
  const lastYear = Number(span.throughMonth.slice(0, 4));
  const years: ResultSpan[] = [];
  for (let year = firstYear; year <= lastYear; year += 1) {
    const text = year.toString().padStart(4, "0");
    years.push({
      fromMonth: year === firstYear ? span.fromMonth : kstMonth(`${text}-01`),
      throughMonth: year === lastYear ? span.throughMonth : kstMonth(`${text}-12`),
    });
  }
  return years;
}

export interface ResultPeriods {
  readonly months: readonly { readonly month: KstMonth; readonly figures: ResultFigures }[];
  readonly years: readonly (ResultSpan & { readonly figures: ResultFigures })[];
  readonly total: ResultSpan & { readonly figures: ResultFigures };
}

/** 기록 구간의 달마다·해마다·전체 숫자다. 0건 달도 빠짐없이 싣는다 — 달 격자가 자료 없는 달을 막는 데 쓴다. */
export function resultPeriodsOf(tallies: ResultTallies, span: ResultSpan, businessIds?: readonly bigint[]): ResultPeriods {
  return {
    months: kstMonthsBetween(span.fromMonth, span.throughMonth)
      .map((month) => ({ month, figures: tallies.figures({ fromMonth: month, throughMonth: month }, businessIds) })),
    years: yearSpansOf(span).map((year) => ({ ...year, figures: tallies.figures(year, businessIds) })),
    total: { ...span, figures: tallies.figures(span, businessIds) },
  };
}
