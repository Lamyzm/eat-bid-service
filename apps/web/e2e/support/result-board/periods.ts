/** 원천 줄에서 결과 기간 집계(달·해·구간·사업장, 아깝게 낙찰받지 못한 공고, 점 그림)의 응답을 만든다. 세는 규칙은 계약 설명을 따른다. */
import {
  VALUE_METHODS,
  maxResultPoints,
  myResultPeriodsV1ResponseSchema
} from '@eatbid/contracts/api/v1/me';

import { organizationOf, winningRate } from '../home/rows';
import { HOME_MONTH, HOME_NOW, type Rate, type SourceAuction } from '../home/source';
import { amountOf, auctionResult, figuresOf, resultOf, winningBid } from '../home/tally';
import { narrowed } from '../my-home-fixture';
import {
  REPLAY_BUILD,
  earliestFirst,
  floorOf,
  krw,
  methodsOf,
  monthOf,
  monthsOf,
  openedWithin,
  ownOf,
  rateOnly,
  type BoardInput
} from './span';

const NEAR_WITHIN: Rate = 1_000;

function countedFigures(auctions: readonly SourceAuction[]) {
  const amounts = auctions.flatMap((auction) => {
    const mine = winningBid(auction);
    return mine === null ? [] : [amountOf(auction, mine.rate)];
  });
  return { ...figuresOf(auctions), wonAmount: krw(amounts.reduce((sum, won) => sum + won, 0)) };
}

/** 고른 사업장 어느 곳도 낙찰하지 못했고, 하한 위 가장 낮은 내 값이 낙찰값보다 0.1%p 넘게 높지 않은 공고의 차이다. */
function gapOf(auction: SourceAuction): Rate | null {
  const winning = winningRate(auction);
  if (winning === null || winningBid(auction) !== null) return null;
  const above = auction.bids.map((bid) => bid.rate).filter((rate) => rate >= auction.floor);
  if (above.length === 0) return null;
  const gap = Math.min(...above) - winning;
  return gap >= 0 && gap <= NEAR_WITHIN ? gap : null;
}

function nearMissOf(auctions: readonly SourceAuction[]) {
  const near = auctions
    .flatMap((auction) => {
      const gap = gapOf(auction);
      return gap === null ? [] : [{ auction, gap }];
    })
    .toSorted((left, right) => left.gap - right.gap || earliestFirst(right.auction, left.auction));
  const closest = near[0];
  return {
    within: near.length,
    closest:
      closest === undefined
        ? null
        : {
            auctionId: closest.auction.auctionId,
            openedAt: closest.auction.openedAt,
            organization: organizationOf(closest.auction),
            gap: rateOnly(closest.gap)
          }
  };
}

/** 같은 숫자를 달·해·구간 전체로 센다. */
function spans<Counted extends object>(
  { fromMonth, throughMonth }: Pick<BoardInput, 'fromMonth' | 'throughMonth'>,
  auctions: readonly SourceAuction[],
  count: (auctions: readonly SourceAuction[]) => Counted
) {
  const months = monthsOf(fromMonth, throughMonth);
  const years = [...new Set(months.map((month) => month.slice(0, 4)))];
  return {
    months: months.map((month) => ({
      month,
      ...count(auctions.filter((auction) => monthOf(auction) === month))
    })),
    years: years.map((year) => {
      const own = months.filter((month) => month.startsWith(year));
      return {
        fromMonth: own[0]!,
        throughMonth: own.at(-1)!,
        ...count(auctions.filter((auction) => auction.day.startsWith(year)))
      };
    }),
    total: { fromMonth, throughMonth, ...count(auctions) }
  };
}

function pointsOf(auctions: readonly SourceAuction[], withMethods: boolean) {
  const sorted = auctions.toSorted(earliestFirst);
  return {
    total: sorted.length,
    rows: sorted.slice(-maxResultPoints).map((auction) => ({
      auctionId: auction.auctionId,
      openedAt: auction.openedAt,
      result: auctionResult(auction),
      floor: floorOf(auction) === null ? null : rateOnly(auction.floor),
      winning: winningRate(auction) === null ? null : rateOnly(winningRate(auction)!),
      own: rateOnly(ownOf(auction)),
      near: gapOf(auction) !== null,
      mine: auction.bids
        .toSorted((left, right) => Number(left.businessId) - Number(right.businessId))
        .map((bid) => {
          const values = methodsOf(auction, [bid]);
          return {
            businessId: bid.businessId,
            rate: rateOnly(bid.rate),
            result: resultOf(auction, bid),
            ...(withMethods
              ? {
                  methods: Object.fromEntries(
                    VALUE_METHODS.map((method) => {
                      const value = values[method];
                      return [
                        method,
                        value === null ? null : { ...value, rate: rateOnly(value.rate) }
                      ];
                    })
                  )
                }
              : {})
          };
        })
    }))
  };
}

export function periodsResponse(input: BoardInput & { readonly include: readonly string[] }) {
  const { fromMonth, throughMonth, include } = input;
  const auctions = openedWithin(input);
  const count = include.includes('won-amount') ? countedFigures : figuresOf;
  const figures = (chosen: readonly SourceAuction[]) => ({ figures: count(chosen) });
  return myResultPeriodsV1ResponseSchema.parse({
    fromMonth,
    throughMonth,
    ...spans(input, auctions, figures),
    // 끝나지 않은 달과 넣은 공고가 없는 달에는 리포트가 없다.
    reports: monthsOf(fromMonth, throughMonth).map((month) => ({
      month,
      report: {
        kind:
          month < HOME_MONTH && auctions.some((auction) => monthOf(auction) === month)
            ? 'issued'
            : 'not-issued'
      }
    })),
    businesses: input.businesses.map(({ businessId }) => {
      const own = auctions.flatMap((auction) => {
        const bids = auction.bids.filter((bid) => bid.businessId === businessId);
        return bids.length === 0 ? [] : [narrowed(auction, bids)];
      });
      return { businessId, linked: input.linked, ...spans(input, own, figures) };
    }),
    ...(include.includes('near-miss') ? { nearMiss: spans(input, auctions, nearMissOf) } : {}),
    ...(include.includes('points')
      ? { points: pointsOf(auctions, include.includes('point-methods')) }
      : {}),
    meta: {
      asOf: HOME_NOW,
      calculationVersion: 'result-periods-1',
      roundSummaryBuildId: '40',
      replayBuild: REPLAY_BUILD
    }
  });
}
