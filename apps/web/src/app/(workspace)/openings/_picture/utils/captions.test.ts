import { describe, expect, test } from 'bun:test';

import { dayView, type DaySort } from '@/app/(workspace)/openings/_utils/day-view';
import { openingNotices } from '@/app/(workspace)/openings/_utils/opening-notice';
import { awarded, openingDay } from '@/app/(workspace)/openings/__fixtures__/opening-day';

import { captionsOf } from './captions';
import { laneGroups } from './lanes';
import { layoutOf, type Layout } from './layout';
import { ticksOf } from '@/app/(workspace)/openings/_utils/scale';
import { heightAt, type Stage } from './stage';

const points = (value: string) => ({ value, unit: 'percentage-points' as const });
const WORD = 30;

/** 하한이 모두 `floor`%이고 낙찰이 그보다 0.1%p 위인 공고 `count`건의 하루다. */
function stageOf(floor: number, count: number, sort: DaySort = 'floor', width = 1318): Stage {
  const auctions = Array.from({ length: count }, (_, index) =>
    awarded(String(index + 1), {
      floorRate: points('90.000'),
      floorBaseRate: points(floor.toFixed(4)),
      award: { name: '해들푸드', baseRate: points((floor + 0.1).toFixed(4)) }
    })
  );
  const view = dayView(openingNotices(openingDay(auctions)), new Map(), {
    sido: null,
    who: 'all',
    sort
  });
  const layout: Layout = layoutOf({
    width,
    height: 390,
    unit: 1,
    sort,
    groups: laneGroups(view, null),
    nameOf: () => ({ text: '', width: 0 })
  });
  return {
    context: { measureText: () => ({ width: WORD }) } as unknown as CanvasRenderingContext2D,
    layout,
    colors: {} as Stage['colors'],
    font: () => '',
    scaleMix: sort === 'floor' ? 0 : 1,
    spreadMix: 1,
    plotBottom: layout.plotBottom,
    xOf: (index) => layout.centers[index] ?? 0
  };
}

describe('그림 안의 글', () => {
  test('상자 제목은 하한율과 공고 수를 말하고, 업체 적은 순은 눈금의 뜻을 말한다', () => {
    expect(captionsOf(stageOf(90.2, 40)).titles.map(({ text }) => text)).toEqual([
      '하한율 90% 공고 40건'
    ]);
    expect(captionsOf(stageOf(90.2, 40, 'bidders')).titles.map(({ text }) => text)).toEqual([
      '하한과 차이'
    ]);
  });

  test('제목이 상자보다 길면 공고 수를 뺀다', () => {
    const stage = stageOf(90.2, 40, 'floor', 88);
    expect(captionsOf(stage).titles.map(({ text }) => text)).toEqual(['하한율 90% 공고 40건']);
    const narrow = stageOf(90.2, 40, 'floor', 80);
    expect(captionsOf(narrow).titles.map(({ text }) => text)).toEqual(['하한율 90%']);
  });

  test.each([89.4, 90, 90.03, 90.5, 91])(
    '하한이 %p에 서도 하한 글자는 눈금 글자와 겹치지 않는다',
    (floor) => {
      // 줄이 상자를 채워 하한 글자가 눈금 글자 자리로 온다.
      const stage = stageOf(floor, 400);
      const [caption] = captionsOf(stage).floors;
      if (caption == null) throw new Error('하한 글자가 있어야 한다');
      const nearest = Math.min(
        ...ticksOf(90).map(({ at }) => Math.abs(heightAt(stage, at) - caption.y))
      );
      expect(caption.apart).toBe(false);
      expect(nearest).toBeGreaterThanOrEqual(15);
    }
  );

  test('낙찰 글자는 상자 안에 서고 공고가 없으면 두지 않는다', () => {
    const stage = stageOf(90.2, 40);
    const [award] = captionsOf(stage).awards;
    const [box] = stage.layout.boxes;
    if (award === undefined || box === undefined) throw new Error('낙찰 글자가 있어야 한다');
    expect(award.x - award.width / 2).toBeGreaterThanOrEqual(box.x);
    expect(award.x + award.width / 2).toBeLessThanOrEqual(box.x + box.width);
    expect(award.y).toBeGreaterThan(stage.layout.plotTop);
    expect(captionsOf(stageOf(90.2, 0))).toMatchObject({ titles: [], floors: [null], awards: [] });
  });
});
