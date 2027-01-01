/** @module 책임: 학교의 지난 회차 application record를 공개 V1 wire(`OrganizationRoundsV1Response`)로 옮기는 순수 presenter다(#1245). */
import { AUCTION_ITEM_ATOMS, moneyCodec, type OrganizationRoundWire, type OrganizationRoundsV1Response } from "@eatbid/contracts";
import { z } from "zod";

import { baseRelativeBidRateWire, bidRateWire, bigintText, collectedIfAsked, instantText, martBuildLineageWire } from "../../../../../platform/http/wire";
import { valueWire } from "../../../presentation/http/auction-ledger.presenter";
import type { OrganizationRoundRecord, OrganizationRoundsRecord } from "../../application/list-organization-rounds";

/** 물은 요청에만 싣는 칸이다. */
interface RoundColumns {
  readonly collected?: boolean;
  readonly belowFloor?: boolean;
}

function roundWire(round: OrganizationRoundRecord, { belowFloor }: RoundColumns): OrganizationRoundWire {
  const { outcome } = round;
  const wire: OrganizationRoundWire = {
    auctionId: bigintText(round.auctionAttemptId),
    openedAt: instantText(round.openedAt),
    displayBidNo: round.displayBidNo,
    items: [...round.items],
    floorRate: bidRateWire(round.floorRate),
    baseAmount: z.encode(moneyCodec, round.baseAmount),
    floor: valueWire(round.floor),
    outcome: outcome.state === "awarded" ? { state: "awarded", winning: valueWire(outcome.winning) } : { state: outcome.state },
    winner: round.winner === null ? null : { supplierPartyId: bigintText(round.winner.supplierPartyId), name: round.winner.label },
    bidderCount: round.bidderCount,
  };
  if (round.points === undefined) return wire;
  return {
    ...wire,
    points: round.points === null
      ? null
      : round.points.map((point) => ({
        supplierPartyId: bigintText(point.supplierPartyId),
        rate: baseRelativeBidRateWire(point.rate),
        ...(belowFloor === true ? { belowFloor: point.belowFloor } : {}),
      })),
  };
}

export function toOrganizationRoundsResponse(record: OrganizationRoundsRecord, columns: RoundColumns): OrganizationRoundsV1Response {
  return {
    rounds: record.rounds.map((round) => roundWire(round, columns)),
    facets: {
      items: AUCTION_ITEM_ATOMS.map((item) => ({ item, count: record.itemCounts.get(item) ?? 0 })),
      itemUnobserved: record.itemUnobserved,
    },
    meta: {
      asOf: instantText(record.asOf),
      window: { openedFrom: instantText(record.window.openedFrom), openedBefore: instantText(record.window.openedBefore) },
      lineage: martBuildLineageWire(record.lineage),
      sampleCount: record.sampleCount,
      ...collectedIfAsked(columns.collected, record.basis),
    },
  };
}
