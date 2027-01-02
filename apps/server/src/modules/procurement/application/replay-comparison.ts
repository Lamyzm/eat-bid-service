/**
 * @module 책임: 견준 공고에서 실제 낙찰과 eatbid 값이었다면의 낙찰을 세는 규칙 — 견준 공고·놓친 공고의 분모, 공고마다 가장 낮은 낙찰 값 하나,
 * 방식 고르기(그 달 선정 또는 방식 하나) — 을 소유한다(PDR-0038 결정 9, #1240·#1241).
 *
 * 결과 갈래 셈(`result-period-tally`)과 나눈 까닭: 결과 갈래는 장부 결과 말이 바뀔 때, 이 비교는 eatbid 값의 정의(방식·금액)가 바뀔 때 바뀐다.
 * 같은 칸(`ResultTallies.auctions`)을 읽으므로 같은 구간이면 같은 공고를 센다.
 */
import type { Money } from "@eatbid/domain";

import type { LongComputation } from "../../../platform/event-loop/long-computation";
import { sumKrw } from "../domain/krw-sum";
import type { KstDate } from "../domain/kst-day";
import { kstMonthsBetween, type KstMonth } from "../domain/kst-month";
import type { SelectableValueModel } from "../domain/value-model-selection";
import { REPLAY_NOT_COMPUTED, type LedgerReplay } from "./auction-ledger-replay";
import type { LedgerValue } from "./auction-ledger-row";
import type { ResultSpan, ResultTallies, ResultTallyAuction, ResultTallyEntry } from "./result-period-tally";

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

/** 어느 다시 계산한 값으로 견줄지다. `selected`는 그 달 선정 값(장부 `include=replay`와 같음), 나머지는 그 방식 줄만이다. */
export type ReplayPick = "selected" | SelectableValueModel;

/**
 * 줄 하나의 고른 방식 값이다. `selected`는 그 달 선정 값, 나머지는 그 방식 줄만이고 없으면 계산 전이다(B0로 물러서지 않는다). 값 방식 집계·결과
 * 공고 목록·점 그림이 이 한 규칙을 쓴다 — 셋이 다르게 고르면 목록의 비교 건수가 값 방식 집계와 어긋난다.
 */
export function pickedReplay(entry: ResultTallyEntry, pick: ReplayPick): LedgerReplay {
  return pick === "selected" ? entry.replay : entry.models?.get(pick) ?? REPLAY_NOT_COMPUTED;
}

/**
 * 그 달 선정 값이 모두 한 방식의 값과 같으면 그 방식이다. 달이나 사업장마다 방식이 다르거나, 사업장끼리 나눈 값이거나(ADR 0148), 선정 값이 하나도 없으면
 * null이다. 낙찰 여부까지 견준다 — 같은 값이라도 형제 사업장이 나눈 값을 넣은 것으로 세면 낙찰이 달라져 두 줄의 숫자가 갈린다. 한쪽에만 값이 있는 줄도
 * 다른 것이다.
 */
export async function selectedSourceOf(work: LongComputation, auctions: Iterable<ResultTallyAuction>): Promise<SelectableValueModel | null> {
  const all = await work.map(auctions, (auction) => auction);
  const source = await firstModelOf(work, all);
  // 전국 규칙으로 받은 번호표의 값은 견줄 방식 줄이 없다.
  if (source === undefined || source === "national") return null;
  for (const { entries } of all) {
    if (work.due()) await work.turn();
    if (!entries.every((entry) => sameReplay(entry.replay, pickedReplay(entry, source)))) return null;
  }
  return source;
}

/** 처음 나오는 선정 값의 방식이다. */
async function firstModelOf(work: LongComputation, auctions: readonly ResultTallyAuction[]) {
  for (const { entries } of auctions) {
    if (work.due()) await work.turn();
    for (const { replay } of entries) if (replay.state === "value") return replay.modelId;
  }
  return undefined;
}

function sameReplay(left: LedgerReplay, right: LedgerReplay): boolean {
  if (left.state !== "value" || right.state !== "value") return left.state === right.state;
  return left.value.rate === right.value.rate && left.won === right.won;
}

