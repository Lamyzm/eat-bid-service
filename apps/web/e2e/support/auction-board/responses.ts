/**
 * @module 책임: 공고 상세(#1181·#1183)가 읽는 공고, 내 결과, 학교 회차, 업체 목록, 여러 공고 명단, 방식별 값, 지역 분포와 달마다 값을 지어낸 자료(`world.ts`)로
 * 답하는 브라우저 시험 전용 응답기다. 제품 코드는 import하지 않는다.
 */
import {
  analysisDistributionV1ResponseSchema,
  analysisMonthlyV1ResponseSchema,
  analysisV1Operations
} from '@eatbid/contracts/api/v1/analysis';
import {
  AUCTION_ITEM_ATOMS,
  auctionRostersV1ResponseSchema,
  auctionV1ResponseSchema
} from '@eatbid/contracts/api/v1/auctions';
import {
  myAuctionModelValuesV1ResponseSchema,
  myAuctionOutcomeV1ResponseSchema
} from '@eatbid/contracts/api/v1/me';
import {
  organizationBiddersV1ResponseSchema,
  organizationRoundsV1ResponseSchema
} from '@eatbid/contracts/api/v1/organizations';

import { businessesFor } from '../my-businesses-fixture';
import {
  BEFORE_ID,
  BOARD_ORGANIZATION_ID,
  BOARD_SCHOOL,
  FAILED_ID,
  WAITING_ID,
  firmName,
  kstAt,
  minutesFromNow,
  modelRate,
  regionRates,
  replayRank,
  schoolRounds,
  winnerOf,
  type Round
} from './world';

/** 명단 대기 공고(9303)의 명단을 들인다. 계약 경로가 아니라 시험이 부르는 제어 경로다. */
export const BOARD_ROSTER_ARRIVE_PATH = '/__auction-board-arrive';
export const BOARD_RESET_PATH = '/__auction-board-reset';
let arrived = false;

const MODELS = ['k2', 'v6', 'b0', 'national'] as const;
const SIDO = {
  codeValueId: '41',
  code: '48',
  scheme: 'eat:auction-location-sido',
  label: '경남'
} as const;

const rate = (value: number, digits = 4) =>
  ({ value: value.toFixed(digits), unit: 'percentage-points' }) as const;
const won = (amount: number) => ({ amount: `${Math.ceil(amount)}.00`, currency: 'KRW' }) as const;
const at = (round: Round, value: number) => ({
  rate: rate(value),
  amount: won((round.base * value) / 100)
});
const lineage = () => ({
  buildId: '88',
  sourceReleaseId: null,
  calcVersion: 'round-v3',
  computedAt: minutesFromNow(-40),
  coverage: null,
  regionScheme: null
});

function outcomeOf(round: Round) {
  const winner = winnerOf(round);
  if (round.bids.length <= 1) return { state: 'failed' as const };
  return winner === null
    ? { state: 'failed' as const }
    : { state: 'awarded' as const, winning: at(round, winner.rate) };
}

/** 명단이 나온 공고와 아직 안 나온 공고 셋을 한 이름으로 찾는다. */
function roundOf(auctionId: string): Round | undefined {
  const rounds = schoolRounds();
  const [sample] = rounds.filter((round) => round.id === '9301');
  if (sample === undefined) return undefined;
  if (auctionId === BEFORE_ID)
    return { ...sample, id: BEFORE_ID, openedAt: minutesFromNow(18), bids: sample.bids };
  if (auctionId === WAITING_ID)
    return { ...sample, id: WAITING_ID, openedAt: minutesFromNow(-8), bids: sample.bids };
  if (auctionId === FAILED_ID)
    return { ...sample, id: FAILED_ID, openedAt: kstAt(-1, 11, 30), bids: sample.bids.slice(-3) };
  return rounds.find((round) => round.id === auctionId);
}

