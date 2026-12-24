/**
 * @module 책임: 순위 펼침의 두 그림 — 달마다 누적한 낙찰 건수의 선과, 고른 달까지의 상위 10곳 막대·내 사업장 순위 — 을 응답에서 만든다. 건수와 순위는 응답이
 * 센 것이고 여기서는 자리와 차례만 정한다.
 */
import type {
  MyWinnerRankingV1Response,
  WinnerRankingBusinessWire,
  WinnerRankingCumulativeWire
} from '@eatbid/contracts/api/v1/me';

import { firmNameOf } from '@/app/(workspace)/home/_utils/firm-name';
import type { HomeBusiness } from '@/app/(workspace)/home/_utils/home-businesses';

export interface RaceRanking {
  readonly response: MyWinnerRankingV1Response;
  readonly cumulative: WinnerRankingCumulativeWire;
}

export interface RaceBar {
  readonly supplierPartyId: string;
  readonly rank: number;
  readonly name: string;
  readonly count: number;
  readonly share: number;
  readonly mine: boolean;
}

/** 고른 달까지 상위 10곳이다. */
export function raceBars(
  cumulative: WinnerRankingCumulativeWire,
  monthIndex: number
): readonly RaceBar[] {
  const top = cumulative.months[monthIndex]?.top ?? [];
  const most = Math.max(1, top[0]?.auctionCount ?? 1);
  return top.map((entry) => ({
    supplierPartyId: entry.supplierPartyId,
    rank: entry.rank,
    name: firmNameOf(entry.name),
    count: entry.auctionCount,
    share: entry.auctionCount / most,
    mine: entry.businessId !== null
  }));
}

export interface RaceLine {
  readonly supplierPartyId: string;
  readonly name: string;
  readonly role: 'picked' | 'mine' | 'other';
  /** 달마다의 높이(0~1)다. 고른 달까지만 있다. */
  readonly heights: readonly number[];
  /** 고른 달까지의 건수다. */
  readonly count: number;
}

/**
 * 선으로 그릴 업체다. 마지막 달 상위 10곳과 내 사업장, 고른 업체만 그린다 — 어느 달에 한 번이라도 들었던 업체를 모두 그리면 선이 수십 개라 읽히지 않는다.
 * 고른 업체가 맨 위에 오도록 그리는 차례로 낸다. 눈금은 마지막 달 1위에 맞춰 달을 옮겨도 선이 출렁이지 않는다.
 */
export function raceLines(
  cumulative: WinnerRankingCumulativeWire,
  monthIndex: number,
  picked: string | null,
  mine: ReadonlySet<string>
): readonly RaceLine[] {
  const last = new Set(cumulative.months.at(-1)?.top.map((entry) => entry.supplierPartyId));
  const most = Math.max(1, cumulative.months.at(-1)?.top[0]?.auctionCount ?? 1);
  const order = { other: 0, mine: 1, picked: 2 } as const;
  return cumulative.series
    .filter(({ supplierPartyId: id }) => last.has(id) || mine.has(id) || id === picked)
    .map((entry): RaceLine => {
      const id = entry.supplierPartyId;
      return {
        supplierPartyId: id,
        name: firmNameOf(entry.name),
        role: id === picked ? 'picked' : mine.has(id) ? 'mine' : 'other',
        heights: entry.counts.slice(0, monthIndex + 1).map((count) => count / most),
        count: entry.counts[monthIndex] ?? 0
      };
    })
    .toSorted((left, right) => order[left.role] - order[right.role]);
}

/** 고른 업체다. 사업장을 바꾼 뒤의 순위에 그 업체가 없으면 1위로 돌아간다 — 굵은 선과 업체 단추가 함께 사라지지 않는다. */
export function pickedFirm(
  { cumulative, response }: RaceRanking,
  pickedId: string | null
): string | null {
  const drawn = cumulative.series.some((entry) => entry.supplierPartyId === pickedId);
  return drawn ? pickedId : (response.top[0]?.supplierPartyId ?? null);
}

export interface OwnRank {
  readonly businessId: string;
  readonly supplierPartyId: string | null;
  readonly name: string;
  /** 그 달까지 낙찰이 없으면 null이다. */
  readonly rank: number | null;
  readonly count: number;
}

/** 내 사업장이 이보다 많으면 위 막대에 없는 곳만 앞 순위 셋까지 먼저 보인다. */
const OWN_ALL = 4;
const OWN_FIRST = 3;

/** 순위 차례다. */
export interface OwnRanks {
  readonly first: readonly OwnRank[];
  /** 더 보기를 누르면 이어서 보일 곳이다. */
  readonly rest: readonly OwnRank[];
}

function byRank(left: OwnRank, right: OwnRank): number {
  if (left.rank === null || right.rank === null)
    return Number(left.rank === null) - Number(right.rank === null);
  return left.rank - right.rank;
}

/**
 * 고른 달까지 내 사업장의 순위다. 그 달까지 낙찰이 없거나 eaT 명단에서 업체를 찾지 못한 사업장은 순위 없이 0건이다. 사업장 목록(`listed`)에 없는 곳은
 * 어느 업체인지 몰라 뺀다 — 목록을 못 읽은 동안 모두 0건이라고 말하지 않는다.
 */
export function ownRanks(
  cumulative: WinnerRankingCumulativeWire,
  monthIndex: number,
  businesses: readonly WinnerRankingBusinessWire[],
  listed: readonly HomeBusiness[]
): OwnRanks {
  const series = new Map(cumulative.series.map((entry) => [entry.supplierPartyId, entry]));
  const known = new Map(listed.map((business) => [business.businessId, business]));
  const all = businesses.flatMap(({ businessId }): readonly OwnRank[] => {
    const business = known.get(businessId);
    if (business === undefined) return [];
    const { shortName: name, supplierPartyId } = business;
    const line = supplierPartyId === null ? undefined : series.get(supplierPartyId);
    return [
      {
        businessId,
        supplierPartyId,
        name,
        rank: line?.ranks[monthIndex] ?? null,
        count: line?.counts[monthIndex] ?? 0
      }
    ];
  });
  if (all.length <= OWN_ALL) return { first: all.toSorted(byRank), rest: [] };
  const ranked = new Set(cumulative.months[monthIndex]?.top.map((entry) => entry.supplierPartyId));
  const outside = all
    .filter((entry) => entry.supplierPartyId === null || !ranked.has(entry.supplierPartyId))
    .toSorted(byRank);
  return { first: outside.slice(0, OWN_FIRST), rest: outside.slice(OWN_FIRST) };
}
