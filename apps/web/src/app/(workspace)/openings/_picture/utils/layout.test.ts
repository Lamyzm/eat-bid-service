import { describe, expect, test } from 'bun:test';

import type { DaySort } from '@/app/(workspace)/openings/_utils/day-view';
import { dayView } from '@/app/(workspace)/openings/_utils/day-view';
import { myNotices } from '@/app/(workspace)/openings/_utils/my-notices';
import { openingNotices } from '@/app/(workspace)/openings/_utils/opening-notice';
import { awarded, myRow, openingDay } from '@/app/(workspace)/openings/__fixtures__/opening-day';

import { noticeAt } from './hit';
import { laneGroups, type LaneGroup } from './lanes';
import { isSpread, layoutOf, pitchOf, type Layout } from './layout';
import { heightOf, type Stage } from './stage';

const HEIGHT = 390;
const points = (value: string) => ({ value, unit: 'percentage-points' as const });

/** 90 상자에 `of90`건, 88 상자에 `of88`건이 선 하루다. 앞의 `mine`건은 내 공고이고 뒤로 갈수록 낙찰에서 멀다. */
function groupsOf(of90: number, of88: number, sort: DaySort = 'floor', mine = 0) {
  const auctions = Array.from({ length: of90 + of88 }, (_, index) => {
    const floor = index < of90 ? 90 : 88;
    return awarded(String(index + 1), {
      floorRate: points(`${floor}.000`),
      floorBaseRate: points((floor + index / 1000).toFixed(4)),
      award: { name: '해들푸드', baseRate: points((floor + 0.1 + index / 1000).toFixed(4)) }
    });
  });
  const rows = auctions
    .slice(0, mine)
    .map(({ auctionId }, index) => myRow(auctionId, '1', (90.2 + index / 100).toFixed(4)));
  const view = dayView(
    openingNotices(openingDay(auctions)),
    myNotices(rows, [], () => '우리식품'),
    { sido: null, who: 'all', sort }
  );
  return laneGroups(view, null);
}

function layout(
  groups: readonly LaneGroup[],
  width = 1318,
  sort: DaySort = 'floor',
  nearestWidth = 110
): Layout {
  return layoutOf({
    width,
    height: HEIGHT,
    unit: 1,
    sort,
    groups,
    nameOf: (_, nearest) => ({ text: '가온중', width: nearest ? nearestWidth : 44 })
  });
}

const stageOf = (placed: Layout): Stage => ({
  context: { measureText: () => ({ width: 60 }) } as unknown as CanvasRenderingContext2D,
  layout: placed,
  colors: {} as Stage['colors'],
  font: () => '',
  scaleMix: placed.sort === 'floor' ? 0 : 1,
  spreadMix: 1,
  plotBottom: placed.plotBottom,
  xOf: (index) => placed.centers[index] ?? 0
});

describe('하루 그림의 자리', () => {
  test('상자는 그림 너비를 남김없이 나누고 줄은 상자 안에 선다', () => {
    const placed = layout(groupsOf(51, 23));
    const [left, right] = placed.boxes;
    expect(left?.x).toBe(12);
    expect((right?.x ?? 0) + (right?.width ?? 0)).toBeCloseTo(1318 - 12);
    for (const box of placed.boxes) {
      expect(box.laneStart).toBeGreaterThanOrEqual(box.x + 78 - 0.01);
      expect(box.laneStart + box.lanes.length * placed.pitch).toBeLessThanOrEqual(
        box.x + box.width - 14 + 0.01
      );
    }
  });

  test('공고가 거의 없는 하한율의 상자도 제목이 들어가는 너비를 지킨다', () => {
    const placed = layout(groupsOf(700, 1));
    expect(placed.boxes[1]?.width).toBeGreaterThanOrEqual(180);
    expect(placed.pitch).toBeGreaterThan(1);
  });

  test.each([
    [328, 51, 23],
    [328, 700, 1],
    [360, 9, 2],
    [404, 3, 40]
  ])('휴대폰 폭 %i에서도 상자 둘이 그림 밖으로 나가지 않는다', (width, of90, of88) => {
    const placed = layout(groupsOf(of90, of88), width);
    const [left, right] = placed.boxes;
    expect((left?.x ?? 0) + (left?.width ?? 0)).toBeLessThanOrEqual((right?.x ?? 0) - 12 + 0.01);
    expect((right?.x ?? 0) + (right?.width ?? 0)).toBeCloseTo(width - 12);
    for (const box of placed.boxes)
      expect(box.laneStart + box.lanes.length * placed.pitch).toBeLessThanOrEqual(
        box.x + box.width - 14 + 0.01
      );
  });

  test('12건까지는 줄 너비에 한계를 두지 않고 그보다 많으면 줄을 92px까지만 넓힌다', () => {
    expect(pitchOf(2400, 1, [4])).toBeGreaterThan(500);
    expect(pitchOf(2400, 1, [13])).toBe(92);
  });

  test('줄이 넓은 날에만 넣은 순서대로 편다', () => {
    expect(isSpread(layout(groupsOf(20, 6)))).toBe(true);
    expect(isSpread(layout(groupsOf(51, 23)))).toBe(false);
  });

  test('공고가 없어도 눈금이 설 상자 하나를 둔다', () => {
    expect(layout([]).boxes).toMatchObject([{ group: 90, width: 1294 }]);
    expect(layout([], 1318, 'bidders').boxes[0]?.group).toBeNull();
  });
});

