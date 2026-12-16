import { describe, expect, test } from 'bun:test';

import { SAMPLE_DISTRIBUTION } from '../__fixtures__/sample-distribution';
import { distributionOption, stackMarks } from './distribution-option';

const palette = {
  bar: 'bar',
  brand: 'brand',
  ink: 'ink',
  muted: 'muted',
  line: 'line',
  panel: 'panel',
  danger: 'danger',
  dangerWeak: 'danger-weak',
  font: 'sans'
};

describe('분포 그림 option(distribution-option)', () => {
  const option = distributionOption(SAMPLE_DISTRIBUTION, 700, palette);
  const series = Array.isArray(option.series) ? option.series : [];

  test('막대는 구간 가운데에 놓이고 폭은 그림 폭에서 구간 몫이다', () => {
    const bar = series[0] as { data: [number, number][]; barWidth: number };
    expect(bar.data[0]).toEqual([0.005, 2]);
    expect(bar.barWidth).toBe((700 * 0.01) / 0.35 - 3);
  });

  test('하한미달 면은 축 왼쪽 끝부터 하한선까지, 선은 하한선과 가운데 둘이다', () => {
    const bar = series[0] as {
      markArea: { data: [{ xAxis: number; name: string }, { xAxis: number }][] };
      markLine: { data: { xAxis: number; name: string }[] };
    };
    expect(bar.markArea.data[0]).toEqual([{ xAxis: -0.05, name: '하한미달' }, { xAxis: 0 }]);
    expect(bar.markLine.data.map((line) => line.name)).toEqual(['하한선', '가운데 +0.045%p']);
  });

  test('우리 점은 같은 구간이면 위로 쌓고 하한 위는 파랑, 하한미달은 빨강이다', () => {
    const marks = series[1] as {
      data: { value: [number, number]; itemStyle: { color: string } }[];
    };
    expect(marks.data.map((mark) => mark.value[1])).toEqual([0, 1, 0]);
    expect(marks.data.map((mark) => mark.itemStyle.color)).toEqual(['brand', 'brand', 'danger']);
  });

  test('파랑은 우리 점에만 쓰고 막대는 회색이다', () => {
    const bar = series[0] as { itemStyle: { color: string } };
    expect(bar.itemStyle.color).toBe('bar');
  });

  test('넷째 줄을 넘겨 같은 자리에 겹친 점은 겹친 수를 센다', () => {
    const crowded = {
      ...SAMPLE_DISTRIBUTION,
      marks: Array.from({ length: 6 }, () => SAMPLE_DISTRIBUTION.marks[0]!)
    };
    expect(stackMarks(crowded).map((mark) => [mark.row, mark.sharing])).toEqual([
      [0, 1],
      [1, 1],
      [2, 1],
      [3, 3],
      [3, 3],
      [3, 3]
    ]);
  });

  test('가운데가 비면 가운데 선을 그리지 않는다', () => {
    const empty = distributionOption({ ...SAMPLE_DISTRIBUTION, medianPp: null }, 700, palette);
    const bar = (Array.isArray(empty.series) ? empty.series : [])[0] as {
      markLine: { data: unknown[] };
    };
    expect(bar.markLine.data).toHaveLength(1);
  });
});
