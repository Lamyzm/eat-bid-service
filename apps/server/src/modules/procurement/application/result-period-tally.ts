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
import type { Money, Temporal } from "@eatbid/domain";

import type { KstDate } from "../domain/kst-day";
import { kstMonthsBetween, kstMonth, type KstMonth } from "../domain/kst-month";
import { sumKrw } from "../domain/krw-sum";
import type { SelectableValueModel } from "../domain/value-model-selection";
import type { LedgerReplay } from "./auction-ledger-replay";
import type { LedgerOwnBid, LedgerValue } from "./auction-ledger-row";
import { auctionResultOf } from "./auction-representative";
import { replayComparisonOf } from "./replay-comparison";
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
  /**
   * 방식마다 그 방식만 본 다시 계산한 값이다(값 방식 집계, #1241). 선정 값(`replay`)과 달리 B0로 물러서지 않는다. 방식 값을 읽지 않은 셈이면
   * 없다.
   */
  readonly models?: ReadonlyMap<SelectableValueModel, LedgerReplay>;
  /**
   * 개찰 시각, 이 사업장의 투찰, 공고 하한과 낙찰 값이다(장부 줄과 같은 값). 결과 공고 목록·점 그림·아깝게 놓친 공고가 읽는다(#1244). 홈 줄처럼
   * 숫자만 세는 셈은 싣지 않는다.
   */
  readonly openedAt?: Temporal.Instant;
  readonly own?: LedgerOwnBid | null;
  readonly floor?: LedgerValue | null;
  readonly winning?: LedgerValue | null;
}

/**
 * 다시 계산한 값의 낙찰이다. 값이 있는 공고가 하나도 없으면 `none`이다 — 0건(`counted`의 `won` 0)과 다르다. 재생 기간 밖 달에 0을 그리면
 * "eatbid 값이었어도 0건"으로 읽힌다(PDR-0035 결정 6).
 */
export type ResultReplayFigures =
  | { readonly kind: "counted"; readonly compared: number; readonly won: number; readonly inSample: number }
  | { readonly kind: "none" };

/** 한 기간의 숫자다. 여섯 결과 갈래의 합이 `entered`다. `wonAmount`는 낙찰 금액을 물은 셈(`withAmount`)에만 있다. */
export interface ResultFigures {
  readonly entered: number;
  readonly won: number;
  readonly aboveFloor: number;
  readonly belowFloor: number;
  readonly failed: number;
  readonly unknown: number;
  readonly rosterPending: number;
  readonly replay: ResultReplayFigures;
  readonly wonAmount?: Money;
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
  /** 낙찰 금액을 물은 셈에서만 모은다. */
  wonAmounts: Money[] | null;
}

const RESULT_FIELD: Readonly<Record<MyAuctionLedgerResult, Exclude<keyof Tally, "wonAmounts">>> = {
  won: "won",
  "above-floor": "aboveFloor",
  "below-floor": "belowFloor",
  failed: "failed",
  unknown: "unknown",
  "roster-pending": "rosterPending",
};

function emptyTally(withAmount = false): Tally {
  return { entered: 0, won: 0, aboveFloor: 0, belowFloor: 0, failed: 0, unknown: 0, rosterPending: 0, compared: 0, replayWon: 0, inSample: 0, wonAmounts: withAmount ? [] : null };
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
    ...(tally.wonAmounts === null ? {} : { wonAmount: sumKrw(tally.wonAmounts) }),
  };
}

/** 칸에 담긴 줄 하나다. 공고·달은 칸의 열쇠다. */
export type ResultTallyEntry = Pick<
  ResultTallyRow,
  "day" | "registeredBusinessId" | "result" | "replay" | "wonAmount" | "winnerPartyId" | "models" | "openedAt" | "own" | "floor" | "winning"
>;
type Entry = ResultTallyEntry;

/** 고른 기간·사업장의 공고 하나와 그 사업장들의 줄이다. */
export interface ResultTallyAuction {
  readonly month: KstMonth;
  readonly auctionAttemptId: bigint;
  readonly entries: readonly ResultTallyEntry[];
}

