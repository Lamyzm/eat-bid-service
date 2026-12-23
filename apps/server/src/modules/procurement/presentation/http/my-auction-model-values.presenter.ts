/**
 * @module 책임: 고른 사업장들의 방식별 지난 값 record를 공개 V1 응답으로 옮긴다. eatbid 추천 값은 장부 줄의 `replay`와 같은 변환을 쓴다.
 */
import type { MyAuctionModelValueWire, MyAuctionModelValuesV1Response } from "@eatbid/contracts";

import { baseRelativeBidRateWire, bigintText, instantText } from "../../../../platform/http/wire";
import type { ModelValueRecord } from "../../application/auction-model-value-cells";
import type { MyAuctionModelValuesRecord } from "../../application/my-auction-model-values";
import { replayWire } from "./auction-ledger.presenter";

function modelValueWire(modelId: string, value: ModelValueRecord, replayOutcome: boolean): MyAuctionModelValueWire {
  if (value.state !== "value") return { modelId, state: "none", reason: value.reason };
  const base = { modelId, state: "value" as const, rate: baseRelativeBidRateWire(value.rate), inSample: value.inSample };
  // 재생 결과는 `include=replay-outcome`을 물은 요청에만 싣는다 — 옛 web이 모르는 key로 응답을 거부하지 않게 한다.
  return replayOutcome ? { ...base, won: value.won, belowFloor: value.belowFloor } : base;
}

export function toMyAuctionModelValuesResponse(record: MyAuctionModelValuesRecord, wire: { readonly replayOutcome?: boolean } = {}): MyAuctionModelValuesV1Response {
  const replayOutcome = wire.replayOutcome === true;
  return {
    asOf: instantText(record.asOf),
    calculationVersion: record.calculationVersion,
    modelIds: [...record.modelIds],
    basis: {
      roundSummaryBuildId: record.roundSummaryBuildId === null ? null : bigintText(record.roundSummaryBuildId),
      replayBuild: record.replayBuild === null
        ? null
        : { buildId: bigintText(record.replayBuild.buildId), computedAt: instantText(record.replayBuild.computedAt) },
      replayScope: "entered-rounds",
      selectionRuleVersion: record.selectionRuleVersion,
      nationalRuleVersion: record.nationalRuleVersion,
    },
    businesses: record.businesses.map((business) => ({
      businessId: bigintText(business.registeredBusinessId),
      linked: business.linked,
      selections: business.selections.map((selection) => ({ month: selection.month, modelId: selection.modelId, reason: selection.reason })),
      replayedAuctions: business.replayedAuctions,
      rows: business.rows.map((row) => ({
        auctionId: bigintText(row.auctionAttemptId),
        openedMonth: row.openedMonth,
        replay: replayWire(row.replay),
        models: row.models.map((model) => modelValueWire(model.modelId, model.value, replayOutcome)),
      })),
    })),
  };
}
