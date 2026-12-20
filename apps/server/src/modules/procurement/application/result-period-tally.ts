/**
 * @module 책임: 결과 기간 집계의 셈 — 장부 줄 하나(개찰 달·사업장·결과 말·다시 계산한 값)를 달 × 사업장 칸에 더하고, 고른 달 구간과 사업장의
 * 칸을 한 기간의 숫자로 합치며, 기록 구간을 달·해·전체 기간으로 펴는 규칙 — 을 소유한다.
 *
 * 결과 화면의 숫자 줄·달 격자·연도 목록·월별 실적 표와 홈 머리의 증거 숫자가 이 한 셈을 쓴다(ADR 0129 결정 1). 기간마다 따로 세면 같은 달이
 * 화면마다 다른 숫자가 된다 — 결과와 성적이 같은 달을 두 번 세던 일(PDR-0035 배경, 불만 37)이 그것이었다.
 */
import { kstMonthsBetween, kstMonth, type KstMonth } from "../domain/kst-month";
import type { LedgerReplay } from "./auction-ledger-replay";
import type { MyAuctionLedgerResult } from "./my-auction-ledger-result";

/** 장부 줄 하나다. 결과 말과 다시 계산한 값은 결과 장부가 같은 줄에 내는 값 그대로다. */
export interface ResultTallyRow {
  readonly month: KstMonth;
  readonly registeredBusinessId: bigint;
  readonly result: MyAuctionLedgerResult;
  readonly replay: LedgerReplay;
}

/**
 * 다시 계산한 값의 낙찰이다. 값이 있는 공고가 하나도 없으면 `none`이다 — 0건(`counted`의 `won` 0)과 다르다. 재생 기간 밖 달에 0을 그리면
 * "eatbid 값이었어도 0건"으로 읽힌다(PDR-0035 결정 6).
 */
export type ResultReplayFigures =
  | { readonly kind: "counted"; readonly compared: number; readonly won: number; readonly inSample: number }
  | { readonly kind: "none" };

/** 한 기간의 숫자다. 여섯 결과 갈래의 합이 `entered`이고, 같은 달이면 결과 장부 결과 칩(`summary`)과 같은 숫자다. */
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

function addInto(target: Tally, source: Tally): void {
  for (const key of Object.keys(target) as (keyof Tally)[]) target[key] += source[key];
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

/** 한 기간(달·해·전체)이다. 양끝 달을 포함한다. */
export interface ResultSpan {
  readonly fromMonth: KstMonth;
  readonly throughMonth: KstMonth;
}

/**
 * 달 × 사업장 칸이다. 줄은 한 번만 더한다 — 같은 (공고, 사업장)을 두 번 더하지 않는 일은 줄을 만드는 쪽(장부 후보 합치기)이 이미 했다.
 */
export class ResultTallies {
  readonly #cells = new Map<KstMonth, Map<bigint, Tally>>();

  add(row: ResultTallyRow): void {
    const byBusiness = this.#cells.get(row.month) ?? new Map<bigint, Tally>();
    const tally = byBusiness.get(row.registeredBusinessId) ?? emptyTally();
    tally.entered += 1;
    tally[RESULT_FIELD[row.result]] += 1;
    // 실제 낙찰은 값과 상관없이 위에서 세었다. 값이 있는 줄만 비교 표본이다(PDR-0034 결정 3).
    if (row.replay.state === "value") {
      tally.compared += 1;
      if (row.replay.won) tally.replayWon += 1;
      if (row.replay.inSample) tally.inSample += 1;
    }
    byBusiness.set(row.registeredBusinessId, tally);
    this.#cells.set(row.month, byBusiness);
  }

  /** 고른 기간·사업장의 합이다. 사업장을 주지 않으면 칸에 있는 사업장 전부다. 줄이 없는 기간은 0건이고 다시 계산한 값은 `none`이다. */
  figures(span: ResultSpan, businessIds?: readonly bigint[]): ResultFigures {
    const total = emptyTally();
    const wanted = businessIds === undefined ? null : new Set(businessIds);
    for (const month of kstMonthsBetween(span.fromMonth, span.throughMonth)) {
      for (const [registeredBusinessId, tally] of this.#cells.get(month) ?? []) {
        if (wanted === null || wanted.has(registeredBusinessId)) addInto(total, tally);
      }
    }
    return figuresOf(total);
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
export function resultPeriodsOf(tallies: ResultTallies, span: ResultSpan, businessIds?: readonly bigint[]): ResultPeriods {
  return {
    months: kstMonthsBetween(span.fromMonth, span.throughMonth)
      .map((month) => ({ month, figures: tallies.figures({ fromMonth: month, throughMonth: month }, businessIds) })),
    years: yearSpansOf(span).map((year) => ({ ...year, figures: tallies.figures(year, businessIds) })),
    total: { ...span, figures: tallies.figures(span, businessIds) },
  };
}
