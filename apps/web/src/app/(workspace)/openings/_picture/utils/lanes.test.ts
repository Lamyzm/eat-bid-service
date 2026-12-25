import type { AuctionRostersV1Response } from '@eatbid/contracts/api/v1/auctions';
import { describe, expect, test } from 'bun:test';

import { dayView, type DayWho } from '@/app/(workspace)/openings/_utils/day-view';
import { myNotices } from '@/app/(workspace)/openings/_utils/my-notices';
import { openingNotices } from '@/app/(workspace)/openings/_utils/opening-notice';
import { awarded, myRow, openingDay } from '@/app/(workspace)/openings/__fixtures__/opening-day';

import { gainsOrder, laneGroups } from './lanes';
import { rostersInOrder } from './rosters';

const points = (value: string) => ({ value, unit: 'percentage-points' as const });

function viewOf(who: DayWho) {
  const day = openingDay([awarded('1', { belowFloorCount: 1 })], {
    1: { above: '0,100,150', below: '50' }
  });
  const replay = {
    state: 'value',
    value: { rate: points('90.1500'), amount: { amount: '9015000', currency: 'KRW' } }
  } as never;
  const rows = [
    myRow('1', '11', '90.3500', { representative: true, replay }),
    myRow('1', '12', '90.0500', {
      own: {
        value: { rate: points('90.0500'), amount: { amount: '9005000', currency: 'KRW' } },
        belowFloor: true,
        won: false
      }
    })
  ];
  return dayView(
    openingNotices(day),
    myNotices(rows, [], (id) => id),
    {
      sido: null,
      who,
      sort: 'floor'
    }
  );
}

const laneOf = (who: DayWho, rosters = null as Parameters<typeof laneGroups>[1]) => {
  const lane = laneGroups(viewOf(who), rosters)[0]?.lanes[0];
  if (lane === undefined) throw new Error('줄이 하나 있어야 한다');
  return lane;
};

const rounded = (gaps: Iterable<number>) => Array.from(gaps, (gap) => Number(gap.toFixed(3)));

type Row = Extract<
  AuctionRostersV1Response['rosters'][number],
  { state: 'observed' }
>['rows'][number];
const rosterRow = (party: string, rate: string, amount: string, submittedAt: string | null) =>
  ({
    supplierPartyId: party,
    name: party,
    rate: points(rate),
    amount: { amount, currency: 'KRW' },
    rank: null,
    submittedAt
  }) as unknown as Row;

const roster = {
  auctionId: '1',
  state: 'observed',
  rows: [
    rosterRow('901', '90.2000', '9020000', '2026-11-23T00:40:00Z'),
    rosterRow('902', '90.3500', '9035000', '2026-11-23T00:10:00Z'),
    rosterRow('903', '90.0500', '9005000', null),
    rosterRow('904', '90.2500', '9025000', '2026-11-23T00:20:00Z')
  ]
} as unknown as AuctionRostersV1Response['rosters'][number];

describe('공고 한 줄의 표시', () => {
  test('모든 공고에서는 대표 값 하나만 그리고 그 자리의 회색 점을 뺀다', () => {
    const lane = laneOf('all');
    expect(rounded(lane.mine.map(({ gap }) => gap))).toEqual([0.25]);
    expect(rounded(lane.above.gaps)).toEqual([0, 0.1]);
    expect(rounded(lane.below.gaps)).toEqual([-0.05]);
    expect(lane.recommended).toBeNull();
  });

  test('내 공고에서는 내 사업장의 값을 모두 그리고 eatbid 추천을 더한다', () => {
    const lane = laneOf('mine');
    expect(rounded(lane.mine.map(({ gap }) => gap))).toEqual([0.25, -0.05]);
    expect(lane.below.gaps).toHaveLength(0);
    expect(rounded([lane.recommended ?? 0])).toEqual([0.05]);
  });
});

