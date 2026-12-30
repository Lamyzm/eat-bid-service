/** 원천 줄에서 값 방식 집계, 낙찰 업체 순위, 공고 목록의 응답을 만든다. 계약 schema를 지나므로 꼴이 틀리면 화면이 아니라 여기서 멈춘다. */
import {
  VALUE_METHODS,
  maxWinnerRankingAuctions,
  maxValueMethodMonths,
  myResultAuctionsV1ResponseSchema,
  myValueMethodWinsV1ResponseSchema,
  myWinnerRankingV1ResponseSchema,
  resultAuctionsPageSize,
  type MyAuctionLedgerResult,
  type ValueMethod
} from '@eatbid/contracts/api/v1/me';

import { organizationOf, rateValue, winningRate } from '../home/rows';
import { HOME_NOW, type SourceAuction } from '../home/source';
import {
  auctionResult,
  comparisonOf,
  rankingOf,
  resultOf,
  selectedSourceOf,
  valueOf,
  winnerParty,
  winningBid,
  winningValue
} from '../home/tally';
import { narrowed } from '../my-home-fixture';
import {
  REPLAY_BUILD,
  floorOf,
  krw,
  latestFirst,
  methodsOf,
  monthOf,
  monthsOf,
  openedWithin,
  ownOf,
  rateOnly,
  type BoardInput
} from './span';

export { periodsResponse } from './periods';

const TOP = 12;

export function boardMethodsResponse(input: BoardInput & { readonly include: readonly string[] }) {
  const { fromMonth, throughMonth, include } = input;
  const auctions = openedWithin(input);
  const months = monthsOf(fromMonth, throughMonth);
  const years = [...new Set(months.map((month) => month.slice(0, 4)))];
  return myValueMethodWinsV1ResponseSchema.parse({
    fromMonth,
    throughMonth,
    methods: VALUE_METHODS.map((method) => ({
      method,
      figures: comparisonOf(auctions, method),
      months: months.slice(-maxValueMethodMonths).map((month) => ({
        month,
        figures: comparisonOf(
          auctions.filter((auction) => monthOf(auction) === month),
          method
        )
      })),
      ...(include.includes('years')
        ? {
            years: years.map((year) => {
              const own = months.filter((month) => month.startsWith(year));
              return {
                fromMonth: own[0]!,
                throughMonth: own.at(-1)!,
                figures: comparisonOf(
                  auctions.filter((auction) => auction.day.startsWith(year)),
                  method
                )
              };
            })
          }
        : {})
    })),
    ...(include.includes('businesses')
      ? {
          businesses: input.businesses.map(({ businessId }) => ({
            businessId,
            linked: input.linked,
            methods: VALUE_METHODS.map((method) => {
              const values = auctions.flatMap((auction) =>
                auction.bids
                  .filter((bid) => bid.businessId === businessId)
                  .flatMap((bid) => valueOf(auction, bid, method) ?? [])
              );
              return {
                method,
                compared: values.length,
                replayWon: values.filter((value) => value.won).length
              };
            })
          }))
        }
      : {}),
    ...(include.includes('selected-source')
      ? { selectedSource: selectedSourceOf(auctions, months.slice(-maxValueMethodMonths)) }
      : {}),
    basis: {
      asOf: HOME_NOW,
      calculationVersion: 'value-method-wins-1',
      roundSummaryBuildId: '40',
      replayBuild: REPLAY_BUILD
    }
  });
}

/** 공고 제목은 물은 응답에만 싣는다. */
function titleOf(auction: SourceAuction, titled: boolean) {
  const month = Number(auction.day.slice(5, 7));
  return titled ? { title: `${auction.school} ${month}월 급식용 식재료 구매` } : {};
}

export function boardRankingResponse(
  input: BoardInput & { readonly winnerId: string | null; readonly titled: boolean }
) {
  const { fromMonth, throughMonth, businesses, linked, nameOf, winnerId } = input;
  const auctions = openedWithin(input);
  const all = rankingOf(auctions, nameOf);
  const found = (supplierPartyId: string) =>
    all.find((entry) => entry.supplierPartyId === supplierPartyId);
  return myWinnerRankingV1ResponseSchema.parse({
    fromMonth,
    throughMonth,
    entered: auctions.length,
    awarded: auctions.filter((auction) => winnerParty(auction) !== null).length,
    winnerCount: all.length,
    top: all.slice(0, TOP),
    businesses: businesses.map(({ businessId, supplierPartyId }) => ({
      businessId,
      linked,
      rank: found(supplierPartyId)?.rank ?? null,
      auctionCount: found(supplierPartyId)?.auctionCount ?? 0
    })),
    ...(winnerId === null ? {} : { winner: winnerOf() }),
    basis: { asOf: HOME_NOW, calculationVersion: 'winner-ranking-1', roundSummaryBuildId: '40' }
  });

  function winnerOf() {
    const won = auctions
      .filter((auction) => winnerParty(auction) === winnerId)
      .toSorted(latestFirst);
    const above = won
      .map((auction) => winningRate(auction)! - auction.floor)
      .toSorted((left, right) => left - right);
    return {
      supplierPartyId: winnerId,
      name: nameOf(winnerId!).name,
      rank: found(winnerId!)?.rank ?? null,
      auctionCount: won.length,
      total: won.length,
      medianAboveFloor:
        above.length === 0 ? null : rateOnly(above[Math.ceil(above.length / 2) - 1]!),
      medianCount: above.length,
      auctions: won.slice(0, maxWinnerRankingAuctions).map((auction) => ({
        auctionId: auction.auctionId,
        openedAt: auction.openedAt,
        organization: organizationOf(auction),
        itemLabel: auction.itemLabel,
        ...titleOf(auction, input.titled),
        bidderCount: auction.bidderCount,
        floor: rateValue(auction, auction.floor),
        winning: rateValue(auction, winningRate(auction)!),
        mine: auction.bids.map((bid) => ({
          businessId: bid.businessId,
          value: rateValue(auction, bid.rate),
          result: resultOf(auction, bid)
        }))
      }))
    };
  }
}

