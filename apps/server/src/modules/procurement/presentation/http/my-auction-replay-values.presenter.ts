/** @module 책임: 기준 사업장의 공고별 다시 계산한 값 record를 공개 V1 응답으로 옮긴다. 값 칸은 장부 줄의 `replay`와 같은 변환을 쓴다. */
import type { MyAuctionReplayValuesV1Response } from "@eatbid/contracts";

import { bigintText, instantText } from "../../../../platform/http/wire";
import type { MyAuctionReplayValuesRecord } from "../../application/my-auction-replay-values";
import { replayWire } from "./auction-ledger.presenter";

export function toMyAuctionReplayValuesResponse(record: MyAuctionReplayValuesRecord): MyAuctionReplayValuesV1Response {
  return {
    asOf: instantText(record.asOf),
    calculationVersion: record.calculationVersion,
    businessId: bigintText(record.registeredBusinessId),
    basis: {
      roundSummaryBuildId: record.roundSummaryBuildId === null ? null : bigintText(record.roundSummaryBuildId),
      replayBuild: record.replayBuild === null
        ? null
        : { buildId: bigintText(record.replayBuild.buildId), computedAt: instantText(record.replayBuild.computedAt) },
    },
    values: record.values.map((value) => ({ auctionId: bigintText(value.auctionAttemptId), replay: replayWire(value.replay) })),
  };
}
