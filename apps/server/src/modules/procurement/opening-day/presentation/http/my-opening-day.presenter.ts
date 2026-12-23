/** @module 책임: 내 개찰 하루 record를 공개 V1 응답으로 옮긴다. 값·다시 계산한 값 칸은 장부 줄과 같은 변환을 쓴다. */
import { moneyCodec, type MyOpeningDayV1Response } from "@eatbid/contracts";
import { z } from "zod";

import { bigintText, instantText } from "../../../../../platform/http/wire";
import { replayWire, valueWire } from "../../../presentation/http/auction-ledger.presenter";
import type { MyOpeningDayRecord } from "../../application/get-my-opening-day";

export function toMyOpeningDayResponse(record: MyOpeningDayRecord): MyOpeningDayV1Response {
  const { replayBuild } = record;
  return {
    asOf: instantText(record.asOf),
    calculationVersion: record.calculationVersion,
    day: record.day,
    basis: {
      roundSummaryBuildId: bigintText(record.roundSummaryBuildId),
      replayBuild: replayBuild === null ? null : { buildId: bigintText(replayBuild.buildId), computedAt: instantText(replayBuild.computedAt) },
    },
    rows: record.rows.map((row) => ({
      auctionId: bigintText(row.auctionAttemptId),
      businessId: bigintText(row.registeredBusinessId),
      submittedAmount: row.submittedAmount === null ? null : z.encode(moneyCodec, row.submittedAmount),
      own: { value: valueWire(row.own.value), belowFloor: row.own.belowFloor, won: row.own.won },
      result: row.result,
      replay: replayWire(row.replay),
    })),
  };
}
