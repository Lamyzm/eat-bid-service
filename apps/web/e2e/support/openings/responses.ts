/** 전국 개찰 시험의 원천 줄에서 개찰일 목록, 하루 본문, 내 값, 명단 묶음 응답을 센다. 제품 코드는 import하지 않는다. */
import type { AuctionRostersV1Response } from '@eatbid/contracts/api/v1/auctions';
import type { MyOpeningDayV1Response, MyOpeningDaysV1Response } from '@eatbid/contracts/api/v1/me';
import type {
  OpeningDayV1Response,
  OpeningDaysV1Response
} from '@eatbid/contracts/api/v1/opening-days';

import {
  FIXTURE_SIDOS,
  sidoReference,
  sigunguReference
} from '../../../src/app/(workspace)/home/__fixtures__/national-regions';
import {
  noticesOn,
  plannedDayOf,
  plannedDays,
  type MySupplier,
  type OpeningBid,
  type OpeningNoticeSource
} from './notices';
import { baseRate, listedRate, points } from './rates';

type DayAuction = OpeningDayV1Response['auctions'][number];
type SidoCounts = OpeningDayV1Response['bySido'][number]['counts'];

const AS_OF = '2026-12-23T02:24:12Z';
const BUILD_ID = '77';
const money = (won: number) => ({ amount: `${won}.00`, currency: 'KRW' as const });

const lineage = {
  buildId: BUILD_ID,
  sourceReleaseId: null,
  calcVersion: 'fixture-1',
  computedAt: AS_OF,
  coverage: null,
  regionScheme: 'eat:auction-location-sido'
};
const meta = { asOf: AS_OF, lineage, calculationVersion: 'opening-day-1' };

const NO_COUNTS: SidoCounts = {
  scheduled: 0,
  rosterPending: 0,
  failed: 0,
  awarded: 0,
  unknown: 0
};
const countKey = (state: OpeningNoticeSource['state']): keyof SidoCounts =>
  state === 'roster-pending' ? 'rosterPending' : state;

export function countsBySido(
  notices: readonly OpeningNoticeSource[]
): ReadonlyMap<string | null, SidoCounts> {
  const counts = new Map<string | null, SidoCounts>();
  for (const { sidoId, state } of notices) {
    const before = counts.get(sidoId) ?? NO_COUNTS;
    const key = countKey(state);
    counts.set(sidoId, { ...before, [key]: before[key] + 1 });
  }
  return counts;
}

const sum = (counts: SidoCounts) =>
  Object.values(counts).reduce((total, count) => total + count, 0);

export function openingDaysResponse(mine: readonly MySupplier[]): OpeningDaysV1Response {
  const days = plannedDays();
  return {
    from: days[0]!.day,
    to: days.at(-1)!.day,
    days: days.map((planned) => {
      const notices = noticesOn(planned, mine);
      return {
        day: planned.day,
        total: notices.length,
        awardedCount: notices.filter(({ state }) => state === 'awarded').length,
        bySido: Array.from(countsBySido(notices), ([sidoCodeValueId, counts]) => ({
          sidoCodeValueId,
          count: sum(counts)
        }))
      };
    }),
    regions: FIXTURE_SIDOS.map(sidoReference),
    meta
  };
}

/** 하한과의 거리다. 하한에서 0.1%p 안쪽은 0.001%p, 그 밖은 0.01%p 칸이다. */
function gapPoints({ bids, base, floorWon }: OpeningNoticeSource, side: 'above' | 'below'): string {
  if (floorWon === null) return '';
  const gaps = new Set<number>();
  for (const { won } of bids) {
    if (won < floorWon !== (side === 'below')) continue;
    const gap = Math.floor((Math.abs(won - floorWon) / base) * 100_000);
    gaps.add(gap < 100 ? gap : Math.floor(gap / 10) * 10);
  }
  return Array.from(gaps)
    .toSorted((left, right) => left - right)
    .map((gap, index, sorted) => (index === 0 ? gap : gap - sorted[index - 1]!))
    .join();
}

