/** 원천 줄에서 홈 응답의 숫자를 센다. 세는 규칙은 서버(`result-period-tally`·낙찰 업체 순위·값 방식 집계)의 계약 설명을 따른다. */
import type {
  MyAuctionLedgerResult,
  ValueMethod,
  ValueMethodFiguresWire,
  ValueMethodSelectedSourceWire
} from '@eatbid/contracts/api/v1/me';
import type { MyHomeMonthWire } from '@eatbid/contracts/api/v2/me';

import type { Method, Rate, SourceAuction, SourceBid } from './source';

type Figures = Extract<MyHomeMonthWire, { kind: 'rows' }>['figures'];

export const amountOf = (auction: SourceAuction, rate: Rate): number =>
  Math.ceil((auction.base * rate) / 1_000_000);

/** 하한 위 가장 낮은 내 투찰이 다른 업체 최저보다 낮으면 내가 낙찰했다. */
export function winningBid(auction: SourceAuction): SourceBid | null {
  if (auction.stage !== 'awarded') return null;
  const mine = auction.bids
    .filter((bid) => bid.rate >= auction.floor && bid.rate < auction.rival.rate)
    .toSorted((left, right) => left.rate - right.rate);
  return mine[0] ?? null;
}

export function resultOf(auction: SourceAuction, bid: SourceBid): MyAuctionLedgerResult {
  if (auction.stage === 'failed' || auction.stage === 'unknown') return auction.stage;
  if (auction.stage !== 'awarded') return 'roster-pending';
  if (winningBid(auction)?.businessId === bid.businessId) return 'won';
  return bid.rate >= auction.floor ? 'above-floor' : 'below-floor';
}

export function valueOf(
  auction: SourceAuction,
  bid: SourceBid,
  method: ValueMethod
): { readonly rate: Rate; readonly modelId: Method; readonly won: boolean } | null {
  if (auction.stage !== 'awarded') return null;
  const modelId = method === 'selected' ? bid.chosen : method;
  const rate = bid.values[modelId];
  if (rate === null) return null;
  return { rate, modelId, won: rate >= auction.floor && rate < auction.rival.rate };
}

const ORDER: readonly MyAuctionLedgerResult[] = [
  'won',
  'above-floor',
  'below-floor',
  'failed',
  'roster-pending',
  'unknown'
];

export function auctionResult(auction: SourceAuction): MyAuctionLedgerResult {
  const results = auction.bids.map((bid) => resultOf(auction, bid));
  return ORDER.find((result) => results.includes(result)) ?? 'unknown';
}

export const isOpened = (auction: SourceAuction): boolean => auction.stage !== 'before-opening';

export function figuresOf(auctions: readonly SourceAuction[]): Figures {
  const opened = auctions.filter(isOpened);
  const count = (result: MyAuctionLedgerResult) =>
    opened.filter((auction) => auctionResult(auction) === result).length;
  const valued = opened.flatMap((auction) => {
    const values = auction.bids.flatMap((bid) => valueOf(auction, bid, 'selected') ?? []);
    return values.length === 0 ? [] : [values.some((value) => value.won)];
  });
  return {
    entered: opened.length,
    won: count('won'),
    aboveFloor: count('above-floor'),
    belowFloor: count('below-floor'),
    failed: count('failed'),
    unknown: count('unknown'),
    rosterPending: count('roster-pending'),
    replay:
      valued.length === 0
        ? { kind: 'none' }
        : {
            kind: 'counted',
            compared: valued.length,
            won: valued.filter(Boolean).length,
            inSample: 0
          }
  };
}

/** 이 공고들의 추천 값이 모두 한 방식의 값과 같으면 그 방식이다. 서버(`selectedSourceOf`)처럼 한쪽에만 값이 있는 줄도 다른 것으로 본다. */
function sourceOf(auctions: readonly SourceAuction[]): Method | null {
  const lines = auctions.flatMap((auction) =>
    auction.bids.map((bid) => (method: ValueMethod) => valueOf(auction, bid, method))
  );
  const method = lines.flatMap((line) => line('selected')?.modelId ?? [])[0];
  if (method === undefined) return null;
  return lines.every((line) => line('selected')?.rate === line(method)?.rate) ? method : null;
}

/** @param months 방식 줄의 달과 같은 달이다. */
export function selectedSourceOf(
  auctions: readonly SourceAuction[],
  months: readonly string[]
): ValueMethodSelectedSourceWire {
  return {
    method: sourceOf(auctions),
    months: months.map((month) => ({
      month,
      method: sourceOf(auctions.filter(({ day }) => day.startsWith(month)))
    }))
  };
}

const krw = (won: number) => ({ amount: `${won}.00`, currency: 'KRW' as const });

/** 한 공고에서 여러 사업장의 값이 낙찰이면 가장 낮은 값 하나만 센다. */
export function winningValue(auction: SourceAuction, method: ValueMethod): Rate | null {
  const rates = auction.bids.flatMap((bid) => {
    const value = valueOf(auction, bid, method);
    return value?.won ? [value.rate] : [];
  });
  return rates.length === 0 ? null : Math.min(...rates);
}

export function comparisonOf(
  auctions: readonly SourceAuction[],
  method: ValueMethod
): ValueMethodFiguresWire {
  const compared = auctions.filter((auction) =>
    auction.bids.some((bid) => valueOf(auction, bid, method) !== null)
  );
  let wonAmount = 0;
  let won = 0;
  let replayAmount = 0;
  let replayWon = 0;
  let replayAmountMissed = 0;
  let replayWonMissed = 0;
  for (const auction of compared) {
    const mine = winningBid(auction);
    const value = winningValue(auction, method);
    if (mine !== null) {
      won += 1;
      wonAmount += amountOf(auction, mine.rate);
    }
    if (value === null) continue;
    replayWon += 1;
    replayAmount += amountOf(auction, value);
    if (mine !== null) continue;
    replayWonMissed += 1;
    replayAmountMissed += amountOf(auction, value);
  }
  return {
    compared: compared.length,
    won,
    wonAmount: krw(wonAmount),
    replayWon,
    replayAmount: krw(replayAmount),
    missed: compared.length - won,
    replayWonMissed,
    replayAmountMissed: krw(replayAmountMissed)
  };
}

export interface WinnerCount {
  readonly rank: number;
  readonly supplierPartyId: string;
  readonly name: string;
  readonly auctionCount: number;
  readonly businessId: string | null;
}

export type NameOf = (supplierPartyId: string) => {
  readonly name: string;
  readonly businessId: string | null;
};

export function winnerParty(auction: SourceAuction): string | null {
  if (auction.stage !== 'awarded') return null;
  return winningBid(auction)?.supplierPartyId ?? auction.rival.supplierPartyId;
}

/** 같은 건수면 같은 순위다(1, 2, 2, 4). */
export function rankingOf(
  auctions: readonly SourceAuction[],
  nameOf: NameOf
): readonly WinnerCount[] {
  const counts = new Map<string, number>();
  for (const auction of auctions) {
    const party = winnerParty(auction);
    if (party !== null) counts.set(party, (counts.get(party) ?? 0) + 1);
  }
  const sorted = [...counts]
    .map(([supplierPartyId, auctionCount]) => ({
      supplierPartyId,
      auctionCount,
      ...nameOf(supplierPartyId)
    }))
    .toSorted(
      (left, right) =>
        right.auctionCount - left.auctionCount || left.name.localeCompare(right.name, 'ko')
    );
  return sorted.map((entry) => ({
    ...entry,
    rank: sorted.findIndex((other) => other.auctionCount === entry.auctionCount) + 1
  }));
}
