/**
 * @module 책임: 고른 사업장들의 방식별 지난 값 record를 공개 V1 응답으로 옮긴다. eatbid 추천 값은 장부 줄의 `replay`와 같은 변환을 쓴다.
 */
import type { MyAuctionModelValueWire, MyAuctionModelValuesV1Response } from "@eatbid/contracts";

import { baseRelativeBidRateWire, bigintText, instantText } from "../../../../platform/http/wire";
import type { ModelValueRecord } from "../../application/auction-model-value-cells";
import type { MyAuctionModelValuesRecord } from "../../application/my-auction-model-values";
import { replayWire } from "./auction-ledger.presenter";

function modelValueWire(modelId: string, value: ModelValueRecord): MyAuctionModelValueWire {
  return value.state === "value"
    ? { modelId, state: "value", rate: baseRelativeBidRateWire(value.rate), inSample: value.inSample }
    : { modelId, state: "none", reason: value.reason };
}

export function toMyAuctionModelValuesResponse(record: MyAuctionModelValuesRecord): MyAuctionModelValuesV1Response {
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
        models: row.models.map((model) => modelValueWire(model.modelId, model.value)),
      })),
    })),
  };
}
