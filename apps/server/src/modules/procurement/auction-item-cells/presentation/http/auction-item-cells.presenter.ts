/** @module 책임: 공고 비교 층 application 결과를 공개 V1 응답(학교 층·칸·지역 전체·사유·계보)으로 직렬화하는 순수 presenter다. */
import {
  AUCTION_ITEM_ATOMS,
  type AuctionItemAtom,
  type AuctionItemCellsV1Response,
  type ItemCellCounts,
  type ItemCellItems,
} from "@eatbid/contracts";

import { bidRateWire, bigintText, martBuildLineageWire } from "../../../../../platform/http/wire";
import type { EligibilityAreaRecord } from "../../../application/area-analysis-reader";
import type { AuctionItemCellsResult } from "../../application/find-auction-item-cells";
import type { ItemCellCountsRecord, ItemSetRecord } from "../../application/item-cell-reader";

function isAtom(value: string): value is AuctionItemAtom {
  return (AUCTION_ITEM_ATOMS as readonly string[]).includes(value);
}

/**
 * 원자는 화면이 그리는 고정 순서(`AUCTION_ITEM_ATOMS`)로 싣는다. 어휘 밖 코드는 체계가 여덟만 심으므로 생길 수 없고, 생기면 계약이 거부해
 * 500이 된다 — 모르는 낱말을 조용히 빼면 칸의 뜻이 바뀐다(AGENTS 3).
 */
function itemsWire(items: ItemSetRecord): ItemCellItems {
  if (items.kind === "no-item-restriction") return { kind: "no-item-restriction" };
  const atoms = items.atoms.filter(isAtom).sort((left, right) => AUCTION_ITEM_ATOMS.indexOf(left) - AUCTION_ITEM_ATOMS.indexOf(right));
  if (atoms.length !== items.atoms.length) throw new TypeError("Item cell carries an atom outside the auction item vocabulary");
  return { kind: "items", items: atoms };
}

function countsWire(counts: ItemCellCountsRecord): ItemCellCounts {
  const amount = counts.medianBaseAmount;
  return {
    roundCount: counts.roundCount,
    statistics: amount === null
      ? null
      : {
        medianBaseAmount: { amount: amount.amount, currency: amount.currency },
        medianBidderCount: counts.medianBidderCount,
      },
  };
}

function areaWire(area: EligibilityAreaRecord) {
  return { codeValueId: bigintText(area.codeValueId), code: area.code, scheme: area.scheme, label: area.label };
}

export function toAuctionItemCellsResponse(result: AuctionItemCellsResult): AuctionItemCellsV1Response {
  const meta = { build: martBuildLineageWire(result.lineage) };
  const layer = result.organization;
  const organization = layer === null
    ? null
    : {
      period: { from: layer.period.from, to: layer.period.to },
      counts: countsWire(layer.counts),
      priorRoundCount: layer.priorRoundCount,
    };
  const outcome = result.outcome;
  if (outcome.kind !== "cells") return { organization, result: { kind: outcome.kind }, meta };
  return {
    organization,
    result: {
      kind: "cells",
      area: areaWire(outcome.area),
      areas: outcome.areas.map(areaWire),
      floorRate: bidRateWire(outcome.floorRate),
      period: { from: outcome.period.from, to: outcome.period.to },
      auctionItems: outcome.auctionItems === null ? null : itemsWire(outcome.auctionItems),
      cells: outcome.cells.map((cell) => ({
        items: itemsWire(cell.items),
        matchesAuction: cell.matchesAuction,
        ...countsWire(cell),
      })),
      areaTotal: countsWire(outcome.areaTotal),
      unknownItemRoundCount: outcome.unknownItemRoundCount,
    },
    meta,
  };
}
