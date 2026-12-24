/**
 * @module 책임: 업체 하나의 활성 재생 성적을 읽어 이번 달(KST) `이번 달 선정` 모델과 그 근거(창 6달 모델별 재생 낙찰, 성적 build·계산
 * 판·계산 시각)를 내는 use case를 소유한다(ADR 0124).
 *
 * 규칙은 도메인 `selectValueModel`이 소유하고, 여기서는 mart 줄을 규칙의 입력으로 옮기고 근거를 붙인다. 성적이 없는 업체(아직 계산 전,
 * 대상이 아님)도 답이 있다 — 기록이 적어 전국 1등이다. 그래서 성적이 없다는 것이 값이 없다는 뜻이 되지 않는다.
 */
import type { Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import { kstMonthOf } from "../domain/kst-month";
import {
  SELECTABLE_VALUE_MODELS,
  selectValueModel,
  type MonthModelWins,
  type SelectableValueModel,
  type ValueModelSelection,
} from "../domain/value-model-selection";
import { ProcurementDependencyUnavailable } from "./failures";
import { ValueCheckScoreRowsInvalid, type ValueCheckScoreReader, type ValueCheckScoreRecord } from "./value-check-score-reader";

export interface ValueModelSelectionView {
  readonly selection: ValueModelSelection;
  /** 선정에 쓴 성적의 계보다. 성적이 아직 없으면 null이다(그때 선정은 `few-records`). */
  readonly score: null | {
    readonly buildId: bigint;
    readonly calculationVersion: string;
    readonly computedAt: Temporal.Instant;
  };
  readonly asOf: Temporal.Instant;
}

const SELECTABLE = new Set<string>(SELECTABLE_VALUE_MODELS);

export function monthModelWinsOf(record: ValueCheckScoreRecord | null): readonly MonthModelWins[] {
  if (record === null) return [];
  return record.rows.flatMap((row) => SELECTABLE.has(row.modelId)
    ? [{
      month: row.month,
      modelId: row.modelId as SelectableValueModel,
      replayWins: row.model?.replayWins ?? null,
      auctionCount: row.auctionCount,
    }]
    : []);
}

export class DecideValueModelSelection {
  constructor(private readonly reader: ValueCheckScoreReader, private readonly clock: Clock) {}

  /**
   * 업체 묶음의 선정을 성적 한 번 읽기로 낸다(ADR 0125). 성적이 없는 업체도 답이 있다(기록이 적어 전국 1등). 성적 줄이 계약을 어긴 업체는 선정을
   * 지어내지 않고 그 까닭(`ValueCheckScoreRowsInvalid`)을 그대로 돌려준다(#1323).
   */
  decideFirms(
    supplierPartyIds: readonly bigint[],
  ): Effect.Effect<ReadonlyMap<bigint, ValueModelSelectionView | ValueCheckScoreRowsInvalid>, ProcurementDependencyUnavailable> {
    const asOf = this.clock.now();
    return Effect.tryPromise({
      try: () => this.reader.readActiveForFirms(supplierPartyIds),
      catch: (cause) => new ProcurementDependencyUnavailable(cause),
    }).pipe(Effect.map((records) => new Map(supplierPartyIds.map((id) => {
      const record = records.get(id) ?? null;
      return [id, record instanceof ValueCheckScoreRowsInvalid ? record : viewOf(record, asOf)] as const;
    }))));
  }

  decide(supplierPartyId: bigint): Effect.Effect<ValueModelSelectionView, ProcurementDependencyUnavailable> {
    const asOf = this.clock.now();
    return Effect.tryPromise({
      try: () => this.reader.readActiveForFirm(supplierPartyId),
      catch: (cause) => new ProcurementDependencyUnavailable(cause),
    }).pipe(Effect.map((record) => viewOf(record, asOf)));
  }
}

function viewOf(record: ValueCheckScoreRecord | null, asOf: Temporal.Instant): ValueModelSelectionView {
  return {
    selection: selectValueModel(monthModelWinsOf(record), kstMonthOf(asOf)),
    score: record === null
      ? null
      : { buildId: record.buildId, calculationVersion: record.calculationVersion, computedAt: record.computedAt },
    asOf,
  };
}
