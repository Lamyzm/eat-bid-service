/**
 * @module 책임: 확인 대상 성적 view(요청하면 모델별 줄·이번 달 선정까지)를 공개 V1 응답으로 직렬화하는 순수 presenter다(#444, #1041).
 * 금액은 통화를 단 exact decimal 그대로 옮긴다.
 */
import type {
  ValueCheckModelMonth,
  ValueCheckModelScore,
  ValueCheckScoreMonth,
  ValueCheckScoreV1Response,
} from "@eatbid/contracts";
import type { Money, Temporal } from "@eatbid/domain";

import { bigintText, instantText } from "../../../../platform/http/wire";
import type { ValueCheckScoreMonthView, ValueCheckScoreView } from "../../application/read-value-check-score";
import type { ValueCheckModelMonthView, ValueCheckModelScoreView } from "../../application/value-check-model-score";
import { SELECTABLE_VALUE_MODELS } from "../../domain/value-model-selection";
import type { ReplayFigures } from "../../domain/value-check-verdict";

function moneyWire(value: Money): { amount: string; currency: "KRW" } {
  return { amount: value.amount, currency: value.currency };
}

function replayWire(value: ReplayFigures) {
  return { replayWins: value.replayWins, replayAmount: moneyWire(value.replayAmount), expectedWins: value.expectedWins };
}

function monthWire(month: ValueCheckScoreMonthView): ValueCheckScoreMonth {
  const { eatbid } = month;
  return {
    month: month.month,
    auctionCount: month.auctionCount,
    actual: replayWire(month.actual),
    eatbid: eatbid.state === "none"
      ? { state: "none", reason: "not-computed" }
      : { state: "value", kind: eatbid.kind, modelVersion: eatbid.modelVersion, ...replayWire(eatbid) },
  };
}

function modelMonthWire(month: ValueCheckModelMonthView): ValueCheckModelMonth {
  return {
    month: month.month,
    auctionCount: month.auctionCount,
    actual: replayWire(month.actual),
    models: month.models.map((cell) => cell.state === "none"
      ? { state: "none", modelId: cell.modelId, reason: cell.reason }
      : { state: "value", modelId: cell.modelId, modelVersion: cell.modelVersion, ...replayWire(cell) }),
  };
}

function modelScoreWire(view: ValueCheckModelScoreView): ValueCheckModelScore {
  const { selection } = view;
  return {
    selection: {
      month: selection.month,
      modelId: selection.modelId,
      reason: selection.reason,
      windowFrom: selection.windowFrom,
      windowTo: selection.windowTo,
      windowAuctionCount: selection.windowAuctionCount,
      // 등록부 차례로 배열에 옮긴다. 계약은 모델 id를 열린 글로 받으므로 객체 key가 아니라 배열이다.
      windowWins: SELECTABLE_VALUE_MODELS.map((modelId) => ({ modelId, replayWins: selection.windowWins[modelId] })),
      ruleVersion: selection.ruleVersion,
    },
    verdict: { mark: view.verdict.mark, months: view.verdict.months, auctions: view.verdict.auctions },
    salesReadiness: { readiness: view.salesReadiness.readiness, multiplier: multiplierText(view.salesReadiness.multiplier) },
    months: view.months.map(modelMonthWire),
  };
}

/** 배수는 소수 둘째 자리 글로 낸다. 판정 문턱(1.15·1.3)을 읽기에 충분하고, 부동소수 꼬리를 wire에 싣지 않는다. */
function multiplierText(multiplier: number | null): string | null {
  return multiplier === null || !Number.isFinite(multiplier) || multiplier < 0 ? null : multiplier.toFixed(2);
}

export function toValueCheckScoreResponse(
  valueCheckTargetId: bigint,
  record: { readonly score: ValueCheckScoreView; readonly asOf: Temporal.Instant },
): ValueCheckScoreV1Response {
  const { score } = record;
  const base = { valueCheckTargetId: bigintText(valueCheckTargetId), asOf: instantText(record.asOf) };
  if (score.kind === "none") return { ...base, score: { kind: "none" } };
  return {
    ...base,
    score: {
      kind: "scored",
      buildId: bigintText(score.buildId),
      calculationVersion: score.calculationVersion,
      computedAt: instantText(score.computedAt),
      verdict: { mark: score.verdict.mark, months: score.verdict.months, auctions: score.verdict.auctions },
      salesReadiness: { readiness: score.salesReadiness.readiness, multiplier: multiplierText(score.salesReadiness.multiplier) },
      months: score.months.map(monthWire),
      ...score.models === undefined ? {} : { models: modelScoreWire(score.models) },
    },
  };
}