describe('명단을 받은 날의 줄', () => {
  const rosters = rostersInOrder([roster], viewOf('all').items, new Map([['902', '11']]));

  test('넣은 시각 순으로 세우고 시각을 모르는 업체는 맨 뒤에 둔다', () => {
    const listed = rosters.get('1') ?? [];
    expect(listed.map(({ percent }) => percent)).toEqual([90.35, 90.25, 90.2, 90.05]);
    expect(listed.map(({ belowFloor }) => belowFloor)).toEqual([false, false, false, true]);
    expect(listed.find(({ won }) => won)?.percent).toBe(90.2);
    expect(listed[0]?.businessId).toBe('11');
  });

  test('먼저 넣은 업체를 왼쪽에 두고 업체를 두 번 그리지 않는다', () => {
    const lane = laneOf('all', rosters);
    expect(lane.mine[0]?.along).toBeLessThan(lane.award.along);
    expect(rounded(lane.above.gaps)).toEqual([0.15]);
    expect(rounded(lane.below.gaps)).toEqual([-0.05]);
  });

  test('같은 공고에 명단만 늦게 왔을 때에만 넣은 순서를 새로 안 것으로 본다', () => {
    const before = [laneOf('all')];
    const after = [laneOf('all', rosters)];
    expect(gainsOrder(before, after)).toBe(true);
    expect(gainsOrder(after, after)).toBe(false);
    expect(gainsOrder(before, before)).toBe(false);
    expect(gainsOrder([], after)).toBe(false);
  });

  test('낙찰률이 같은 값을 넣은 곳이 둘이면 어느 업체인지 정하지 않고 가운데에 둔다', () => {
    const tied = {
      ...roster,
      rows: [
        rosterRow('901', '90.2000', '9020000', '2026-11-23T00:10:00Z'),
        rosterRow('904', '90.2000', '9020000', '2026-11-23T00:20:00Z')
      ]
    } as unknown as typeof roster;
    const { items } = viewOf('all');
    const none = rostersInOrder([tied], items, new Map());
    expect(none.get('1')?.some(({ won }) => won)).toBe(false);
    const lane = laneOf('all', none);
    expect(rounded([lane.award.gap, lane.award.along])).toEqual([0.1, 0]);
    expect(lane.above.gaps.length + lane.below.gaps.length).toBe(2);

    const won = items.map((item) => ({
      ...item,
      mine: item.mine && {
        ...item.mine,
        entries: item.mine.entries.map((entry) => ({ ...entry, won: entry.businessId === '11' }))
      }
    }));
    const mine = rostersInOrder([tied], won, new Map([['904', '11']]));
    expect(mine.get('1')?.map(({ won: awarded }) => awarded)).toEqual([false, true]);
  });

  test('한 사업장이 값을 여럿 냈으면 낙찰률과 같은 값을 낙찰로 보고 내 점도 그 자리에 둔다', () => {
    const twice = {
      ...roster,
      rows: [
        rosterRow('904', '90.0500', '9005000', '2026-11-23T00:10:00Z'),
        rosterRow('904', '90.2000', '9020000', '2026-11-23T00:20:00Z'),
        rosterRow('904', '90.4000', '9040000', '2026-11-23T00:30:00Z')
      ]
    } as unknown as typeof roster;
    const view = viewOf('all');
    const won = view.items.map((item) => {
      const top = item.mine?.top;
      if (top == null) throw new Error('내 값이 있어야 한다');
      const entry = { ...top, rate: item.notice.award.rate, won: true };
      return { ...item, mine: { entries: [entry], top: entry } };
    });
    const listed = rostersInOrder([twice], won, new Map([['904', '11']]));
    expect(listed.get('1')?.map(({ won: awarded }) => awarded)).toEqual([false, true, false]);
    const [group] = view.groups;
    if (group === undefined) throw new Error('상자가 하나 있어야 한다');
    const lane = laneGroups({ ...view, groups: [{ ...group, items: won }] }, listed)[0]?.lanes[0];
    expect(rounded(lane?.mine.map(({ gap }) => gap) ?? [])).toEqual([0.1]);
    expect(lane?.mine[0]?.along).toBe(lane?.award.along);
  });
});