function methodValues(auction: SourceAuction, bids: SourceAuction['bids']) {
  const values = methodsOf(auction, bids);
  return Object.fromEntries(
    VALUE_METHODS.map((method) => {
      const value = values[method];
      return [
        method,
        value === null
          ? null
          : { value: rateValue(auction, value.rate), won: value.won, belowFloor: value.belowFloor }
      ];
    })
  );
}

function auctionRow(
  auction: SourceAuction,
  { nameOf, titled }: BoardInput & { readonly titled: boolean }
) {
  const winning = winningRate(auction);
  const party = winnerParty(auction);
  const floor = floorOf(auction);
  return {
    auctionId: auction.auctionId,
    openedAt: auction.openedAt,
    organization: organizationOf(auction),
    itemLabel: auction.itemLabel,
    ...titleOf(auction, titled),
    bidderCount: auction.stage === 'roster-pending' ? null : auction.bidderCount,
    baseAmount: krw(auction.base),
    floorRate: { value: '90.000', unit: 'percentage-points' },
    floor: floor === null ? null : rateValue(auction, floor),
    winning: winning === null ? null : rateValue(auction, winning),
    winner: party === null ? null : { supplierPartyId: party, name: nameOf(party).name },
    result: auctionResult(auction),
    own: rateValue(auction, ownOf(auction)),
    methods: methodValues(auction, auction.bids),
    mine: auction.bids
      .toSorted((left, right) =>
        winning === null
          ? Number(left.businessId) - Number(right.businessId)
          : Math.abs(left.rate - winning) - Math.abs(right.rate - winning)
      )
      .map((bid) => ({
        businessId: bid.businessId,
        value: rateValue(auction, bid.rate),
        result: resultOf(auction, bid),
        methods: methodValues(narrowed(auction, [bid]), [bid])
      }))
  };
}

type Compared = 'replay-only' | 'mine-only' | 'both' | 'neither' | null;

function comparedOf(auction: SourceAuction, method: ValueMethod): Compared {
  if (methodsOf(auction, auction.bids)[method] === null) return null;
  const mine = winningBid(auction) !== null;
  if (winningValue(auction, method) !== null) return mine ? 'both' : 'replay-only';
  return mine ? 'mine-only' : 'neither';
}

export function auctionsResponse(
  input: BoardInput & {
    readonly result: string | null;
    readonly compare: string | null;
    readonly method: ValueMethod;
    readonly q: string;
    readonly cursor: string | null;
    readonly ids: readonly string[];
    readonly counts: boolean;
    readonly titled: boolean;
  }
) {
  const { fromMonth, throughMonth, result, compare, method, ids } = input;
  const found = openedWithin(input)
    .filter((auction) => auction.school.includes(input.q.trim()))
    .toSorted(latestFirst);
  const matches = (auction: SourceAuction) => {
    if (result !== null) return auctionResult(auction) === result;
    if (compare === null) return true;
    const compared = comparedOf(auction, method);
    return compare === 'differs'
      ? compared === 'replay-only' || compared === 'mine-only'
      : compared === compare;
  };
  const listed = found.filter(matches);
  const start =
    input.cursor === null
      ? 0
      : listed.findIndex((auction) => auction.auctionId === input.cursor) + 1;
  const page =
    ids.length > 0
      ? found.filter((auction) => ids.includes(auction.auctionId))
      : listed.slice(start, start + resultAuctionsPageSize);
  const count = (wanted: MyAuctionLedgerResult) =>
    found.filter((auction) => auctionResult(auction) === wanted).length;
  return myResultAuctionsV1ResponseSchema.parse({
    fromMonth,
    throughMonth,
    ...(input.counts
      ? {
          counts: {
            total: found.length,
            won: count('won'),
            aboveFloor: count('above-floor'),
            belowFloor: count('below-floor'),
            failed: count('failed'),
            unknown: count('unknown'),
            rosterPending: count('roster-pending')
          },
          compare: VALUE_METHODS.map((entry) => {
            const compared = found.map((auction) => comparedOf(auction, entry));
            const of = (wanted: Compared) => compared.filter((each) => each === wanted).length;
            return {
              method: entry,
              compared: compared.filter((each) => each !== null).length,
              replayOnly: of('replay-only'),
              mineOnly: of('mine-only'),
              both: of('both')
            };
          })
        }
      : {}),
    rows: page.map((auction) => auctionRow(auction, input)),
    days:
      ids.length > 0
        ? []
        : [...new Set(page.map((auction) => auction.day))].map((day) => {
            const ofDay = listed.filter((auction) => auction.day === day);
            return {
              day,
              auctions: ofDay.length,
              won: ofDay.filter((auction) => auctionResult(auction) === 'won').length
            };
          }),
    nextCursor:
      ids.length === 0 && start + resultAuctionsPageSize < listed.length
        ? page.at(-1)!.auctionId
        : null,
    basis: {
      asOf: HOME_NOW,
      calculationVersion: 'result-auctions-1',
      roundSummaryBuildId: '40',
      replayBuild: REPLAY_BUILD
    }
  });
}