function auctionOf(source: OpeningNoticeSource): DayAuction {
  const { base, floorWon, bids, winner, state } = source;
  const facts = {
    auctionId: source.auctionId,
    organizationLabel: source.school,
    title: source.title,
    itemLabel: source.itemLabel,
    sidoCodeValueId: source.sidoId,
    sigunguCodeValueId: source.sigunguId,
    scheduledOpeningAt: source.openedAt,
    baseAmount: money(base),
    floorRate: source.floorRate === null ? null : points(source.floorRate)
  };
  if (state !== 'awarded' && state !== 'unknown') return { ...facts, state };
  const result = {
    ...facts,
    floorBaseRate: source.floorRate === null ? null : baseRate(source.floorRate, source),
    bidderCount: bids.length,
    unobservedAmountCount: 0,
    belowFloorCount: floorWon === null ? null : bids.filter(({ won }) => won < floorWon).length
  };
  if (state === 'unknown') return { ...result, state };
  return {
    ...result,
    state,
    award: {
      name: winner?.name ?? null,
      baseRate: winner === null ? null : listedRate(winner.won, source)
    }
  };
}

export function openingDayResponse(
  day: string,
  sido: string | null,
  mine: readonly MySupplier[]
): OpeningDayV1Response {
  const planned = plannedDays().find((entry) => entry.day === day);
  const notices = planned === undefined ? [] : noticesOn(planned, mine);
  const listed = notices.filter(({ sidoId }) => sido === null || sidoId === sido);
  const sigungus = new Set(listed.map(({ sigunguId }) => sigunguId));
  return {
    day,
    sidoCodeValueId: sido,
    bySido: Array.from(countsBySido(notices), ([sidoCodeValueId, counts]) => ({
      sidoCodeValueId,
      counts
    })),
    regions: [
      ...FIXTURE_SIDOS.map(sidoReference),
      ...FIXTURE_SIDOS.flatMap((entry) => entry.sigungus.map(sigunguReference)).filter(
        ({ codeValueId }) => sigungus.has(codeValueId)
      )
    ],
    auctions: listed.map(auctionOf),
    submittedPoints: {
      aboveFloor: listed.map((notice) =>
        notice.state === 'awarded' ? gapPoints(notice, 'above') : ''
      ),
      belowFloor: listed.map((notice) =>
        notice.state === 'awarded' ? gapPoints(notice, 'below') : ''
      )
    },
    meta
  };
}

/** 다시 보기의 보통 공고에서는 하한과 낙찰 사이에 두어, 추천값이면 낙찰이었던 공고를 본다. */
function recommendedWon(
  { scene, winner }: OpeningNoticeSource,
  own: number,
  floor: number
): number {
  if (scene === 'usual' && winner !== null) return Math.round((floor + winner.won) / 2);
  return Math.round(floor + ((own * 7) % 900) * 9);
}

/** 서버의 재생 판정과 같다(`value_check/replay.py`의 `outcome_of`). 하한 위이고, 하한과 그 값 사이에 다른 업체가 없어야 한다. */
const wouldWin = (
  won: number,
  own: OpeningBid,
  { bids, floorWon }: { readonly bids: readonly OpeningBid[]; readonly floorWon: number }
): boolean =>
  won >= floorWon && bids.every((bid) => bid === own || bid.won < floorWon || bid.won >= won);

