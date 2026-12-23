/** 원천 줄을 홈 줄과 장부 줄의 응답 꼴로 옮긴다. 두 응답이 같은 값을 말하게 한 곳에서 만든다. */
import type { MyAuctionLedgerRowWire } from '@eatbid/contracts/api/v1/me';
import type { MyHomeRowWire } from '@eatbid/contracts/api/v2/me';

import type { Rate, SourceAuction, SourceBid } from './source';
import { amountOf, resultOf, valueOf, winningBid, winnerParty, type NameOf } from './tally';

export const rateValue = (auction: SourceAuction, rate: Rate) => ({
  rate: { value: (rate / 10_000).toFixed(4), unit: 'percentage-points' as const },
  amount: { amount: `${amountOf(auction, rate)}.00`, currency: 'KRW' as const }
});

export const organizationOf = (auction: SourceAuction) => ({
  organizationId: auction.organizationId,
  label: auction.school
});

export function winningRate(auction: SourceAuction): Rate | null {
  if (auction.stage !== 'awarded') return null;
  return winningBid(auction)?.rate ?? auction.rival.rate;
}

function outcomeOf(auction: SourceAuction): MyAuctionLedgerRowWire['outcome'] {
  const winning = winningRate(auction);
  if (winning !== null) return { state: 'awarded', winning: rateValue(auction, winning) };
  return auction.stage === 'failed' ? { state: 'failed' } : { state: 'undetermined' };
}

function factsOf(auction: SourceAuction, bid: SourceBid, nameOf: NameOf) {
  const result = resultOf(auction, bid);
  const party = winnerParty(auction);
  const value = valueOf(auction, bid, 'selected');
  return {
    result,
    own: {
      value: rateValue(auction, bid.rate),
      belowFloor: bid.rate < auction.floor,
      won: result === 'won'
    },
    outcome: outcomeOf(auction),
    floor: result === 'roster-pending' ? null : rateValue(auction, auction.floor),
    winner: party === null ? null : { supplierPartyId: party, name: nameOf(party).name },
    replay:
      value === null
        ? { state: 'none' as const, reason: 'not-computed' as const }
        : {
            state: 'value' as const,
            value: rateValue(auction, value.rate),
            modelId: value.modelId,
            won: value.won,
            inSample: false
          }
  };
}

function rankOf(auction: SourceAuction, bid: SourceBid) {
  const result = resultOf(auction, bid);
  if (result === 'roster-pending' || result === 'unknown') return null;
  if (result === 'won') return { rank: 1, of: auction.bidderCount };
  return bid.rank === null ? null : { rank: Math.max(2, bid.rank), of: auction.bidderCount };
}

export function homeRow(auction: SourceAuction, bid: SourceBid, nameOf: NameOf): MyHomeRowWire {
  const base = {
    auctionId: auction.auctionId,
    businessId: bid.businessId,
    openedAt: auction.openedAt,
    organization: organizationOf(auction),
    title: `${auction.school} ${auction.itemLabel} 구매`,
    itemLabel: auction.itemLabel
  };
  if (auction.stage === 'before-opening')
    return {
      ...base,
      state: {
        kind: 'before-opening',
        submitted: rateValue(auction, bid.rate),
        listedBidCount: { count: auction.bidderCount, observedAt: '2026-12-23T01:30:00Z' }
      }
    };
  return {
    ...base,
    state: {
      kind: 'opened',
      ...factsOf(auction, bid, nameOf),
      rank: rankOf(auction, bid),
      publishedAt: auction.publishedAt
    }
  };
}

export function ledgerRow(
  auction: SourceAuction,
  bid: SourceBid,
  nameOf: NameOf
): MyAuctionLedgerRowWire {
  return {
    auctionId: auction.auctionId,
    businessId: bid.businessId,
    openedAt: auction.openedAt,
    openedMonth: auction.day.slice(0, 7),
    organization: organizationOf(auction),
    displayBidNo: null,
    title: `${auction.school} ${auction.itemLabel} 구매`,
    baseAmount: { amount: `${auction.base}.00`, currency: 'KRW' },
    floorRate: { value: '90.000', unit: 'percentage-points' },
    bidderCount: auction.bidderCount,
    eatbid: { state: 'none', reason: 'outside-pass' },
    ...factsOf(auction, bid, nameOf)
  };
}
