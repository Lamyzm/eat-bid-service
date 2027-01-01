/**
 * @module 책임: 공고 상세(#1181·#1183)가 읽는 공고, 내 결과, 학교 회차, 업체 목록, 여러 공고 명단, 방식별 값을 지어낸 자료(`world.ts`)로
 * 답하는 브라우저 시험 전용 응답기다. 제품 코드는 import하지 않는다.
 */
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
  hasEntered,
  hasPass,
  hasSameValue,
  hasSeen,
  isComputed,
  isOffered,
  readinessResponse
} from './account-scene';
import { ownBidsResponse, roundHistoryResponse } from './history-responses';
import { nearResponse } from './near-responses';
import { SIDO, SIGUNGU, regionResponse } from './region-responses';
import { chosenMethod, recommendedRate, valueVersion } from './value-source';
import {
  BEFORE_ID,
  BEFORE_LOW_FLOOR_ID,
  BOARD_ORGANIZATION_ID,
  BOARD_RESET_PATH,
  BOARD_ROSTER_ARRIVE_PATH,
  BROKEN_ID,
  BROKEN_ORGANIZATION_ID,
  BOARD_SCHOOL,
  FAILED_ID,
  FAILED_LONG_AGO_ID,
  FAILED_NOT_ENTERED_ID,
  LONG_AGO_ID,
  LOW_FLOOR_ID,
  LATE_ID,
  OPENED_ID,
  LATE_ORGANIZATION_ID,
  NOT_ENTERED_ID,
  NOT_ENTERED_ORGANIZATION_ID,
  WAITING_ID,
  firmName,
  kstAt,
  minutesFromNow,
  modelRate,
  offerRate,
  organizationOf,
  pastRound,
  replayRank,
  roundsOf,
  schoolRounds,
  winnerOf,
  type Round
} from './world';

let arrived = false;

const MODELS = ['k2', 'v6', 'b0', 'national'] as const;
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

const isBefore = (auctionId: string) =>
  auctionId === BEFORE_ID || auctionId === BEFORE_LOW_FLOOR_ID;

/** 명단이 나온 공고와 아직 안 나온 공고 넷을 한 이름으로 찾는다. */
function roundOf(auctionId: string): Round | undefined {
  const rounds = schoolRounds();
  const [sample] = rounds.filter((round) => round.id === '9301');
  if (sample === undefined) return undefined;
  if (isBefore(auctionId)) {
    const round =
      auctionId === BEFORE_ID ? sample : rounds.find((other) => other.id === LOW_FLOOR_ID);
    return round && { ...round, id: auctionId, openedAt: minutesFromNow(18) };
  }
  if (auctionId === WAITING_ID)
    return { ...sample, id: WAITING_ID, openedAt: minutesFromNow(-8), bids: sample.bids };
  if (auctionId === FAILED_ID)
    return { ...sample, id: FAILED_ID, openedAt: kstAt(-1, 11, 30), bids: sample.bids.slice(-3) };
  if (auctionId === FAILED_NOT_ENTERED_ID)
    return { ...sample, id: auctionId, openedAt: kstAt(-1, 11, 30), bids: [] };
  if (auctionId === NOT_ENTERED_ID)
    return roundsOf(NOT_ENTERED_ORGANIZATION_ID).find(({ id }) => id === auctionId);
  if (auctionId === FAILED_LONG_AGO_ID) {
    const beside = rounds.find(({ id }) => id === LONG_AGO_ID);
    return beside && { ...beside, id: auctionId, bids: [] };
  }
  if (auctionId === BROKEN_ID || auctionId === LATE_ID) return { ...sample, id: auctionId };
  return pastRound(auctionId);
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
    organization: { organizationId: organizationOf(round.id), name: BOARD_SCHOOL, type: 'school' },
    schedule: { announcedAt: kstAt(-9), deadlineAt: round.openedAt, openedAt: round.openedAt },
    pricing: {
      baseAmount: won(round.base),
      plannedAmount: isBefore(round.id)
        ? null
        : won((round.base * round.floor) / Number(round.floorRate))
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
      sigungu: SIGUNGU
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
    rows: businessesFor(request).businesses.map(({ businessId, supplier }, index) => {
      const party = supplier.kind === 'linked' ? supplier.supplierPartyId : '';
      const bid = hasEntered(request, index)
        ? round.bids.find((line) => line.party === party)
        : undefined;
      const same = hasSameValue(request);
      const value = same ? modelRate(round, party, 'national') : offerRate(round, party);
      const position = value === null ? null : at(round, value);
      return {
        businessId,
        bid: bid === undefined ? null : at(round, bid.rate),
        eatbid:
          position === null
            ? { state: 'floor-rate-excluded' as const }
            : !isOffered(request, index)
              ? { state: 'not-offered' as const }
              : !hasPass(request)
                ? { state: 'no-pass' as const }
                : !isComputed(request, index)
                  ? { state: 'not-computed' as const }
                  : {
                      state: 'value' as const,
                      modelId: same ? ('national' as const) : ('k2' as const),
                      position: { amount: position.amount, baseRelativeRate: position.rate },
                      nationalReason: same ? { reason: 'few-bids' as const, bidCount: 3 } : null,
                      basis: 'live' as const
                    }
      };
    })
  };
}