function auctionResponse(round: Round, withRebid: boolean) {
  return auctionV1ResponseSchema.parse({
    identity: {
      auctionId: round.id,
      revisionId: `${round.id}1`,
      externalBidId: `fixture-${round.id}`,
      displayBidNumber: `E261120-00${round.id}-0`,
      title: `${BOARD_SCHOOL} 12월 급식 ${round.items.join('·')} 구매`,
      status: '진행중'
    },
    organization: { organizationId: BOARD_ORGANIZATION_ID, name: BOARD_SCHOOL, type: 'school' },
    schedule: { announcedAt: kstAt(-9), deadlineAt: round.openedAt, openedAt: round.openedAt },
    pricing: {
      baseAmount: won(round.base),
      plannedAmount:
        round.id === BEFORE_ID ? null : won((round.base * round.floor) / Number(round.floorRate))
    },
    provenance: {
      sourceSystem: 'eat',
      observationId: '12',
      normalizedRecordId: '13',
      contentSha256: 'a'.repeat(64)
    },
    terms: {
      floorRate: { value: round.floorRate, unit: 'percentage-points' },
      awardMethod: { codeValueId: '31', code: '003', scheme: 'eat:award-method', label: '적격심사' }
    },
    location: {
      sido: SIDO,
      sigungu: {
        codeValueId: '43',
        code: '48250',
        scheme: 'eat:auction-location-sigungu',
        label: '김해시'
      }
    },
    classification: { itemLabel: round.items.join(',') },
    participation: null,
    latestObservation: { state: 'reflected' },
    ...(withRebid
      ? {
          rebid:
            round.id === FAILED_ID
              ? { auctionId: BEFORE_ID, displayBidNo: `E261120-00${BEFORE_ID}-0` }
              : null
        }
      : {})
  });
}

function beforeOpening(request: Request, round: Round) {
  return {
    calculationVersion: 'before-v1',
    rows: businessesFor(request).businesses.map(({ businessId, supplier }) => {
      const party = supplier.kind === 'linked' ? supplier.supplierPartyId : '';
      const bid = round.bids.find((line) => line.party === party);
      const own = modelRate(round, party, 'k2');
      const value = own ?? modelRate(round, party, 'national');
      const position = value === null ? null : at(round, value);
      return {
        businessId,
        bid: bid === undefined ? null : at(round, bid.rate),
        eatbid:
          position === null
            ? { state: 'floor-rate-excluded' as const }
            : {
                state: 'value' as const,
                modelId: own === null ? ('national' as const) : ('k2' as const),
                position: { amount: position.amount, baseRelativeRate: position.rate },
                nationalReason: own === null ? { reason: 'few-bids' as const, bidCount: 3 } : null,
                basis: 'live' as const
              }
      };
    })
  };
}

function outcomeResponse(request: Request, round: Round) {
  const asOf = minutesFromNow(0);
  if (round.id === BEFORE_ID)
    return myAuctionOutcomeV1ResponseSchema.parse({
      state: 'not-opened',
      asOf,
      rosterExpectedAt: minutesFromNow(38),
      beforeOpening: beforeOpening(request, round)
    });
  if (round.id === WAITING_ID && !arrived)
    return myAuctionOutcomeV1ResponseSchema.parse({
      state: 'roster-pending',
      asOf,
      openedAt: round.openedAt,
      rosterExpectedAt: minutesFromNow(12),
      businessIds: businessesFor(request).businesses.map(({ businessId }) => businessId),
      beforeOpening: beforeOpening(request, round)
    });
  const winner = winnerOf(round);
  return myAuctionOutcomeV1ResponseSchema.parse({
    state: 'opened',
    asOf,
    openedAt: round.openedAt,
    outcome: outcomeOf(round),
    floor: at(round, round.floor),
    bidderCount: round.bids.length,
    rows: businessesFor(request).businesses.map(({ businessId, supplier }) => {
      const party = supplier.kind === 'linked' ? supplier.supplierPartyId : '';
      const bid = round.bids.find((line) => line.party === party);
      const rank = bid === undefined ? 0 : replayRank(round, party, bid.rate);
      return {
        businessId,
        result:
          bid === undefined
            ? 'not-bid'
            : rank === 0
              ? 'below-floor'
              : rank === 1
                ? 'won'
                : 'above-floor',
        bid: bid === undefined ? null : at(round, bid.rate),
        rank:
          rank === 0
            ? null
            : { rank, of: round.bids.filter((line) => line.rate >= round.floor).length },
        gapPp: bid === undefined || winner === null ? null : rate(bid.rate - winner.rate),
        shownValue: { state: 'none', reason: 'not-computed' },
        sameAsShown: null
      };
    }),
    meta: { calculationVersion: 'ledger-v1', roundSummaryBuildId: '88', learnedValueBuild: null }
  });
}