/** 공고 하나를 견준 결과다. 견준 공고(고른 값이 하나라도 있는 공고)만 낸다. */
export interface AuctionComparison {
  readonly month: KstMonth;
  /** 개찰 KST 날짜다. 놓친 공고 목록이 날짜 늦은 순으로 놓는다. */
  readonly day: KstDate;
  readonly auctionAttemptId: bigint;
  /** 내 사업장 가운데 실제로 낙찰한 줄이다. 없으면 놓친 공고다. */
  readonly winner: ResultTallyEntry | undefined;
  /**
   * 그 값이었다면 낙찰인 값이다. 사업장마다 값이 다를 수 있어(사업장별 선정·업체별 모형) 낙찰인 값 가운데 금액이 가장 낮은 값 하나다 — 같은
   * 공고에서 그 값이면 낙찰이라는 말에 가장 보수적인 금액이다. 낙찰인 값이 없으면 null이다.
   */
  readonly replayWin: LedgerValue | null;
}

/** 공고 하나를 견준다. 견준 공고가 아니면 null이다. */
export function comparisonOf({ month, auctionAttemptId, entries }: ResultTallyAuction, pick: ReplayPick): AuctionComparison | null {
  const valued = entries.flatMap((entry) => {
    const replay = pickedReplay(entry, pick);
    return replay.state === "value" ? [replay] : [];
  });
  const day = entries[0]?.day;
  if (valued.length === 0 || day === undefined) return null;
  return {
    month,
    day,
    auctionAttemptId,
    winner: entries.find((entry) => entry.result === "won"),
    replayWin: lowestValue(valued.filter((replay) => replay.won).map((replay) => replay.value)),
  };
}

/**
 * 견준 공고에서 센 실제 낙찰과 eatbid 값이었다면의 낙찰이다. 견준 공고가 없으면 null이다 — 0건과 다르다.
 *
 * - `won`·`missed`는 견준 공고 안에서 센다(`missed` = `compared` − `won`). 낙찰 금액은 낙찰한 사업장의 금액이고 모르면 수에만 든다.
 * - `replayWon`은 실제 결과와 상관없이 센다. `replayWonMissed`는 놓친 공고 가운데 그 값이었다면 낙찰인 공고다.
 */
export async function replayComparisonOf(work: LongComputation, auctions: Iterable<ResultTallyAuction>, pick: ReplayPick): Promise<ResultReplayComparison | null> {
  let compared = 0;
  let won = 0;
  let replayWon = 0;
  let replayWonMissed = 0;
  const wonAmounts: Money[] = [];
  const replayAmounts: Money[] = [];
  const missedAmounts: Money[] = [];
  for (const auction of auctions) {
    if (work.due()) await work.turn();
    const comparison = comparisonOf(auction, pick);
    if (comparison === null) continue;
    compared += 1;
    if (comparison.winner !== undefined) {
      won += 1;
      if (comparison.winner.wonAmount !== null) wonAmounts.push(comparison.winner.wonAmount);
    }
    if (comparison.replayWin === null) continue;
    replayWon += 1;
    replayAmounts.push(comparison.replayWin.amount);
    if (comparison.winner === undefined) {
      replayWonMissed += 1;
      missedAmounts.push(comparison.replayWin.amount);
    }
  }
  if (compared === 0) return null;
  return {
    compared,
    won,
    wonAmount: sumKrw(wonAmounts),
    replayWon,
    replayAmount: sumKrw(replayAmounts),
    missed: compared - won,
    replayWonMissed,
    replayAmountMissed: sumKrw(missedAmounts),
  };
}

/** 견준 공고에서 센 실제 낙찰 수다. 홈과 공고 상세의 `내 낙찰`(`selected`)과 같은 셈이고, 달은 구간의 달을 0건도 빠짐없이 싣는다. */
export async function comparedWonOf(work: LongComputation, tallies: Pick<ResultTallies, "auctions">, span: ResultSpan) {
  const wonIn = async (period: ResultSpan) => (await replayComparisonOf(work, tallies.auctions(period), "selected"))?.won ?? 0;
  return {
    total: await wonIn(span),
    months: await work.map(kstMonthsBetween(span.fromMonth, span.throughMonth), async (month) =>
      ({ month, won: await wonIn({ fromMonth: month, throughMonth: month }) })),
  };
}

/** 값 가운데 금액이 가장 낮은 것이다. 소수 둘째까지의 글을 정수 계수로 견준다. */
function lowestValue(values: readonly LedgerValue[]): LedgerValue | null {
  let lowest: LedgerValue | null = null;
  for (const value of values) {
    if (lowest === null || cents(value.amount) < cents(lowest.amount)) lowest = value;
  }
  return lowest;
}

function cents(money: Money): bigint {
  const [whole, fraction = ""] = money.amount.split(".");
  return BigInt(`${whole}${fraction.padEnd(2, "0")}`);
}
