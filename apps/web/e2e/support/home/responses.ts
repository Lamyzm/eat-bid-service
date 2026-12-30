/** 원천 줄로 홈이 읽는 다섯 조회의 응답을 만든다. 계약 schema를 지나므로 꼴이 틀리면 화면이 아니라 여기서 멈춘다. */
import {
  VALUE_METHODS,
  myAuctionLedgerV1ResponseSchema,
  myResultPeriodsV1ResponseSchema,
  myValueMethodWinsV1ResponseSchema,
  myWinnerRankingV1ResponseSchema,
  type ValueMethod
} from '@eatbid/contracts/api/v1/me';
import { myHomeV2ResponseSchema } from '@eatbid/contracts/api/v2/me';

import {
  FIXTURE_SIDOS,
  sidoReference
} from '../../../src/app/(workspace)/home/__fixtures__/national-regions';
import { homeRow, ledgerRow, organizationOf, rateValue, winningRate } from './rows';
import { HOME_MONTH, HOME_NOW, HOME_TODAY, type SourceAuction } from './source';
import {
  comparisonOf,
  figuresOf,
  isOpened,
  rankingOf,
  resultOf,
  selectedSourceOf,
  winnerParty,
  winningValue,
  type NameOf
} from './tally';

const FROM_MONTH = '2026-01';
const HOME_SIDO = FIXTURE_SIDOS.find(({ name }) => name === '경남')!;
const LEDGER_PAGE = 100;
const MISSED_PAGE = 50;
const BUILD = { buildId: '41', computedAt: '2026-12-23T00:10:00Z' };
const monthOf = (auction: SourceAuction) => auction.day.slice(0, 7);
const latestFirst = (left: SourceAuction, right: SourceAuction) =>
  right.openedAt.localeCompare(left.openedAt) || Number(right.auctionId) - Number(left.auctionId);
const earliestFirst = (left: SourceAuction, right: SourceAuction) => -latestFirst(left, right);

const MONTHS = Array.from(
  { length: 12 },
  (_, index) => `2026-${String(index + 1).padStart(2, '0')}`
);

export interface HomeInput {
  readonly auctions: readonly SourceAuction[];
  readonly businesses: readonly { readonly businessId: string; readonly supplierPartyId: string }[];
  /** 사업장을 eaT 명단에서 찾았는가다. */
  readonly linked: boolean;
  readonly nameOf: NameOf;
}

const inYear = (auctions: readonly SourceAuction[]) =>
  auctions.filter((auction) => monthOf(auction) >= FROM_MONTH && isOpened(auction));

const rowsOf = (auctions: readonly SourceAuction[], nameOf: NameOf) =>
  auctions.flatMap((auction) => auction.bids.map((bid) => homeRow(auction, bid, nameOf)));

const counts = (chosen: readonly SourceAuction[]) => {
  const beforeOpening = chosen.filter((auction) => !isOpened(auction)).length;
  const rosterPending = chosen.filter((auction) => auction.stage === 'roster-pending').length;
  return {
    auctionCount: chosen.length,
    resulted: chosen.length - beforeOpening - rosterPending,
    rosterPending,
    beforeOpening
  };
};

function openingDayOf({ auctions, nameOf }: HomeInput) {
  const ahead = auctions.filter((auction) => !isOpened(auction)).toSorted(earliestFirst);
  const first = ahead[0];
  const next =
    first === undefined
      ? null
      : {
          openedAt: first.openedAt,
          day: first.day,
          auctionCount: ahead.filter((auction) => auction.openedAt === first.openedAt).length
        };
  const hasToday = auctions.some((auction) => auction.day === HOME_TODAY);
  const day = hasToday ? HOME_TODAY : next?.day;
  if (day === undefined) return { kind: 'none' as const };
  const ofDay = auctions.filter((auction) => auction.day === day).toSorted(earliestFirst);
  const hours = [...new Set(ofDay.map((auction) => auction.hour))].toSorted((a, b) => a - b);
  return {
    kind: 'rows' as const,
    day,
    today: day === HOME_TODAY,
    ...counts(ofDay),
    hours: hours.map((hour) => ({
      hour,
      ...counts(ofDay.filter((auction) => auction.hour === hour))
    })),
    next,
    rows: rowsOf(ofDay, nameOf)
  };
}