function matching(url: URL): readonly Round[] {
  const items = url.searchParams.getAll('items');
  const before = url.searchParams.get('before');
  const months = url.searchParams.get('period') === '12m' ? 12 : 24;
  const from = kstAt(-Math.round(months * 30.4));
  return schoolRounds().filter(
    (round) =>
      round.openedAt >= from &&
      (before === null || Date.parse(round.openedAt) < Date.parse(before)) &&
      (items.length === 0 || round.items.some((item) => items.includes(item)))
  );
}

function roundsResponse(url: URL) {
  const rounds = matching(url);
  const every = matching(new URL(`${url.origin}${url.pathname}`));
  const limit = Number(url.searchParams.get('pointsLimit') ?? 12);
  const withPoints = url.searchParams.getAll('include').includes('points');
  return organizationRoundsV1ResponseSchema.parse({
    rounds: rounds.map((round, index) => {
      const winner = round.bids.length > 1 ? winnerOf(round) : null;
      return {
        auctionId: round.id,
        openedAt: round.openedAt,
        displayBidNo: `E261120-00${round.id}-0`,
        items: round.items,
        floorRate: { value: round.floorRate, unit: 'percentage-points' },
        baseAmount: won(round.base),
        floor: at(round, round.floor),
        outcome: outcomeOf(round),
        winner:
          winner === null ? null : { supplierPartyId: winner.party, name: firmName(winner.party) },
        bidderCount: round.bids.length,
        ...(withPoints
          ? {
              points:
                index < limit
                  ? round.bids.map((bid) => ({ supplierPartyId: bid.party, rate: rate(bid.rate) }))
                  : null
            }
          : {})
      };
    }),
    facets: {
      items: AUCTION_ITEM_ATOMS.map((item) => ({
        item,
        count: every.filter((round) => round.items.includes(item)).length
      })),
      itemUnobserved: 0
    },
    meta: {
      asOf: minutesFromNow(0),
      window: { openedFrom: kstAt(-730), openedBefore: minutesFromNow(0) },
      lineage: lineage(),
      sampleCount: rounds.length
    }
  });
}

function biddersResponse(url: URL) {
  const rounds = matching(url);
  const tally = new Map<string, { bids: number; won: number }>();
  for (const round of rounds)
    for (const bid of round.bids) {
      const line = tally.get(bid.party) ?? { bids: 0, won: 0 };
      tally.set(bid.party, {
        bids: line.bids + 1,
        won: line.won + Number(round.bids.length > 1 && winnerOf(round)?.party === bid.party)
      });
    }
  const items = url.searchParams.getAll('items');
  return organizationBiddersV1ResponseSchema.parse({
    bidders: [...tally]
      .toSorted(([, a], [, b]) => b.bids - a.bids || b.won - a.won)
      .map(([party, line]) => ({
        supplierPartyId: party,
        name: firmName(party),
        bidCount: line.bids,
        wonCount: line.won
      })),
    meta: {
      asOf: minutesFromNow(0),
      window: { fromMonth: kstAt(-700).slice(0, 7), throughMonth: kstAt(0).slice(0, 7) },
      lineage: lineage(),
      auctionCount: rounds.length,
      bidderCount: tally.size,
      ...(items.length === 0 ? {} : { items, roundSummaryBuild: lineage() })
    }
  });
}

function rostersResponse(url: URL) {
  return auctionRostersV1ResponseSchema.parse({
    rosters: url.searchParams.getAll('ids').map((auctionId) => {
      const round = roundOf(auctionId);
      if (round === undefined) return { auctionId, state: 'not-found' };
      if (auctionId === BEFORE_ID || (auctionId === WAITING_ID && !arrived))
        return { auctionId, state: 'pending' };
      return {
        auctionId,
        state: 'observed',
        rows: round.bids.map((bid, index) => ({
          supplierPartyId: bid.party,
          name: firmName(bid.party),
          amount: at(round, bid.rate).amount,
          rate: rate(bid.rate),
          rank: index + 1,
          submittedAt: null
        }))
      };
    }),
    meta: { asOf: minutesFromNow(0), roundSummaryBuild: lineage() }
  });
}