describe('줄 아래의 내 공고 이름', () => {
  test('이름은 겹치지 않고 줄의 차례대로 선다', () => {
    const placed = layout(groupsOf(60, 20, 'floor', 12));
    for (const level of [0, 1]) {
      const row = placed.names.filter((name) => name.level === level);
      row.slice(1).forEach((name, index) => {
        const before = row[index];
        expect(name.index).toBeGreaterThan(before?.index ?? Infinity);
        expect(name.x).toBeGreaterThan((before?.x ?? Infinity) + (before?.width ?? 0));
      });
    }
    expect(placed.names.length).toBeGreaterThan(5);
    expect(placed.plotBottom).toBeLessThan(layout(groupsOf(60, 20)).plotBottom);
  });

  test('낙찰에 가장 가까운 내 공고 하나에만 차이 글을 붙인다', () => {
    const placed = layout(groupsOf(60, 20, 'floor', 5));
    expect(placed.nearest?.item.notice.auctionId).toBe('1');
    expect(placed.names.filter(({ width }) => width === 110)).toHaveLength(1);
  });

  test('가까운 공고는 그 공고를 대표하는 값으로 재고, 함께 넣은 다른 사업장의 값으로 재지 않는다', () => {
    const auctions = ['1', '2'].map((id) => awarded(id, { floorRate: points('90.000') }));
    const rows = [
      myRow('1', '11', '90.7000', { representative: true }),
      myRow('1', '12', '90.2001'),
      myRow('2', '11', '90.3000', { representative: true })
    ];
    const view = dayView(
      openingNotices(openingDay(auctions)),
      myNotices(rows, [], () => '우리식품'),
      { sido: null, who: 'mine', sort: 'floor' }
    );
    expect(layout(laneGroups(view, null)).nearest?.item.notice.auctionId).toBe('2');
  });

  test('자리가 모자라면 낙찰에서 먼 공고의 이름부터 뺀다', () => {
    const placed = layout(groupsOf(60, 20, 'floor', 12), 560);
    const kept = placed.names.map(({ index }) => index);
    expect(kept.length).toBeLessThan(12);
    expect(kept).toContain(0);
    expect(kept).not.toContain(11);
  });

  test('차이까지 적은 이름이 상자보다 길면 이름만 적어 다른 이름까지 빠지지 않는다', () => {
    const { names } = layout(groupsOf(20, 0, 'floor', 3), 200, 'floor', 400);
    expect(names.length).toBeGreaterThan(0);
    expect(names.every(({ width }) => width === 44)).toBe(true);
  });

  test('내 공고가 12건을 넘으면 이름을 늘 두지 않는다', () => {
    const placed = layout(groupsOf(60, 20, 'floor', 13));
    expect(placed.names).toHaveLength(0);
    expect(placed.nearest).toBeNull();
  });
});

describe('가리킨 공고 찾기', () => {
  test('줄 안의 어디를 가리켜도 그 공고이고 상자 사이는 아무것도 아니다', () => {
    const placed = layout(groupsOf(51, 23));
    const stage = stageOf(placed);
    const middle = (placed.plotTop + placed.plotBottom) / 2;
    expect(noticeAt(stage, null, { x: placed.centers[60] ?? 0, y: middle })).toBe(60);
    const [left] = placed.boxes;
    const between = (left?.x ?? 0) + (left?.width ?? 0) + 6;
    expect(noticeAt(stage, null, { x: between, y: middle })).toBeNull();
    expect(noticeAt(stage, null, { x: placed.centers[0] ?? 0, y: placed.top + 10 })).toBeNull();
  });

  test('이름표와 줄 아래의 이름도 그 공고를 고른다', () => {
    const placed = layout(groupsOf(60, 20, 'floor', 3));
    const stage = stageOf(placed);
    const tag = { x: placed.centers[40] ?? 0, y: placed.top + 30 };
    expect(noticeAt(stage, 40, tag)).toBe(40);
    const name = placed.names[1];
    const under = { x: (name?.x ?? 0) + 5, y: placed.plotBottom + (name?.level === 1 ? 37 : 20) };
    expect(noticeAt(stage, null, under)).toBe(name?.index ?? -1);
  });

  test('줄이 3px보다 좁으면 24px 안에서 가장 가까운 낙찰을 고른다', () => {
    const placed = layout(groupsOf(900, 200));
    expect(placed.pitch).toBeLessThan(3);
    const stage = stageOf(placed);
    const x = placed.centers[500] ?? 0;
    const lane = placed.lanes[500];
    if (lane === undefined) throw new Error('500번째 줄이 있어야 한다');
    const award = heightOf(stage, lane, lane.award.gap);
    expect(noticeAt(stage, null, { x, y: award })).toBe(500);
    expect(noticeAt(stage, null, { x, y: award + 20 })).not.toBeNull();
    expect(noticeAt(stage, null, { x, y: placed.plotBottom })).toBeNull();
  });

  test('좁은 줄에서 내 점 안을 가리키면 옆 줄의 낙찰이 더 가까워도 내 공고를 고른다', () => {
    const drawn = layout(groupsOf(900, 200, 'floor', 1));
    const [own, next] = drawn.lanes;
    const gap = own?.mine[0]?.gap;
    if (next === undefined || gap === undefined) throw new Error('내 공고와 옆 공고가 있어야 한다');
    const beside = { ...next, award: { ...next.award, gap } };
    const stage = stageOf({ ...drawn, lanes: drawn.lanes.with(1, beside) });
    const spot = { x: drawn.centers[1] ?? 0, y: heightOf(stage, beside, gap) };
    expect(noticeAt(stage, null, spot)).toBe(0);
    expect(noticeAt(stage, null, { ...spot, x: spot.x + 8 })).not.toBe(0);
  });
});