const TODAY_OPENS = Date.parse(`${HOME_TODAY}T00:00:00+09:00`);
const DAY_MILLISECONDS = 24 * 60 * 60 * 1000;
/** 한 해 치 공고를 모두 훑으므로 날짜로 바꾸지 않고 시각만 견준다. 바꾸면 홈 응답 하나가 0.15초 늦어 성능을 잴 때 서버 탓이 섞인다. */
const closesToday = ({ closesAt }: SourceAuction) => {
  const sinceMidnight = Date.parse(closesAt) - TODAY_OPENS;
  return sinceMidnight >= 0 && sinceMidnight < DAY_MILLISECONDS;
};

/** 오늘 마감하는 공고에 내가 넣은 줄이다. 마감이 이른 차례다. */
const closingTodayOf = ({ auctions, nameOf }: HomeInput) =>
  auctions
    .filter(closesToday)
    .toSorted(
      (left, right) => left.closesAt.localeCompare(right.closesAt) || earliestFirst(left, right)
    )
    .flatMap((auction) =>
      auction.bids.map((bid) => ({
        ...homeRow(auction, bid, nameOf),
        closesAt: auction.closesAt
      }))
    );

function situationOf(input: HomeInput & { readonly seenThrough: string }) {
  const { auctions, nameOf, seenThrough } = input;
  const arrived = auctions
    .filter((auction) => auction.publishedAt !== null && auction.publishedAt > seenThrough)
    .toSorted((left, right) => right.publishedAt!.localeCompare(left.publishedAt!));
  if (arrived.length > 0)
    return {
      kind: 'new-results' as const,
      total: arrived.length,
      seenThrough,
      latestPublishedAt: arrived[0]!.publishedAt!,
      rows: rowsOf(arrived, nameOf).slice(0, 20)
    };
  const today = auctions.some((auction) => auction.day === HOME_TODAY);
  return { kind: today ? ('opening-day' as const) : ('no-opening' as const) };
}

function daysOf(auctions: readonly SourceAuction[], month: string) {
  const opened = auctions.filter((auction) => monthOf(auction) === month && isOpened(auction));
  return [...new Set(opened.map((auction) => auction.day))].toSorted().map((day) => ({
    day,
    figures: figuresOf(opened.filter((auction) => auction.day === day))
  }));
}

/** 새 홈 시험의 사업장은 모두 경남 공고에 넣는다. 넣은 적이 없으면 시도도 없다. */
function homeRegionOf(auctions: readonly SourceAuction[]) {
  const auctionCount = auctions.length;
  return auctionCount === 0
    ? null
    : { sido: sidoReference(HOME_SIDO), auctionCount, countedAuctions: auctionCount };
}

export function homeResponse(
  input: HomeInput & {
    readonly connected: boolean;
    /** 새 결과는 고른 사업장과 상관없이 계정 전부에서 센다. */
    readonly all: readonly SourceAuction[];
    readonly seenThrough: string;
    /** `include=region`을 물었는가다. */
    readonly withRegion: boolean;
    /** `include=closing-today`를 물었는가다. */
    readonly withClosing: boolean;
    /** 담은 마지막 결과 수집의 시각이다. 묻지 않았으면 null이고, 그때는 응답에 싣지 않는다. */
    readonly resultsThrough: string | null;
  }
) {
  const { auctions, nameOf } = input;
  const ofMonth = auctions
    .filter((auction) => monthOf(auction) === HOME_MONTH)
    .toSorted(latestFirst);
  const rows = rowsOf(ofMonth, nameOf);
  const figures = comparisonOf(inYear(auctions), 'selected');
  return myHomeV2ResponseSchema.parse({
    today: HOME_TODAY,
    month: HOME_MONTH,
    businesses: input.businesses.map(({ businessId }) => ({
      businessId,
      linked: input.linked,
      extensionConnectedAt: input.connected ? '2026-12-01T01:00:00Z' : null
    })),
    ...(input.withRegion ? { region: homeRegionOf(auctions) } : {}),
    situation: situationOf({ ...input, auctions: input.all }),
    openingDay: openingDayOf(input),
    ...(input.withClosing ? { closingToday: closingTodayOf(input) } : {}),
    thisMonth:
      rows.length === 0
        ? { kind: 'empty', month: HOME_MONTH }
        : {
            kind: 'rows',
            month: HOME_MONTH,
            figures: figuresOf(ofMonth),
            days: daysOf(ofMonth, HOME_MONTH),
            total: rows.length,
            rows: rows.slice(0, 1000)
          },
    replayWins:
      figures.compared === 0
        ? { kind: 'no-replay', fromMonth: FROM_MONTH, throughMonth: HOME_MONTH }
        : {
            kind: 'counted',
            fromMonth: FROM_MONTH,
            throughMonth: HOME_MONTH,
            figures,
            months: monthly(auctions, 'selected')
          },
    basis: {
      asOf: HOME_NOW,
      calculationVersion: 'home-2',
      roundSummaryBuildId: '40',
      ...(input.resultsThrough === null
        ? {}
        : { collected: { resultsThrough: input.resultsThrough, publicationsAfterBuild: 0 } }),
      replayBuild: BUILD
    }
  });
}

