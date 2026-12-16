/** @module 책임: 사업장 하나의 값 모델 목록 칸(이번 달 선정·모델별 값·성적) record를 공개 wire(`BusinessValueModels`)로 옮긴다(ADR 0124). */
import type { BusinessValueModelsWire } from "@eatbid/contracts";

import { bigintText, instantText } from "../../../../platform/http/wire";
import type { BusinessValueModelsRecord } from "../../application/value-models-cell";
import { learnedPositionWire } from "./learned-pick.presenter";

export function businessValueModelsWire(entry: BusinessValueModelsRecord): BusinessValueModelsWire {
  const { selection, scoreComputedAt, models } = entry.cell;
  return {
    registeredBusinessId: bigintText(entry.registeredBusinessId),
    selection: {
      modelId: selection.modelId,
      reason: selection.reason,
      windowFrom: selection.windowFrom,
      windowTo: selection.windowTo,
      ruleVersion: selection.ruleVersion,
      scoreComputedAt: scoreComputedAt === null ? null : instantText(scoreComputedAt),
    },
    windowAuctions: selection.windowAuctionCount,
    models: models.map((line) => ({
      modelId: line.modelId,
      value: line.value === null ? null : learnedPositionWire(line.value),
      windowWins: line.windowWins,
    })),
  };
}