/** 고른 기간·사업장의 공고 하나다. 낙찰 업체 순위가 달 순서로 더한다. */
export interface ResultAuctionWinner {
  readonly month: KstMonth;
  readonly auctionAttemptId: bigint;
  /** 낙찰 업체를 모르거나 결과가 낙찰이 아니면 null이다. */
  readonly winnerPartyId: bigint | null;
}

/**
 * 공고 하나를 칸에 더한다. 다시 계산한 값은 사업장 줄 가운데 하나라도 값이 있으면 견준 공고이고, 하나라도 낙찰이면 낙찰이다. 낙찰 금액은 낙찰한
 * 사업장의 금액이고 모르면 수에만 든다(값 방식 집계 `wonAmount`와 같다).
 */
function addAuction(tally: Tally, entries: readonly Pick<Entry, "result" | "replay" | "wonAmount">[]): void {
  tally.entered += 1;
  const result = auctionResultOf(entries);
  tally[RESULT_FIELD[result]] += 1;
  const wonAmount = result === "won" ? entries.find((entry) => entry.result === "won")?.wonAmount ?? null : null;
  if (tally.wonAmounts !== null && wonAmount !== null) tally.wonAmounts.push(wonAmount);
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
  const byAuction = new Map<bigint, Pick<Entry, "result" | "replay" | "wonAmount">[]>();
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
      ...(row.models === undefined ? {} : { models: row.models }),
      ...(row.openedAt === undefined ? {} : { openedAt: row.openedAt }),
      ...(row.own === undefined ? {} : { own: row.own }),
      ...(row.floor === undefined ? {} : { floor: row.floor }),
      ...(row.winning === undefined ? {} : { winning: row.winning }),
    });
    byAuction.set(row.auctionAttemptId, entries);
    this.#cells.set(row.month, byAuction);
  }

  /** 고른 기간·사업장의 공고마다 그 사업장들의 줄이다. 사업장을 주지 않으면 칸에 있는 사업장 전부다. 오래된 달부터다. */
  *#auctions(span: ResultSpan, businessIds?: readonly bigint[]): Generator<readonly Entry[]> {
    for (const auction of this.auctions(span, businessIds)) yield auction.entries;
  }

  /** 고른 기간·사업장의 공고와 그 줄이다(오래된 달부터). 칸을 다른 셈(eatbid 값 비교, `replay-comparison`)이 읽는 길이다. */
  *auctions(span: ResultSpan, businessIds?: readonly bigint[]): Generator<ResultTallyAuction> {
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
    return [...this.auctions(span, businessIds)].map(({ month, auctionAttemptId, entries }) => ({
      month,
      auctionAttemptId,
      winnerPartyId: entries.find((entry) => entry.winnerPartyId !== null && entry.winnerPartyId !== undefined)?.winnerPartyId ?? null,
    }));
  }

  /** 고른 기간·사업장의 공고 단위 숫자다. 줄이 없는 기간은 0건이고 다시 계산한 값은 `none`이다. `withAmount`면 낙찰 금액 합을 더한다. */
  figures(span: ResultSpan, businessIds?: readonly bigint[], withAmount = false): ResultFigures {
    const tally = emptyTally(withAmount);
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
   * 셈 규칙은 `replay-comparison`이 소유한다. 방식을 주지 않으면 그 달 선정 값이다.
   */
  replayComparison(span: ResultSpan, businessIds?: readonly bigint[]): ResultReplayComparison | null {
    return replayComparisonOf(this.auctions(span, businessIds), "selected");
  }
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
export function resultPeriodsOf(tallies: ResultTallies, span: ResultSpan, businessIds?: readonly bigint[], withAmount = false): ResultPeriods {
  return {
    months: kstMonthsBetween(span.fromMonth, span.throughMonth)
      .map((month) => ({ month, figures: tallies.figures({ fromMonth: month, throughMonth: month }, businessIds, withAmount) })),
    years: yearSpansOf(span).map((year) => ({ ...year, figures: tallies.figures(year, businessIds, withAmount) })),
    total: { ...span, figures: tallies.figures(span, businessIds, withAmount) },
  };
}
