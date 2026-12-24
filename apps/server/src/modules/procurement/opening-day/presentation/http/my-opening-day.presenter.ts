/** @module 책임: 내 개찰일 목록과 내 개찰 하루 record를 공개 V1 응답으로 옮긴다. 값·다시 계산한 값 칸은 장부 줄과 같은 변환을 쓴다. */
import { moneyCodec, type MyOpeningDaysV1Response, type MyOpeningDayV1Response } from "@eatbid/contracts";
import type { Money } from "@eatbid/domain";
import { z } from "zod";

import { bigintText, codeReferenceWire, instantText } from "../../../../../platform/http/wire";
import { replayWire, valueWire } from "../../../presentation/http/auction-ledger.presenter";
import type { MyOpeningDayRecord } from "../../application/get-my-opening-day";
import type { MyOpeningDayListRecord } from "../../application/list-my-opening-days";

const optionalMoneyWire = (value: Money | null) => value === null ? null : z.encode(moneyCodec, value);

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
      representative: row.representative,
      submittedAmount: optionalMoneyWire(row.submittedAmount),
      awardedAmount: optionalMoneyWire(row.awardedAmount),
      rank: row.rank,
      own: { value: valueWire(row.own.value), belowFloor: row.own.belowFloor, won: row.own.won },
      result: row.result,
      replay: replayWire(row.replay),
    })),
  };
}

export function toMyOpeningDaysResponse(record: MyOpeningDayListRecord): MyOpeningDaysV1Response {
  return {
    asOf: instantText(record.asOf),
    calculationVersion: record.calculationVersion,
    basis: { roundSummaryBuildId: bigintText(record.roundSummaryBuildId) },
    from: record.from,
    to: record.to,
    days: record.days.map((day) => ({
      day: day.day,
      total: day.total,
      bySido: day.sidos.map((sido) => ({ sidoCodeValueId: bigintText(sido.sidoCodeValueId), count: sido.count })),
    })),
    regions: record.regions.map((region) => codeReferenceWire(region)),
  };
}
