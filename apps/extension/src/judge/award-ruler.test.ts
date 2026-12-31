import { describe, expect, test } from 'bun:test';

import { rulerLayout } from './award-ruler';

const FIVE = ['90.876', '90.312', '90.122', '89.761', '89.512'];
const layout = (over: Partial<Parameters<typeof rulerLayout>[0]> = {}) => rulerLayout({ width: 304, percents: FIVE, base: '89.804', labelGap: 52, flagWidth: 86, ...over });

describe('지난 낙찰 눈금자', () => {
  test('가장 낮은 값과 가장 높은 값이 양 끝에 서고 점은 값에 비례해 놓인다', () => {
    const { points, base } = layout();
    expect(points[4]?.x).toBeCloseTo(23);
    expect(points[0]?.x).toBeCloseTo(281);
    expect(base?.x).toBeCloseTo(23 + (292 / 1364) * 258);
    // 기준이 양 끝 밖이면 눈금자가 기준까지 넓어진다.
    expect(layout({ base: '88.000' }).base?.x).toBeCloseTo(23);
  });

  test('이름표는 값의 차례를 지키며 최소 간격만큼 떨어지고 칸 안에 든다', () => {
    for (const width of [260, 304, 424]) {
      const labels = layout({ width }).points.map((point) => point.label).sort((left, right) => left - right);
      const gaps = labels.slice(1).map((label, index) => label - (labels[index] ?? 0));
      expect(Math.min(...gaps)).toBeGreaterThan(Math.min(52, (width - 44) / 4) - 0.01);
      expect(labels[0]).toBeGreaterThanOrEqual(22 - 0.01);
      expect(labels.at(-1)).toBeLessThanOrEqual(width - 22 + 0.01);
    }
    // 값이 큰 순으로 넣었으므로 이름표도 왼쪽으로 간다.
    const order = layout().points.map((point) => point.label);
    expect([...order].sort((left, right) => right - left)).toEqual(order);
  });

  test('기준 표지는 끝 값이어도 칸 밖으로 나가지 않는다', () => {
    expect(layout({ base: '88.000' }).base?.flag).toBe(43);
    expect(layout({ base: '92.000' }).base?.flag).toBe(304 - 43);
    expect(layout({ base: null }).base).toBeNull();
  });

  test('값이 모두 같으면 가운데에 모으고 눈금을 찍지 않는다', () => {
    const { points, ticks, base } = layout({ percents: ['90.000'], base: '90.0009' });
    expect(points).toEqual([{ x: 152, label: 152 }]);
    expect(base?.x).toBe(152);
    expect(ticks).toEqual([]);
  });

  test('눈금은 칸 안에서 0.5%p마다 길다', () => {
    const { ticks } = layout();
    expect(ticks.every(({ x }) => x >= 0 && x <= 304)).toBe(true);
    expect(ticks.filter(({ major }) => major).length).toBeGreaterThanOrEqual(2);
  });
});
