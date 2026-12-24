/** @module 책임: 낙찰 업체 순위 record를 공개 V1 응답으로 옮긴다. 순위·수·구간은 use case가 정한 그대로 싣고 다시 셈하지 않는다. */
import type { MyWinnerRankingV1Response, WinnerRankWire } from "@eatbid/contracts";

import { bigintText, collectedResultsWire, instantText } from "../../../../platform/http/wire";
import type { LabeledWinnerRank, MyWinnerRankingRecord } from "../../application/get-my-winner-ranking";
import { valueWire } from "./auction-ledger.presenter";

function rankWire(rank: LabeledWinnerRank): WinnerRankWire {
  return {
    rank: rank.rank,
    supplierPartyId: bigintText(rank.supplierPartyId),
    name: rank.label,
    auctionCount: rank.auctionCount,
    businessId: rank.registeredBusinessId === null ? null : bigintText(rank.registeredBusinessId),
  };
}

/**
 * 묻지 않은 응답에는 key를 싣지 않는다.
 * @param collected 회차 요약 숫자가 담은 결과 수집의 범위를 근거에 싣는다(`include=collected`, ADR 0140).
 * @param withTitle 고른 업체의 공고마다 제목을 싣는다(`include=title`).
 */
export function toMyWinnerRankingResponse(
  record: MyWinnerRankingRecord,
  { collected = false, withTitle = false }: { readonly collected?: boolean; readonly withTitle?: boolean } = {},
): MyWinnerRankingV1Response {
  const { cumulative, winner } = record;
  return {
    fromMonth: record.span.fromMonth,
    throughMonth: record.span.throughMonth,
    entered: record.entered,
    awarded: record.awarded,
    winnerCount: record.winnerCount,
    top: record.top.map(rankWire),
    businesses: record.businesses.map((business) => ({
      businessId: bigintText(business.registeredBusinessId),
      linked: business.linked,
      rank: business.rank,
      auctionCount: business.auctionCount,
    })),
    // 묻지 않은 칸은 key 자체를 싣지 않는다.
    ...(cumulative === null ? {} : {
      cumulative: {
        months: cumulative.months.map(({ month, top }) => ({ month, top: top.map(rankWire) })),
        series: cumulative.series.map(({ supplierPartyId, label, counts, ranks }) => ({
          supplierPartyId: bigintText(supplierPartyId),
          name: label,
          counts: [...counts],
          ranks: [...ranks],
        })),
      },
    }),
    ...(winner === null ? {} : {
      winner: {
        supplierPartyId: bigintText(winner.supplierPartyId),
        name: winner.label,
        rank: winner.rank,
        auctionCount: winner.auctionCount,
        total: winner.total,
        medianAboveFloor: winner.medianAboveFloor === null ? null : { value: winner.medianAboveFloor, unit: "percentage-points" },
        medianCount: winner.medianCount,
        auctions: winner.auctions.map((auction) => ({
          auctionId: bigintText(auction.auctionAttemptId),
          openedAt: instantText(auction.openedAt),
          organization: { organizationId: bigintText(auction.organizationId), label: auction.organizationLabel },
          itemLabel: auction.itemLabel,
          ...(withTitle ? { title: auction.title } : {}),
          bidderCount: auction.bidderCount,
          floor: valueWire(auction.floor),
          winning: valueWire(auction.winning),
          mine: auction.mine.map((row) => ({ businessId: bigintText(row.registeredBusinessId), value: valueWire(row.value), result: row.result })),
        })),
      },
    }),
    basis: {
      asOf: instantText(record.asOf),
      calculationVersion: record.calculationVersion,
      roundSummaryBuildId: bigintText(record.roundSummary?.buildId ?? null),
      ...(collected ? { collected: collectedResultsWire(record.roundSummary) } : {}),
    },
  };
}