/** 내가 넣은 공고 하나의 내 줄들이다. 대표는 낙찰, 하한 위에서 낮은 값, 하한미달 가운데 높은 값 순서다. */
function myRowsOf(source: OpeningNoticeSource, mine: readonly MySupplier[]) {
  const { bids, floorWon, winner, base } = source;
  const own = bids.flatMap((bid) => {
    const business = mine.find(({ supplierPartyId }) => supplierPartyId === bid.supplierPartyId);
    return business === undefined ? [] : [{ bid, businessId: business.businessId }];
  });
  const above = own.filter(({ bid }) => floorWon === null || bid.won >= floorWon);
  const representative = own.find(({ bid }) => bid === winner) ?? above[0] ?? own.at(-1);
  return own.map((entry): MyOpeningDayV1Response['rows'][number] => {
    const { bid, businessId } = entry;
    const belowFloor = floorWon === null ? null : bid.won < floorWon;
    const won = bid === winner;
    const replayed = floorWon === null ? null : recommendedWon(source, bid.won, floorWon);
    return {
      auctionId: source.auctionId,
      businessId,
      representative: entry === representative,
      submittedAmount: money(bid.won),
      awardedAmount: winner === null ? null : money(winner.won),
      rank: belowFloor === true ? null : 1 + above.indexOf(entry),
      own: {
        value: { rate: listedRate(bid.won, source), amount: money(bid.won) },
        belowFloor,
        won
      },
      result: won ? 'won' : belowFloor === true ? 'below-floor' : 'above-floor',
      replay:
        source.floorRate !== '90.000' || replayed === null
          ? { state: 'none', reason: 'not-computed' }
          : {
              state: 'value',
              value: {
                rate: points(((replayed / base) * 100).toFixed(4)),
                amount: money(replayed)
              },
              modelId: 'k2',
              won:
                winner !== null && floorWon !== null && wouldWin(replayed, bid, { bids, floorWon }),
              inSample: false
            }
    };
  });
}

export function myOpeningDayResponse(
  day: string,
  mine: readonly MySupplier[]
): MyOpeningDayV1Response {
  const planned = plannedDays().find((entry) => entry.day === day);
  return {
    asOf: AS_OF,
    calculationVersion: 'my-opening-day-1',
    day,
    basis: { roundSummaryBuildId: BUILD_ID, replayBuild: { buildId: '78', computedAt: AS_OF } },
    rows:
      planned === undefined
        ? []
        : noticesOn(planned, mine).flatMap((source) => myRowsOf(source, mine))
  };
}

export function myOpeningDaysResponse(
  mine: readonly MySupplier[],
  businessIds: readonly string[]
): MyOpeningDaysV1Response {
  const days = plannedDays();
  const asked = businessIds.length === 0 ? null : new Set(businessIds);
  return {
    asOf: AS_OF,
    calculationVersion: 'my-opening-day-1',
    basis: { roundSummaryBuildId: BUILD_ID },
    from: days[0]!.day,
    to: days.at(-1)!.day,
    days: days.flatMap((planned) => {
      const notices = noticesOn(planned, mine).filter((source) =>
        myRowsOf(source, mine).some(({ businessId }) => asked === null || asked.has(businessId))
      );
      if (notices.length === 0) return [];
      return [
        {
          day: planned.day,
          total: notices.length,
          bySido: Array.from(countsBySido(notices), ([sidoCodeValueId, counts]) => ({
            sidoCodeValueId,
            count: sum(counts)
          }))
        }
      ];
    }),
    regions: FIXTURE_SIDOS.map(sidoReference)
  };
}

export function openingRostersResponse(
  auctionIds: readonly string[],
  mine: readonly MySupplier[]
): AuctionRostersV1Response {
  return {
    rosters: auctionIds.map((auctionId) => {
      const planned = plannedDayOf(auctionId);
      const source =
        planned === undefined
          ? undefined
          : noticesOn(planned, mine).find((entry) => entry.auctionId === auctionId);
      if (source === undefined) return { auctionId, state: 'not-found' };
      if (source.bids.length === 0) return { auctionId, state: 'pending' };
      return {
        auctionId,
        state: 'observed',
        rows: source.bids.map(({ supplierPartyId, name, won, submittedAt }, index) => ({
          supplierPartyId,
          name,
          amount: money(won),
          rate: listedRate(won, source),
          rank: index + 1,
          submittedAt
        }))
      };
    }),
    meta: { asOf: AS_OF, roundSummaryBuild: lineage }
  };
}
