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
import { ProcurementDependencyUnavailable } from "./failures";
import { foldModelScore, type ValueCheckModelScoreView } from "./value-check-model-score";
import type { ValueCheckScoreReader, ValueCheckScoreRowRecord } from "./value-check-score-reader";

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

function byMonth(rows: readonly ValueCheckScoreRowRecord[]): readonly (readonly ValueCheckScoreRowRecord[])[] {
  const groups = new Map<string, ValueCheckScoreRowRecord[]>();
  for (const row of rows) groups.set(row.month, [...(groups.get(row.month) ?? []), row]);
  return [...groups.keys()].sort().map((month) => groups.get(month) ?? []);
}

export class ReadValueCheckScore {
  constructor(private readonly reader: ValueCheckScoreReader, private readonly clock: Clock) {}

  read(valueCheckTargetId: bigint, options: { readonly withModels?: boolean } = {}): Effect.Effect<
    { readonly score: ValueCheckScoreView; readonly asOf: Temporal.Instant },
    ProcurementDependencyUnavailable
  > {
    const asOf = this.clock.now();
    return Effect.tryPromise({
      try: () => this.reader.readActive(valueCheckTargetId),
      catch: (cause) => new ProcurementDependencyUnavailable(cause),
    }).pipe(Effect.map((record) => {
      if (record === null || record.rows.length === 0) return { score: { kind: "none" } as const, asOf };
      const picked = byMonth(record.rows).map(pickMonth);
      const scored = picked.flatMap((month) => month.scored === null ? [] : [month.scored]);
      return {
        asOf,
        score: {
          kind: "scored",
          buildId: record.buildId,
          calculationVersion: record.calculationVersion,
          computedAt: record.computedAt,
          verdict: decideValueCheckVerdict(scored),
          salesReadiness: decideSalesReadiness(scored),
          months: picked.map((month) => month.view),
          ...options.withModels === true ? { models: foldModelScore(record, asOf) } : {},
        },
      } as const;
    }));
  }
}