/** 이 사업장이 마감 전에 마지막으로 본 값이다. 넣었는지와 상관없이 싣는다. */
function shownValue(request: Request, round: Round, party: string) {
  if (!hasPass(request)) return { state: 'none' as const, reason: 'outside-pass' as const };
  const value = hasSeen(request) ? offerRate(round, party) : null;
  return value === null
    ? { state: 'none' as const, reason: 'not-computed' as const }
    : { state: 'value' as const, value: at(round, value), modelVersion: 'fixture-k2' };
}

function outcomeResponse(request: Request, round: Round) {
  const asOf = minutesFromNow(0);
  if (isBefore(round.id))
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
        // 원천은 하한미달 줄에도 순위를 적는다. 화면이 순위만 보고 등수라 하지 않는지 이 줄이 잡는다.
        rank:
          bid === undefined
            ? null
            : {
                rank: Math.max(1, rank),
                of: round.bids.filter((line) => line.rate >= round.floor).length
              },
        gapPp: bid === undefined || winner === null ? null : rate(bid.rate - winner.rate),
        shownValue: shownValue(request, round, party),
        sameAsShown: null
      };
    }),
    meta: { calculationVersion: 'outcome-v1', roundSummaryBuildId: '88', learnedValueBuild: null }
  });
}

const DAY = 86_400_000;

/** 기간의 끝이다. `around`를 보내면 그 시각 뒤로 기간의 반을 두되 지금을 넘지 않는다. */
function periodEnd(url: URL, days: number): number {
  const around = url.searchParams.get('around');
  return around === null
    ? Date.now()
    : Math.min(Date.now(), Date.parse(around) + (days / 2 - 30) * DAY);
}

function matching(url: URL): readonly Round[] {
  const items = url.searchParams.getAll('items');
  const before = url.searchParams.get('before');
  const days = Math.round((url.searchParams.get('period') === '12m' ? 12 : 24) * 30.4);
  const to = periodEnd(url, days);
  return roundsOf(askedOrganization(url)).filter(
    (round) =>
      Date.parse(round.openedAt) >= to - days * DAY &&
      Date.parse(round.openedAt) < to &&
      (before === null || Date.parse(round.openedAt) < Date.parse(before)) &&
      (items.length === 0 || round.items.some((item) => items.includes(item)))
  );
}

/** 서버처럼 물은 요청에만 하한미달 판정을 싣는다. */
function judgedBy(url: URL, round: Round) {
  const asked = url.searchParams.getAll('include').includes('below-floor');
  return (bid: Round['bids'][number]) => (asked ? { belowFloor: bid.rate < round.floor } : {});
}

/** 명단의 점을 실을 공고다. 최근 공고부터, `around`를 보냈으면 그 시각에 가까운 공고부터다. */
function pointedIds(url: URL, rounds: readonly Round[]): ReadonlySet<string> {
  const around = Date.parse(url.searchParams.get('around') ?? minutesFromNow(0));
  const farFrom = (round: Round) => Math.abs(Date.parse(round.openedAt) - around);
  return new Set(
    rounds
      .toSorted((left, right) => farFrom(left) - farFrom(right))
      .slice(0, Number(url.searchParams.get('pointsLimit') ?? 12))
      .map(({ id }) => id)
  );
}