function monthly(auctions: readonly SourceAuction[], method: ValueMethod) {
  const opened = inYear(auctions);
  return MONTHS.map((month) => ({
    month,
    figures: comparisonOf(
      opened.filter((auction) => monthOf(auction) === month),
      method
    )
  }));
}

export function rankingResponse(input: HomeInput & { readonly cumulative: boolean }) {
  const { businesses, nameOf } = input;
  const opened = inYear(input.auctions);
  const all = rankingOf(opened, nameOf);
  const upTo = MONTHS.map((month) =>
    rankingOf(
      opened.filter((auction) => monthOf(auction) <= month),
      nameOf
    )
  );
  const inSeries = new Set([
    ...upTo.flatMap((ranks) => ranks.slice(0, 10).map((entry) => entry.supplierPartyId)),
    ...businesses.map((business) => business.supplierPartyId)
  ]);
  return myWinnerRankingV1ResponseSchema.parse({
    fromMonth: FROM_MONTH,
    throughMonth: HOME_MONTH,
    entered: opened.length,
    awarded: opened.filter((auction) => winnerParty(auction) !== null).length,
    winnerCount: all.length,
    top: all.slice(0, 12),
    businesses: businesses.map(({ businessId, supplierPartyId }) => {
      const found = all.find((entry) => entry.supplierPartyId === supplierPartyId);
      return {
        businessId,
        linked: input.linked,
        rank: found?.rank ?? null,
        auctionCount: found?.auctionCount ?? 0
      };
    }),
    ...(input.cumulative
      ? {
          cumulative: {
            months: MONTHS.map((month, index) => ({ month, top: upTo[index]!.slice(0, 10) })),
            series: [...inSeries].map((supplierPartyId) => {
              const mine = upTo.map((ranks) =>
                ranks.find((entry) => entry.supplierPartyId === supplierPartyId)
              );
              return {
                supplierPartyId,
                name: nameOf(supplierPartyId).name,
                counts: mine.map((entry) => entry?.auctionCount ?? 0),
                ranks: mine.map((entry) => entry?.rank ?? null)
              };
            })
          }
        }
      : {}),
    basis: { asOf: HOME_NOW, calculationVersion: 'winner-ranking-1', roundSummaryBuildId: '40' }
  });
}

