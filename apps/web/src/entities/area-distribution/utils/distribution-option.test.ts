import { describe, expect, test } from 'bun:test';

import { SAMPLE_DISTRIBUTION } from '../__fixtures__/sample-distribution';
import { distributionOption } from './distribution-option';

const palette = {
  bar: 'bar',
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

  test('우리 점은 같은 구간이면 위로 쌓고 하한선 아래는 빨간 테두리다', () => {
    const marks = series[1] as {
      data: { value: [number, number]; itemStyle: { borderColor: string } }[];
    };
    expect(marks.data.map((mark) => mark.value[1])).toEqual([0, 1, 0]);
    expect(marks.data.map((mark) => mark.itemStyle.borderColor)).toEqual(['ink', 'ink', 'danger']);
  });

  test('가운데가 비면 가운데 선을 그리지 않는다', () => {
    const empty = distributionOption({ ...SAMPLE_DISTRIBUTION, medianPp: null }, 700, palette);
    const bar = (Array.isArray(empty.series) ? empty.series : [])[0] as {
      markLine: { data: unknown[] };
    };
    expect(bar.markLine.data).toHaveLength(1);
  });
});