function roundsResponse(url: URL) {
  const rounds = matching(url);
  const unfiltered = new URL(url);
  unfiltered.searchParams.delete('items');
  const every = matching(unfiltered);
  const pointed = pointedIds(url, rounds);
  const withPoints = url.searchParams.getAll('include').includes('points');
  return organizationRoundsV1ResponseSchema.parse({
    rounds: rounds.map((round) => {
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
              points: pointed.has(round.id)
                ? round.bids.map((bid) => ({
                    supplierPartyId: bid.party,
                    rate: rate(bid.rate),
                    ...judgedBy(url, round)(bid)
                  }))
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
  const split = url.searchParams.getAll('include').includes('floor-split');
  const tally = new Map<string, { bids: number; won: number; above: number }>();
  for (const round of rounds)
    for (const bid of round.bids) {
      const line = tally.get(bid.party) ?? { bids: 0, won: 0, above: 0 };
      tally.set(bid.party, {
        bids: line.bids + 1,
        won: line.won + Number(round.bids.length > 1 && winnerOf(round)?.party === bid.party),
        above: line.above + Number(bid.rate >= round.floor)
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
        wonCount: line.won,
        ...(split
          ? {
              aboveFloorCount: line.above,
              belowFloorCount: line.bids - line.above,
              undeterminedCount: 0
            }
          : {})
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
      if (isBefore(auctionId) || (auctionId === WAITING_ID && !arrived))
        return { auctionId, state: 'pending' };
      return {
        auctionId,
        state: 'observed',
        rows: round.bids.map((bid, index) => ({
          supplierPartyId: bid.party,
          name: firmName(bid.party),
          amount: at(round, bid.rate).amount,
          rate: rate(bid.rate),
          ...judgedBy(url, round)(bid),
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
    calculationVersion: valueVersion(request),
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
        selections: months.toSorted().map((month) => ({
          month,
          modelId: chosenMethod(request, businessId, month),
          reason: 'leader'
        })),
        replayedAuctions: ids.filter((id) => {
          const round = roundOf(id);
          return round !== undefined && modelRate(round, party, 'k2') !== null;
        }).length,
        rows: ids.map((auctionId) => {
          const round = roundOf(auctionId);
          // 홈의 자료에서 온 공고는 이 자료에 없다. 서버도 모르는 공고는 오류 대신 값 없음으로 답한다.
          if (round === undefined) {
            const none = { state: 'none', reason: 'not-computed' } as const;
            return {
              auctionId,
              openedMonth: null,
              replay: none,
              models: MODELS.map((modelId) => ({ modelId, ...none }))
            };
          }
          const winner = winnerOf(round);
          const reason = round.floorRate === '90.000' ? 'not-computed' : 'not-offered';
          const chosen = recommendedRate(request, round, { businessId, party });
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
                    modelId: chosenMethod(request, businessId, round.openedAt.slice(0, 7)),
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

const LATE_MILLISECONDS = 6_000;

function unavailable(): Response {
  return Response.json(
    {
      type: 'https://eatbid.dev/problems/dependency-unavailable',
      title: '의존성을 사용할 수 없음',
      status: 503,
      code: 'DEPENDENCY_UNAVAILABLE',
      requestId: 'fixture-request-503'
    },
    { status: 503 }
  );
}

/** 학교 하나를 묻는 조회의 기관 번호다. */
function askedOrganization(url: URL): string | null {
  return (
    /^\/api\/v1\/(?:organizations\/(\d+)\/(?:rounds|round-history|bidders)|me\/organizations\/(\d+)\/bids)$/
      .exec(url.pathname)
      ?.slice(1)
      .find((id) => id !== undefined) ?? url.searchParams.get('organizationId')
  );
}

function schoolResponse(request: Request, url: URL): Response | undefined {
  const organizationId = askedOrganization(url) ?? '';
  if (url.pathname.endsWith('/round-history')) return roundHistoryResponse(organizationId, url);
  if (url.pathname.endsWith('/bids')) return ownBidsResponse(organizationId, request);
  if (url.pathname.endsWith('/rounds')) return Response.json(roundsResponse(url));
  if (url.pathname.endsWith('/bidders')) return Response.json(biddersResponse(url));
  return regionResponse(url);
}

/** 홈과 결과 시험의 공고(80만 번대)는 상세와 개찰 결과를 개찰한 공고의 것으로 답한다. 명단과 방식별 값은 이 번호로 답하지 않는다. 목록에서 들어간 상세의 칸을 펼쳐 볼 수
 * 있다. */
const askedRound = (auctionId: string) => {
  const opened = roundOf(OPENED_ID);
  return auctionId.startsWith('80') && opened !== undefined
    ? { ...opened, id: auctionId }
    : roundOf(auctionId);
};

export function auctionBoardResponse(request: Request): Response | Promise<Response> | undefined {
  const url = new URL(request.url);
  const { pathname, searchParams } = url;
  if (pathname === BOARD_ROSTER_ARRIVE_PATH || pathname === BOARD_RESET_PATH) {
    arrived = pathname === BOARD_ROSTER_ARRIVE_PATH;
    return new Response(null, { status: 204 });
  }
  const auction = /^\/api\/v1\/auctions\/(9[3-7]\d\d|80\d{4})$/.exec(pathname);
  if (auction !== null) {
    const round = askedRound(auction[1]!);
    if (round === undefined) return undefined;
    return Response.json(auctionResponse(round, searchParams.get('include') === 'rebid'));
  }
  const outcome = /^\/api\/v1\/me\/auctions\/(9[3-7]\d\d|80\d{4})\/outcome$/.exec(pathname);
  if (outcome !== null) {
    const round = askedRound(outcome[1]!);
    return round === undefined ? undefined : Response.json(outcomeResponse(request, round));
  }
  if (pathname === '/api/v1/auction-rosters')
    return searchParams.getAll('ids').includes(BROKEN_ID)
      ? unavailable()
      : Response.json(rostersResponse(url));
  if (pathname === '/api/v1/me/auction-model-values')
    return searchParams.getAll('auctionId').includes(BROKEN_ID)
      ? unavailable()
      : Response.json(modelValuesResponse(request, url));
  if (pathname === '/api/v1/me/readiness') return readinessResponse(request);
  switch (askedOrganization(url)) {
    case BOARD_ORGANIZATION_ID:
    case NOT_ENTERED_ORGANIZATION_ID:
      return schoolResponse(request, url);
    case BROKEN_ORGANIZATION_ID:
      return unavailable();
    case LATE_ORGANIZATION_ID: {
      const found = schoolResponse(request, url);
      return found === undefined ? undefined : Bun.sleep(LATE_MILLISECONDS).then(() => found);
    }
    default:
      return nearResponse(request, url);
  }
}
