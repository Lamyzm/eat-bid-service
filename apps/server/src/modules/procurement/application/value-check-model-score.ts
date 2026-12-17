/**
 * @module 책임: 한 업체의 활성 재생 성적 줄을 모델별 달 표(실제와 K2·V6·B0 각각의 재생 숫자, 값을 내지 못한 이유)와 이번 달 선정, 선정 모델
 * 기준 판정으로 접는 규칙을 소유한다(#1041). 영업 상담에서 운영자가 업체에게 "이 값을 넣었다면 낙찰"을 모델마다 보여 주는 재료다.
 *
 * 판정을 선정 모델 줄로 내리는 까닭은 그 업체가 이번 달 받는 값이 선정 모델이라서다. 선정은 같은 성적의 최근 6달로 정하므로 판정 기간과
 * 겹쳐 낙관 쪽으로 기운다 — 그래도 문턱(1.5·√)이 운 범위의 1등 바꿈을 막아 대부분 업체는 전국 1등(K2)에 머문다(ADR 0124 실측: 바뀌는
 * 업체 약 2%). 모델별 숫자는 판정과 따로 모두 내므로 화면은 선정이 아닌 모델의 성적도 숨기지 않는다.
 */
import type { Temporal } from "@eatbid/domain";

import { kstMonthOf } from "../domain/kst-month";
import {
  decideSalesReadiness,
  decideValueCheckVerdict,
  type ReplayFigures,
  type SalesReadinessVerdict,
  type ValueCheckMonth,
  type ValueCheckVerdict,
} from "../domain/value-check-verdict";
import { SELECTABLE_VALUE_MODELS, selectValueModel, type ValueModelSelection } from "../domain/value-model-selection";
import { monthModelWinsOf } from "./decide-value-model-selection";
import type { ValueCheckScoreRecord, ValueCheckScoreRowRecord, ValueModelId } from "./value-check-score-reader";

export type ValueCheckModelCellView =
  | (ReplayFigures & { readonly state: "value"; readonly modelId: ValueModelId; readonly modelVersion: string })
  | { readonly state: "none"; readonly modelId: ValueModelId; readonly reason: "below-memory-minimum" | "no-model" };

export interface ValueCheckModelMonthView {
  readonly month: string;
  readonly auctionCount: number;
  readonly actual: ReplayFigures;
  readonly models: readonly ValueCheckModelCellView[];
}

export interface ValueCheckModelScoreView {
  readonly selection: ValueModelSelection;
  readonly verdict: ValueCheckVerdict;
  readonly salesReadiness: SalesReadinessVerdict;
  readonly months: readonly ValueCheckModelMonthView[];
}

/** 등록부 차례다(값 모델 장부). 선정 후보 차례와 같다. */
const MODEL_ORDER: readonly ValueModelId[] = SELECTABLE_VALUE_MODELS;

function cellOf(row: ValueCheckScoreRowRecord): ValueCheckModelCellView {
  if (row.model === null) {
    // 숫자가 빠진 `computed` 줄은 DB check가 막는다. reader가 값 없음으로 읽은 그런 줄은 모형 없음이 아니므로 기억 모자람 쪽에 둔다.
    return { state: "none", modelId: row.modelId, reason: row.outcome === "no-model" ? "no-model" : "below-memory-minimum" };
  }
  const { modelVersion, winsDifference: _wins, amountDifference: _amount, ...figures } = row.model;
  return { state: "value", modelId: row.modelId, modelVersion, ...figures };
}

function monthOf(rows: readonly ValueCheckScoreRowRecord[]): ValueCheckModelMonthView {
  const first = rows[0];
  if (first === undefined) throw new Error("빈 달은 접을 수 없다");
  const ordered = [...rows].sort((left, right) => MODEL_ORDER.indexOf(left.modelId) - MODEL_ORDER.indexOf(right.modelId));
  // 실제 값 숫자는 모델과 상관없이 같은 공고에서 온다.
  return { month: first.month, auctionCount: first.auctionCount, actual: first.actual, models: ordered.map(cellOf) };
}

function verdictMonth(row: ValueCheckScoreRowRecord): ValueCheckMonth | null {
  if (row.model === null) return null;
  const { modelVersion: _version, winsDifference, amountDifference, ...model } = row.model;
  return { auctionCount: row.auctionCount, model, actual: row.actual, winsDifference, amountDifference };
}

/**
 * `record`는 화면이 고른 범위의 줄이고, `selectionRecord`는 이번 달 선정을 정할 끝 12달의 줄이다. 선정은 고른 범위와 상관없이 같아야
 * 해서 따로 받는다. 판정은 고른 범위의 선정 모델 줄로 낸다.
 */
export function foldModelScore(
  record: ValueCheckScoreRecord,
  asOf: Temporal.Instant,
  selectionRecord: ValueCheckScoreRecord = record,
): ValueCheckModelScoreView {
  const groups = new Map<string, ValueCheckScoreRowRecord[]>();
  for (const row of record.rows) groups.set(row.month, [...(groups.get(row.month) ?? []), row]);
  const months = [...groups.keys()].sort().map((month) => monthOf(groups.get(month) ?? []));
  const selection = selectValueModel(monthModelWinsOf(selectionRecord), kstMonthOf(asOf));
  const scored = record.rows
    .filter((row) => row.modelId === selection.modelId)
    .flatMap((row) => {
      const month = verdictMonth(row);
      return month === null ? [] : [month];
    });
  return {
    selection,
    verdict: decideValueCheckVerdict(scored),
    salesReadiness: decideSalesReadiness(scored),
    months,
  };
}