function modelValuesResponse(request: Request, url: URL) {
  const businesses = businessesFor(request).businesses;
  const ids = url.searchParams.getAll('auctionId');
  return myAuctionModelValuesV1ResponseSchema.parse({
    asOf: minutesFromNow(0),
    calculationVersion: 'model-values-v2',
    modelIds: MODELS,
    basis: {
      roundSummaryBuildId: '88',
      replayBuild: { buildId: '91', computedAt: minutesFromNow(-90) },
      replayScope: 'entered-rounds',
      selectionRuleVersion: 'sel-2026-12-16',
      nationalRuleVersion: '2026-10-10'
    },
    businesses: url.searchParams.getAll('businessId').map((businessId) => {
      const supplier = businesses.find((business) => business.businessId === businessId)?.supplier;
      const party = supplier?.kind === 'linked' ? supplier.supplierPartyId : '';
      const months = [
        ...new Set(ids.map((id) => roundOf(id)?.openedAt.slice(0, 7) ?? kstAt(0).slice(0, 7)))
      ];
      return {
        businessId,
        linked: party !== '',
        selections: months.toSorted().map((month) => ({ month, modelId: 'k2', reason: 'leader' })),
        replayedAuctions: ids.filter((id) => modelRate(roundOf(id)!, party, 'k2') !== null).length,
        rows: ids.map((auctionId) => {
          const round = roundOf(auctionId)!;
          const winner = winnerOf(round);
          const reason = round.floorRate === '90.000' ? 'not-computed' : 'not-offered';
          const chosen = modelRate(round, party, 'k2');
          const chosenWins =
            chosen !== null && winner !== null && replayRank(round, party, chosen) === 1;
          return {
            auctionId,
            openedMonth: round.openedAt.slice(0, 7),
            replay:
              chosen === null
                ? { state: 'none', reason }
                : {
                    state: 'value',
                    value: at(round, chosen),
                    modelId: 'k2',
                    won: chosenWins,
                    inSample: false
                  },
            models: MODELS.map((modelId) => {
              const value = modelRate(round, party, modelId);
              if (value === null) return { modelId, state: 'none', reason };
              const place = replayRank(round, party, value);
              return {
                modelId,
                state: 'value',
                rate: rate(value),
                inSample: false,
                won: modelId === 'national' ? null : place === 1,
                belowFloor: place === 0
              };
            })
          };
        })
      };
    })
  });
}

/** 조건이 좁을수록 건수가 준다. 어느 조건이 걸렸는지 숫자로 보이게 하려는 것이라 실제 비율은 아니다. */
function regionSample(url: URL): readonly number[] {
  const query = url.searchParams;
  let count = query.get('comparisonScope') === 'national' ? 21_340 : 3_321;
  if (query.has('listCountMin') || query.has('listCountMax')) count = Math.round(count * 0.41);
  if (query.has('baseAmountNear')) count = Math.round(count * 0.37);
  const items = query.getAll('items');
  if (items.length > 0 && !items.includes('육류'))
    count = items.includes('우유류') ? 0 : Math.round(count * 0.6);
  const days = (Date.parse(query.get('to')!) - Date.parse(query.get('from')!)) / 86_400_000;
  return regionRates(Math.round((count * days) / 365), Number(query.get('floorRate')));
}

const quantile = (sorted: readonly number[], share: number) =>
  sorted.length === 0
    ? null
    : rate(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))]!);

function distributionResponse(url: URL) {
  const rates = regionSample(url).toSorted((a, b) => a - b);
  const from = Number(url.searchParams.get('floorRate')) - 2.2;
  const below = url.searchParams.get('below');
  const bins = Array.from({ length: 64 }, (_unused, index) => {
    const low = Number((from + index * 0.1).toFixed(1));
    const high = Number((from + (index + 1) * 0.1).toFixed(1));
    return {
      from: rate(low),
      to: rate(high),
      targetCount: 0,
      comparisonCount: rates.filter((value) => value >= low && value < high).length
    };
  });
  const counted = bins.reduce((sum, bin) => sum + bin.comparisonCount, 0);
  const summary = (values: readonly number[]) => ({
    median: quantile(values, 0.5),
    belowCount: below === null ? null : values.filter((value) => value < Number(below)).length
  });
  return analysisDistributionV1ResponseSchema.parse({
    rateBasis: 'base',
    bins,
    targetOutside: { below: 0, above: 0 },
    comparisonOutside: {
      below: rates.filter((value) => value < from).length,
      above: rates.length - counted - rates.filter((value) => value < from).length
    },
    targetSummary: summary([]),
    comparisonSummary: summary(rates),
    meta: { targetTotal: 0, comparisonTotal: rates.length, build: lineage() }
  });
}

