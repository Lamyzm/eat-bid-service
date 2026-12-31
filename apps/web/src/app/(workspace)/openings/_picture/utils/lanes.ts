/**
 * @module 책임: 공고마다 세로줄 하나에 찍을 표시 — 다른 업체, 낙찰, 내 값, eatbid 추천 — 를 하한과의 거리로 모은다. 명단을 받은 날에는 넣은 순서를 줄
 * 안의 가로 자리로 함께 갖는다.
 */
import type { DayItem, DayView } from '@/app/(workspace)/openings/_utils/day-view';
import type { MyEntry } from '@/app/(workspace)/openings/_utils/my-notices';
import type { FloorGroup } from '@/app/(workspace)/openings/_utils/opening-notice';

import type { RosterEntry, RostersInOrder } from './rosters';
import { pointsOf } from '@/app/(workspace)/openings/_utils/scale';

/** 하한 한쪽의 다른 업체다. `along`은 줄 가운데에서 옆으로 벗어난 비율(−0.5~0.5)이고, null이면 모두 가운데다. */
export interface Crowd {
  readonly gaps: Float32Array;
  readonly along: Float32Array | null;
}
export interface Mark {
  readonly gap: number;
  readonly along: number;
}
export interface Lane {
  readonly item: DayItem;
  readonly group: FloorGroup;
  readonly floor: number;
  readonly above: Crowd;
  readonly below: Crowd;
  readonly award: Mark;
  readonly mine: readonly (Mark & { readonly won: boolean })[];
  readonly recommended: number | null;
}

/** 내 값과 같은 자리의 회색 점은 하나만 뺀다. 하루 응답의 점은 내 값도 이 칸 안에서 하나로 센다. */
const SAME_SPOT = 0.01;

/** 명단을 받아 넣은 순서를 아는 줄이다. */
export const isOrdered = ({ above }: Lane): boolean => above.along !== null;

export const laneKey = ({ item }: Lane): string => item.notice.auctionId;

/** 같은 공고가 같은 차례로 있고, 넣은 순서만 새로 알게 됐다. */
export function gainsOrder(before: readonly Lane[], after: readonly Lane[]): boolean {
  return (
    before.length === after.length &&
    before.every((lane, index) => {
      const next = after[index];
      return next !== undefined && laneKey(lane) === laneKey(next) && !isOrdered(lane);
    }) &&
    after.some(isOrdered)
  );
}

export interface LaneGroup {
  readonly group: FloorGroup | null;
  readonly lanes: readonly Lane[];
}

export function laneGroups(view: DayView, rosters: RostersInOrder | null): readonly LaneGroup[] {
  return view.groups.map(({ group, items }) => ({
    group,
    lanes: items.map((item) => laneOf(item, view.who === 'mine', rosters))
  }));
}

function laneOf(item: DayItem, everyEntry: boolean, rosters: RostersInOrder | null): Lane {
  const { notice, mine } = item;
  const floor = notice.floor.percent;
  const top = mine?.top ?? null;
  const entries = everyEntry ? (mine?.entries ?? []) : [top].filter((entry) => entry !== null);
  const recommended =
    everyEntry && top !== null && top.recommended !== null ? top.recommended.percent - floor : null;
  const base = { item, group: notice.group, floor, recommended };
  const roster = rosters?.get(notice.auctionId);
  if (roster !== undefined && roster.length > 0)
    return { ...base, ...spreadMarks(roster, floor, entries, notice.award.rate.percent) };
  const own = entries.map((entry) => ({
    gap: entry.rate.percent - floor,
    along: 0,
    won: entry.won
  }));
  const [aboveOwn, belowOwn] = [
    entries.filter((entry) => !entry.belowFloor),
    entries.filter((entry) => entry.belowFloor)
  ].map((side) => side.map((entry) => entry.rate.percent - floor));
  return {
    ...base,
    above: { gaps: without(notice.above, 1, aboveOwn ?? []), along: null },
    below: { gaps: without(notice.below, -1, belowOwn ?? []), along: null },
    award: { gap: notice.award.rate.percent - floor, along: 0 },
    mine: own
  };
}

function without(distances: Int32Array, side: 1 | -1, own: readonly number[]): Float32Array {
  const gaps = Array.from(distances, (milli) => side * pointsOf(milli));
  for (const gap of own) {
    const nearest = gaps.reduce(
      (best, value, index) =>
        Math.abs(value - gap) < Math.abs((gaps[best] ?? Infinity) - gap) ? index : best,
      0
    );
    if (Math.abs((gaps[nearest] ?? Infinity) - gap) <= SAME_SPOT) gaps.splice(nearest, 1);
  }
  return Float32Array.from(gaps);
}

const crowdOf = ({ gaps, along }: { gaps: number[]; along: number[] }): Crowd => ({
  gaps: Float32Array.from(gaps),
  along: Float32Array.from(along)
});

/** 줄 너비의 8할에 넣은 순서대로 고르게 편다. 다시 보기가 넓혀 보일 때와 같은 차례다. */
const SPREAD = 0.8;

/** 그 차례의 점이 줄 가운데에서 옆으로 벗어난 비율(−0.5~0.5)이다. */
export const alongOf = (turn: number, count: number): number =>
  ((turn + 0.5) / count - 0.5) * SPREAD;

function spreadMarks(
  roster: readonly RosterEntry[],
  floor: number,
  entries: readonly MyEntry[],
  awardPercent: number
): Pick<Lane, 'above' | 'below' | 'award' | 'mine'> {
  const sides = {
    above: { gaps: [] as number[], along: [] as number[] },
    below: { gaps: [] as number[], along: [] as number[] }
  };
  const mine = new Map<string, Mark>();
  const picked = new Map(entries.map(({ businessId, rate }) => [businessId, rate.percent - floor]));
  let award: Mark | null = null;
  roster.forEach(({ percent, belowFloor, won, businessId }, index) => {
    const mark = {
      gap: percent - floor,
      along: alongOf(index, roster.length)
    };
    if (won) award = mark;
    const own = businessId === null ? undefined : picked.get(businessId);
    if (businessId !== null && own !== undefined) {
      // 한 사업장이 여러 값을 냈으면 서버가 고른 내 값의 자리를 쓴다.
      const before = mine.get(businessId);
      if (before === undefined || Math.abs(mark.gap - own) < Math.abs(before.gap - own))
        mine.set(businessId, mark);
    } else if (!won) {
      const side = belowFloor ? sides.below : sides.above;
      side.gaps.push(mark.gap);
      side.along.push(mark.along);
    }
  });
  return {
    above: crowdOf(sides.above),
    below: crowdOf(sides.below),
    award: award ?? { gap: awardPercent - floor, along: 0 },
    mine: entries.map((entry) => ({
      ...(mine.get(entry.businessId) ?? { gap: entry.rate.percent - floor, along: 0 }),
      won: entry.won
    }))
  };
}
