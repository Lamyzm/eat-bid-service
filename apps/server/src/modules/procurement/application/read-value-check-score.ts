/**
 * @module 책임: 확인 대상 업체의 활성 재생 성적을 읽어 달마다 eatbid 값을 고르고(학습 값, 없으면 계산식 값) 결론 표지와 영업 준비 판정을
 * 한 번 내리는 use case를 소유한다(#444). 인가(운영자인가)는 controller의 guard가 진다.
 *
 * 달마다 고르는 규칙은 운영자 업체 장부(`GetOperatorFirmLedger`)의 "학습 값, 없으면 계산식 값"과 같다. 요청하면 같은 성적을 모델별 줄과 이번 달
 * 선정으로도 접는다(#1041, `value-check-model-score.ts`) — 같은 읽기 하나에서 두 꼴을 만들어 SQL을 늘리지 않는다.
 */
import type { Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import {
  decideSalesReadiness,
  decideValueCheckVerdict,
  type ReplayFigures,
  type SalesReadinessVerdict,
  type ValueCheckMonth,
  type ValueCheckVerdict,
} from "../domain/value-check-verdict";
import { kstMonth, kstMonthSpan, shiftKstMonth, type KstMonth } from "../domain/kst-month";
import { ProcurementDependencyUnavailable } from "./failures";
import { foldModelScore, type ValueCheckModelScoreView } from "./value-check-model-score";
import type { ValueCheckScoreReader, ValueCheckScoreRecord, ValueCheckScoreRowRecord } from "./value-check-score-reader";

export type ValueCheckMonthEatbid =
  | (ReplayFigures & { readonly state: "value"; readonly kind: "learned" | "formula"; readonly modelVersion: string })
  | { readonly state: "none" };

export interface ValueCheckScoreMonthView {
  readonly month: string;
  readonly auctionCount: number;
  readonly actual: ReplayFigures;
  readonly eatbid: ValueCheckMonthEatbid;
}

export type ValueCheckScoreView =
  | { readonly kind: "none" }
  | {
    readonly kind: "scored";
    readonly buildId: bigint;
    readonly calculationVersion: string;
    readonly computedAt: Temporal.Instant;
    readonly verdict: ValueCheckVerdict;
    readonly salesReadiness: SalesReadinessVerdict;
    readonly months: readonly ValueCheckScoreMonthView[];
    /** `withModels`로 읽었을 때만 있다. */
    readonly models?: ValueCheckModelScoreView;
  };

interface PickedMonth {
  readonly view: ValueCheckScoreMonthView;
  /** 판정 입력이다. 그달 어느 모델도 값을 내지 못했으면 없다. */
  readonly scored: ValueCheckMonth | null;
}

/** 한 달의 줄들(모델마다 하나)에서 K2를 먼저, 없으면 B0를 고른다. 실제 값 숫자는 모델과 상관없이 같은 공고에서 온다. */
export function pickMonth(rows: readonly ValueCheckScoreRowRecord[]): PickedMonth {
  const first = rows[0];
  if (first === undefined) throw new Error("빈 달은 고를 수 없다");
  const chosen = rows.find((row) => row.modelId === "k2" && row.model !== null)
    ?? rows.find((row) => row.modelId === "b0" && row.model !== null);
  const base = { month: first.month, auctionCount: first.auctionCount, actual: first.actual };
  if (chosen === undefined || chosen.model === null) return { view: { ...base, eatbid: { state: "none" } }, scored: null };
  const { modelVersion, winsDifference, amountDifference, ...figures } = chosen.model;
  return {
    view: { ...base, eatbid: { state: "value", kind: chosen.modelId === "k2" ? "learned" : "formula", modelVersion, ...figures } },
    scored: { auctionCount: chosen.auctionCount, model: figures, actual: chosen.actual, winsDifference, amountDifference },
  };
}

/** 한 번에 보는 달 수의 상한이다. 재생 기간의 상한(3년)과 같고, 계약의 `maxValueCheckScoreMonths`와 같은 값이다. */
export const MAX_VALUE_CHECK_SCORE_MONTHS = 36;
/** 범위를 고르지 않았을 때와 이번 달 선정이 보는 달 수다. 선정이 기간 길이에 따라 바뀌지 않게 늘 같은 12달에서 정한다. */
const DEFAULT_MONTHS = 12;

/** 고른 범위가 뒤집혔거나 상한보다 길다. 계약의 형식 검사는 지났지만 화면이 보낼 수 없는 범위라 400으로 막는다. */
export class ValueCheckRangeInvalid extends Error {
  constructor() {
    super("Value check score range is invalid");
  }
}

export interface ValueCheckScoreRead {
  readonly score: ValueCheckScoreView;
  readonly asOf: Temporal.Instant;
}

export interface ValueCheckScoreRange {
  readonly from?: string;
  readonly to?: string;
}

/** 성적 줄의 끝 달에서 `months`달을 거슬러 간 범위다. */
function latestWindow(rows: readonly ValueCheckScoreRowRecord[], months: number): { from: KstMonth; to: KstMonth } {
  const to = kstMonth(rows.reduce((late, row) => row.month > late ? row.month : late, rows[0]?.month ?? ""));
  return { from: shiftKstMonth(to, -(months - 1)), to };
}

function within(record: ValueCheckScoreRecord, window: { from: KstMonth; to: KstMonth }): ValueCheckScoreRecord {
  return { ...record, rows: record.rows.filter((row) => row.month >= window.from && row.month <= window.to) };
}

function byMonth(rows: readonly ValueCheckScoreRowRecord[]): readonly (readonly ValueCheckScoreRowRecord[])[] {
  const groups = new Map<string, ValueCheckScoreRowRecord[]>();
  for (const row of rows) groups.set(row.month, [...(groups.get(row.month) ?? []), row]);
  return [...groups.keys()].sort().map((month) => groups.get(month) ?? []);
}

export class ReadValueCheckScore {
  constructor(private readonly reader: ValueCheckScoreReader, private readonly clock: Clock) {}

  /**
   * `range`가 없으면 성적 끝 달까지 지난 12달이다. 한쪽만 주면 다른 쪽은 성적의 끝 달 또는 12달 앞이다. 이번 달 선정은 범위와 상관없이
   * 늘 끝 12달로 정한다 — 영업 화면에서 3년을 골랐다고 업체가 받는 값의 선정이 달라지면 안 된다.
   */
  read(
    valueCheckTargetId: bigint,
    options: { readonly withModels?: boolean; readonly range?: ValueCheckScoreRange } = {},
  ): Effect.Effect<ValueCheckScoreRead, ProcurementDependencyUnavailable | ValueCheckRangeInvalid> {
    const asOf = this.clock.now();
    const range = options.range ?? {};
    if (range.from !== undefined && range.to !== undefined) {
      const span = kstMonthSpan(kstMonth(range.from), kstMonth(range.to));
      if (span < 1 || span > MAX_VALUE_CHECK_SCORE_MONTHS) return Effect.fail(new ValueCheckRangeInvalid());
    }
    return Effect.tryPromise({
      try: () => this.reader.readActive(valueCheckTargetId),
      catch: (cause) => new ProcurementDependencyUnavailable(cause),
    }).pipe(Effect.flatMap((full): Effect.Effect<ValueCheckScoreRead, ValueCheckRangeInvalid> => {
      if (full === null || full.rows.length === 0) return Effect.succeed({ score: { kind: "none" } as const, asOf });
      const latest = latestWindow(full.rows, DEFAULT_MONTHS);
      const to = range.to === undefined ? latest.to : kstMonth(range.to);
      const from = range.from === undefined ? shiftKstMonth(to, -(DEFAULT_MONTHS - 1)) : kstMonth(range.from);
      if (kstMonthSpan(from, to) > MAX_VALUE_CHECK_SCORE_MONTHS) return Effect.fail(new ValueCheckRangeInvalid());
      const record = within(full, { from, to });
      if (record.rows.length === 0) return Effect.succeed({ score: { kind: "none" } as const, asOf });
      const picked = byMonth(record.rows).map(pickMonth);
      const scored = picked.flatMap((month) => month.scored === null ? [] : [month.scored]);
      return Effect.succeed({
        asOf,
        score: {
          kind: "scored",
          buildId: record.buildId,
          calculationVersion: record.calculationVersion,
          computedAt: record.computedAt,
          verdict: decideValueCheckVerdict(scored),
          salesReadiness: decideSalesReadiness(scored),
          months: picked.map((month) => month.view),
          ...options.withModels === true ? { models: foldModelScore(record, asOf, within(full, latest)) } : {},
        },
      } as const);
    }));
  }
}
