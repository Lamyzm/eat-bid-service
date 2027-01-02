import { describe, expect, test } from 'bun:test';

import { RULE, firm, firmListResponse } from '@/app/(admin)/admin/firms/__fixtures__/firms';
import { bidAxis, dotPlot, isPlotted } from './dot-plot';
import { firmRows } from './firm-rows';

const SIZE = { width: 600, height: 300 };
const at = (id: string, bidCount: number, percent: number | null) =>
  firm(id, {
    bidCount,
    standing: { bidsMany: false, awardedFew: false, awardedPercentOfAverage: percent }
  });
const rowsOf = (...firms: ReturnType<typeof firm>[]) =>
  firmRows(firmListResponse({ firms }), null, null);

describe('투찰 수 눈금', () => {
  test('유난히 많이 넣은 몇 곳은 끝에 모으고 끝 눈금에 더하기를 붙인다', () => {
    const many = Array.from({ length: 400 }, (_, index) => at(`${index + 1}`, 500 + index, 100));
    const axis = bidAxis(rowsOf(...many, at('900', 9_000, 100)));
    expect(axis).toEqual({ end: 1_000, step: 200, open: true });
    const plot = dotPlot({
      rows: rowsOf(at('900', 9_000, 100)),
      axis,
      group: 'all',
      rule: RULE,
      ...SIZE
    });
    expect(plot.bidTicks.at(-1)?.label).toBe('1,000+');
    expect(plot.dots[0]?.x).toBe(plot.right);
  });

  test('업체가 하나뿐이거나 없어도 눈금이 선다', () => {
    expect(bidAxis(rowsOf(at('1', 1, 100)))).toEqual({ end: 5, step: 1, open: false });
    expect(bidAxis([])).toEqual({ end: 5, step: 1, open: false });
  });
});

describe('업체 점', () => {
  const axis = { end: 1_000, step: 200, open: false };

  test('평균의 두 배를 넘긴 업체는 맨 위에 모으고 견줄 수 없는 업체는 그리지 않는다', () => {
    const rows = rowsOf(at('1', 500, 400), at('2', 500, null));
    const plot = dotPlot({ rows, axis, group: 'all', rule: RULE, ...SIZE });
    expect(plot.dots.map(({ id, y }) => [id, y])).toEqual([['1', plot.top]]);
    expect(rows.filter(isPlotted)).toHaveLength(1);
  });

  test('지금 묶음의 업체를 나중에 그려 위에 둔다', () => {
    const plot = dotPlot({
      rows: rowsOf(firm('1'), at('2', 500, 120)),
      axis,
      group: 'both',
      rule: RULE,
      ...SIZE
    });
    expect(plot.dots.map(({ id, picked }) => [id, picked])).toEqual([
      ['2', false],
      ['1', true]
    ]);
  });

  test('칠하는 자리는 묶음의 기준을 따르고 모든 업체에는 없다', () => {
    const zoneOf = (group: 'both' | 'many' | 'few' | 'all') =>
      dotPlot({ rows: [], axis, group, rule: RULE, ...SIZE });
    const both = zoneOf('both');
    expect(both.zone?.x).toBeGreaterThan(both.left);
    expect(both.zone?.y).toBeGreaterThan(both.averageY);
    expect(zoneOf('few').zone?.x).toBe(both.left);
    expect(zoneOf('many').zone?.y).toBe(both.top);
    expect(zoneOf('all').zone).toBeNull();
  });
});
