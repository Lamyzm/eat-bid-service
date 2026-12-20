/** @module 책임: 공고 장부 record를 공개 V1 응답으로 옮기고, 결과 셋으로 나눈 분모(`counts`)를 줄에서 센다. */
import {
  moneyCodec,
  type AuctionLedgerBeforePassWire,
  type AuctionLedgerReplayWire,
  type AuctionLedgerRowWire,
  type AuctionLedgerV1Response,
  type AuctionLedgerValueWire,
} from "@eatbid/contracts";
import type { Temporal } from "@eatbid/domain";
import { z } from "zod";

import { baseRelativeBidRateWire, bidRateWire, bigintText, codeReferenceWire, instantText } from "../../../../platform/http/wire";
import type { LedgerReplay } from "../../application/auction-ledger-replay";
import type { AuctionLedgerRowRecord, LedgerBeforePass, LedgerRowFacts, LedgerValue, LedgerWinner } from "../../application/auction-ledger-row";
import type { AuctionLedgerRecord } from "../../application/get-auction-ledger";

export function valueWire(value: LedgerValue): AuctionLedgerValueWire;
export function valueWire(value: LedgerValue | null): AuctionLedgerValueWire | null;
export function valueWire(value: LedgerValue | null): AuctionLedgerValueWire | null {
  return value === null ? null : { rate: baseRelativeBidRateWire(value.rate), amount: z.encode(moneyCodec, value.amount) };
}

/** 사업장·값 칸을 뺀 줄 사실이다. 운영자 업체 장부(#403)도 같은 변환으로 싣는다. */
export function ledgerRowFactsWire(row: LedgerRowFacts): Omit<AuctionLedgerRowWire, "eatbid" | "businessId" | "winner" | "beforePass" | "replay"> {
  const { outcome, own } = row;
  return {
    auctionId: bigintText(row.auctionAttemptId),
    openedAt: instantText(row.openedAt),
    openedMonth: row.openedMonth,
    organization: { organizationId: bigintText(row.organizationId), label: row.organizationLabel },
    displayBidNo: row.displayBidNo,
    title: row.title,
    baseAmount: z.encode(moneyCodec, row.baseAmount),
    floorRate: bidRateWire(row.floorRate),
    floor: valueWire(row.floor),
    bidderCount: row.bidderCount,
    outcome: outcome.state === "awarded" ? { state: "awarded", winning: valueWire(outcome.winning) } : { state: outcome.state },
    own: own === null ? null : { value: valueWire(own.value), belowFloor: own.belowFloor, won: own.won },
  };
}

/** eatbid 값 칸을 뺀 장부 줄이다. 심화 분석(#313)이 같은 줄 꼴을 이 변환 하나로 싣는다. */
export function ledgerRowBaseWire(row: Omit<AuctionLedgerRowRecord, "eatbid">): Omit<AuctionLedgerRowWire, "eatbid"> {
  return { ...ledgerRowFactsWire(row), businessId: bigintText(row.registeredBusinessId) };
}

export function beforePassWire(beforePass: LedgerBeforePass | null): AuctionLedgerBeforePassWire | null {
  return beforePass === null ? null : {
    value: valueWire(beforePass.value),
    modelVersion: beforePass.modelVersion,
    trainingFromMonth: beforePass.trainingFromMonth,
    trainingThroughMonth: beforePass.trainingThroughMonth,
  };
}

export function replayWire(replay: LedgerReplay): AuctionLedgerReplayWire {
  return replay.state === "value"
    ? { state: "value", value: valueWire(replay.value), modelId: replay.modelId, won: replay.won, inSample: replay.inSample }
    : { state: "none", reason: replay.reason };
}

/** 읽은 build 근거다. 물은 요청에만 `basis.replayBuild` key를 싣는다 — 옛 web의 strict 검증이 모르는 key에서 깨지지 않게 한다. */
export function replayBuildWire(
  build: { readonly buildId: bigint; readonly computedAt: Temporal.Instant } | null | undefined,
): { readonly replayBuild?: { buildId: string; computedAt: string } | null } {
  if (build === undefined) return {};
  return { replayBuild: build === null ? null : { buildId: bigintText(build.buildId), computedAt: instantText(build.computedAt) } };
}

/**
 * 장부 줄 하나의 공개 꼴이다. 계정 단위 장부(#924)도 같은 변환으로 싣는다. 낙찰 업체 id는 `winnerParty`가 참일 때만 싣는다 — 그 key를
 * 모르는 옛 web이 strict 응답 검증으로 장부를 거부하지 않게 `include=winner-party`를 물은 요청에만 낸다(#1119).
 */
export function rowWire(row: AuctionLedgerRowRecord, winnerParty = false): AuctionLedgerRowWire {
  const { eatbid } = row;
  return {
    ...ledgerRowBaseWire(row),
    eatbid: eatbid.state === "value"
      ? { state: "value", value: valueWire(eatbid.value), modelVersion: eatbid.modelVersion }
      : { state: "none", reason: eatbid.reason },
    ...(row.winner === undefined ? {} : { winner: winnerWire(row.winner, winnerParty) }),
    ...(row.beforePass === undefined ? {} : { beforePass: beforePassWire(row.beforePass) }),
    // `include=report`를 물은 요청에만 싣는다. 옛 web이 모르는 key를 strict 검증으로 거부하지 않게 한다(#1147).
    ...(row.awardMethod === undefined ? {} : { awardMethod: codeReferenceWire(row.awardMethod) }),
    // `include=replay`를 물은 요청에만 싣는다(PDR-0034).
    ...(row.replay === undefined ? {} : { replay: replayWire(row.replay) }),
  };
}

function winnerWire(winner: LedgerWinner | null, winnerParty: boolean): AuctionLedgerRowWire["winner"] {
  if (winner === null) return null;
  return winnerParty ? { name: winner.label, supplierPartyId: bigintText(winner.supplierPartyId) } : { name: winner.label };
}

export function toAuctionLedgerResponse(
  record: AuctionLedgerRecord,
  options: { readonly winnerParty?: boolean; readonly replay?: boolean } = {},
): AuctionLedgerV1Response {
  const rows = record.rows.map((row) => rowWire(row, options.winnerParty === true));
  const outcomes = (state: AuctionLedgerRowRecord["outcome"]["state"]) => record.rows.filter((row) => row.outcome.state === state).length;
  return {
    asOf: instantText(record.asOf),
    calculationVersion: record.calculationVersion,
    window: record.window,
    basis: {
      roundSummaryBuildId: bigintText(record.roundSummaryBuildId),
      learnedValueBuild: record.learnedValueBuild === null ? null : {
        buildId: bigintText(record.learnedValueBuild.buildId),
        computedAt: instantText(record.learnedValueBuild.computedAt),
      },
      ...replayBuildWire(options.replay === true ? record.replayBuild ?? null : undefined),
    },
    businesses: record.businesses.map((business) => ({ businessId: bigintText(business.registeredBusinessId), linked: business.linked })),
    counts: { rows: rows.length, awarded: outcomes("awarded"), failed: outcomes("failed"), undetermined: outcomes("undetermined") },
    rows,
  };
}