function monthlyResponse(url: URL) {
  const query = url.searchParams;
  const start = query.get('from')!;
  const end = query.get('to')!;
  const total = regionSample(url).length;
  const months: string[] = [];
  for (let month = start.slice(0, 7); month <= end.slice(0, 7); ) {
    months.push(month);
    const [year, number] = month.split('-').map(Number) as [number, number];
    month = number === 12 ? `${year + 1}-01` : `${year}-${String(number + 1).padStart(2, '0')}`;
  }
  const none = { count: 0, mean: null, p10: null, p25: null, p50: null, p75: null, p90: null };
  const rows = months.map((month, index) => {
    const values = regionRates(
      Math.round((total / months.length) * (0.7 + ((index * 37) % 11) / 16)),
      Number(query.get('floorRate')),
      ((index * 29) % 7) / 30
    ).toSorted((a, b) => a - b);
    const last = new Date(
      Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)
    ).toISOString();
    return {
      month,
      from: index === 0 ? start : `${month}-01`,
      through: index === months.length - 1 ? end : last.slice(0, 10),
      target: none,
      comparison:
        values.length === 0
          ? none
          : {
              count: values.length,
              mean: rate(values.reduce((sum, value) => sum + value, 0) / values.length),
              p10: quantile(values, 0.1),
              p25: quantile(values, 0.25),
              p50: quantile(values, 0.5),
              p75: quantile(values, 0.75),
              p90: quantile(values, 0.9)
            }
    };
  });
  return analysisMonthlyV1ResponseSchema.parse({
    rateBasis: 'base',
    months: rows,
    meta: {
      targetTotal: 0,
      comparisonTotal: rows.reduce((sum, row) => sum + row.comparison.count, 0),
      build: lineage()
    }
  });
}

export function auctionBoardResponse(request: Request): Response | undefined {
  const url = new URL(request.url);
  const { pathname } = url;
  if (pathname === BOARD_ROSTER_ARRIVE_PATH || pathname === BOARD_RESET_PATH) {
    arrived = pathname === BOARD_ROSTER_ARRIVE_PATH;
    return new Response(null, { status: 204 });
  }
  const auction = /^\/api\/v1\/auctions\/(93\d\d)$/.exec(pathname);
  if (auction !== null) {
    const round = roundOf(auction[1]!);
    if (round === undefined) return undefined;
    return Response.json(auctionResponse(round, url.searchParams.get('include') === 'rebid'));
  }
  const outcome = /^\/api\/v1\/me\/auctions\/(93\d\d)\/outcome$/.exec(pathname);
  if (outcome !== null) {
    const round = roundOf(outcome[1]!);
    return round === undefined ? undefined : Response.json(outcomeResponse(request, round));
  }
  switch (pathname) {
    case `/api/v1/organizations/${BOARD_ORGANIZATION_ID}/rounds`:
      return Response.json(roundsResponse(url));
    case `/api/v1/organizations/${BOARD_ORGANIZATION_ID}/bidders`:
      return Response.json(biddersResponse(url));
    case '/api/v1/auction-rosters':
      return Response.json(rostersResponse(url));
    case '/api/v1/me/auction-model-values':
      return Response.json(modelValuesResponse(request, url));
  }
  if (url.searchParams.get('organizationId') !== BOARD_ORGANIZATION_ID) return undefined;
  if (pathname === analysisV1Operations.findDistribution.openApiPath)
    return Response.json(distributionResponse(url));
  if (pathname === analysisV1Operations.findMonthly.openApiPath)
    return Response.json(monthlyResponse(url));
  return undefined;
}