export function methodsResponse(
  input: HomeInput & {
    readonly method: ValueMethod | null;
    readonly cursor: string | null;
    readonly include: readonly string[];
    /** 센 달 구간이다. 묻지 않은 요청은 최근 1년이다. */
    readonly fromMonth?: string | null;
    readonly throughMonth?: string | null;
  }
) {
  const { method, nameOf } = input;
  const fromMonth = input.fromMonth ?? FROM_MONTH;
  const throughMonth = input.throughMonth ?? HOME_MONTH;
  const isAsked = (month: string) => month >= fromMonth && month <= throughMonth;
  const opened = inYear(input.auctions).filter((auction) => isAsked(monthOf(auction)));
  const missed = (chosen: ValueMethod) => {
    const listed = opened
      .filter(
        (auction) =>
          winningValue(auction, chosen) !== null &&
          !auction.bids.some((bid) => resultOf(auction, bid) === 'won')
      )
      .toSorted(latestFirst);
    const start =
      input.cursor === null
        ? 0
        : listed.findIndex((auction) => auction.auctionId === input.cursor) + 1;
    const page = listed.slice(start, start + MISSED_PAGE);
    return {
      method: chosen,
      total: listed.length,
      rows: page.map((auction) => {
        const party = winnerParty(auction);
        return {
          auctionId: auction.auctionId,
          openedAt: auction.openedAt,
          organization: organizationOf(auction),
          itemLabel: auction.itemLabel,
          title: auction.title,
          bidderCount: auction.bidderCount,
          baseAmount: { amount: `${auction.base}.00`, currency: 'KRW' },
          floor: rateValue(auction, auction.floor),
          methodValue: rateValue(auction, winningValue(auction, chosen)!),
          winning: rateValue(auction, winningRate(auction)!),
          winner: party === null ? null : { supplierPartyId: party, name: nameOf(party).name },
          mine: auction.bids.map((bid) => ({
            businessId: bid.businessId,
            value: rateValue(auction, bid.rate),
            result: resultOf(auction, bid)
          }))
        };
      }),
      nextCursor: start + MISSED_PAGE < listed.length ? page.at(-1)!.auctionId : null
    };
  };
  return myValueMethodWinsV1ResponseSchema.parse({
    fromMonth,
    throughMonth,
    methods: VALUE_METHODS.map((entry) => ({
      method: entry,
      figures: comparisonOf(opened, entry),
      months: monthly(input.auctions, entry).filter(({ month }) => isAsked(month))
    })),
    ...(method === null ? {} : { missed: missed(method) }),
    ...(input.include.includes('selected-source')
      ? { selectedSource: selectedSourceOf(opened, MONTHS.filter(isAsked)) }
      : {}),
    basis: {
      asOf: HOME_NOW,
      calculationVersion: 'value-method-wins-1',
      roundSummaryBuildId: '40',
      replayBuild: BUILD
    }
  });
}

export function monthResponse(input: HomeInput & { readonly month: string }) {
  const opened = input.auctions.filter(
    (auction) => monthOf(auction) === input.month && isOpened(auction)
  );
  const span = {
    fromMonth: input.month,
    throughMonth: input.month,
    figures: figuresOf(opened)
  };
  const periods = {
    months: [{ month: input.month, figures: span.figures }],
    years: [span],
    total: span
  };
  return myResultPeriodsV1ResponseSchema.parse({
    fromMonth: input.month,
    throughMonth: input.month,
    ...periods,
    daysOfMonth: { month: input.month, days: daysOf(input.auctions, input.month) },
    reports: [],
    // 홈은 사업장마다의 숫자를 읽지 않는다. 계약이 요구해 계정 숫자를 그대로 싣는다.
    businesses: input.businesses.map(({ businessId }) => ({
      businessId,
      linked: input.linked,
      ...periods
    })),
    meta: {
      asOf: HOME_NOW,
      calculationVersion: 'result-periods-1',
      roundSummaryBuildId: '40',
      replayBuild: BUILD
    }
  });
}

export function dayResponse(
  input: HomeInput & { readonly day: string; readonly cursor: string | null }
) {
  const opened = input.auctions
    .filter((auction) => auction.day === input.day && isOpened(auction))
    .toSorted(latestFirst);
  const rows = opened.flatMap((auction) =>
    auction.bids.map((bid) => ledgerRow(auction, bid, input.nameOf))
  );
  const start = input.cursor === null ? 0 : Number(input.cursor.replace('page:', ''));
  const end = start + LEDGER_PAGE;
  const figures = figuresOf(opened);
  return myAuctionLedgerV1ResponseSchema.parse({
    month: input.day.slice(0, 7),
    months: [],
    pass: { state: 'outside-pass' },
    businesses: input.businesses.map(({ businessId }) => ({ businessId, linked: input.linked })),
    summary: {
      total: figures.entered,
      won: figures.won,
      aboveFloor: figures.aboveFloor,
      belowFloor: figures.belowFloor,
      failed: figures.failed,
      unknown: figures.unknown,
      rosterPending: figures.rosterPending
    },
    rows: rows.slice(start, end),
    nextCursor: end < rows.length ? `page:${end}` : null,
    meta: {
      asOf: HOME_NOW,
      calculationVersion: 'auction-ledger-3',
      roundSummaryBuildId: '40',
      learnedValueBuild: null,
      replayBuild: BUILD
    }
  });
}
