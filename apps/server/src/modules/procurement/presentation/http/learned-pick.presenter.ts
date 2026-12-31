/** @module 책임: 학습 맞춤 결정과 공고 한 줄의 학습 맞춤 업체 칸을 오늘 투찰 공개 응답의 머리·칸으로 직렬화하는 순수 presenter다. */
import { moneyCodec, type BidBoardLearnedFirmCellWire, type BidBoardLearnedPickWire } from "@eatbid/contracts";
import { z } from "zod";

import { baseRelativeBidRateWire, bigintText, instantText } from "../../../../platform/http/wire";
import type { LearnedFirmCellRecord, LearnedPickDecision } from "../../application/decide-learned-pick";
import type { LearnedPickModelRecord } from "../../application/learned-pick-reader";
import { LEARNED_PICK_CONFIRMATION, learnedPickVersion } from "../../domain/learned-pick-table";

/**
 * 응답에 싣는 모형 수의 상한이다. 모형이 바뀌어도 앞서 만든 값은 마감까지 남으므로(ADR 0148 결정 2) 마감 전 공고의 값은 이번 달과 앞 달 모형에서 나온다.
 * 같은 달을 다시 학습해 셋을 넘으면 오래된 것부터 뺀다.
 */
const MAX_MODELS = 3;

export function learnedPositionWire(position: Extract<LearnedFirmCellRecord, { state: "learned" }>["position"]) {
  return { amount: z.encode(moneyCodec, position.amount), baseRelativeRate: baseRelativeBidRateWire(position.baseRelativeRate) };
}

export function learnedFirmCellWire(cell: LearnedFirmCellRecord): BidBoardLearnedFirmCellWire {
  switch (cell.state) {
    case "learned":
      return { state: "learned", version: learnedPickVersion(cell.model.sha256), position: learnedPositionWire(cell.position) };
    case "fallback":
      return { state: "fallback", fallbackReason: cell.reason, position: learnedPositionWire(cell.position) };
    case "not-applicable":
      return { state: "not-applicable", fallbackReason: cell.reason, reasons: [...cell.reasons] };
  }
}

function modelWire(model: LearnedPickModelRecord) {
  return {
    version: learnedPickVersion(model.sha256),
    trainedBy: model.trainedBy,
    codeVersion: model.codeVersion,
    openedMonth: model.openedMonth,
    trainingFromMonth: model.trainingFromMonth,
    trainingThroughMonth: model.trainingThroughMonth,
    validationMonth: model.validationMonth,
    validationRatioToB0: model.validationRatioToB0,
  };
}

/**
 * 머리에는 이 응답의 줄이 실제로 쓴 모형만 싣는다. 판(모형)은 줄마다 다를 수 있으므로, 줄에 보인 판을 머리에서 찾을 수 있어야 근거가
 * 값과 이어진다(ADR 0076 결정 8).
 */
export function learnedPickHeadWire(
  decision: LearnedPickDecision,
  rows: readonly { readonly learnedPick: { readonly firm: LearnedFirmCellRecord } | null }[],
): BidBoardLearnedPickWire {
  if (decision.kind === "off") return { state: "off" };
  const models = new Map<bigint, LearnedPickModelRecord>();
  for (const row of rows) {
    const firm = row.learnedPick?.firm;
    if (firm?.state === "learned") models.set(firm.model.modelBuildId, firm.model);
  }
  const valueBuild = decision.values?.valueBuild ?? null;
  return {
    state: "on",
    supplierPartyId: bigintText(decision.supplierPartyId),
    valueBuild: valueBuild === null ? null : { computedAt: instantText(valueBuild.computedAt) },
    models: [...models.values()]
      .sort((left, right) => left.openedMonth.localeCompare(right.openedMonth))
      .slice(-MAX_MODELS)
      .map(modelWire),
    confirmation: {
      fromMonth: LEARNED_PICK_CONFIRMATION.fromMonth,
      throughMonth: LEARNED_PICK_CONFIRMATION.throughMonth,
      evidence: LEARNED_PICK_CONFIRMATION.evidence.map((entry) => ({ ...entry })),
    },
  };
}
