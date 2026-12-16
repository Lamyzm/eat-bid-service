import { describe, expect, test } from 'bun:test';

import { pickedLegend, type PlotLegendEntry } from './plot-legend-layout';

const rows: readonly PlotLegendEntry[] = [
  { id: 'award', swatch: 'dot', name: '낙찰 값', value: '16건' },
  { id: 'own', swatch: 'mine', name: '내 값', value: '7건' },
  { id: 'median', swatch: 'dash', name: '낙찰 값 가운데', value: '+0.040%p' }
];

describe('그림 범례 값(plot-legend-layout)', () => {
  test('짚은 자리가 없으면 기본 값을 그대로 보인다', () => {
    expect(pickedLegend(rows, null)).toBe(rows);
  });

  test('짚은 자리의 값으로 그 계열 줄만 바꾸고 나머지는 기본 값을 둔다', () => {
    const shown = pickedLegend(rows, { award: '+0.030%p' });
    expect(shown.map((row) => row.value)).toEqual(['+0.030%p', '7건', '+0.040%p']);
  });

  test('범례에 없는 계열 이름이 와도 줄을 더하지 않는다', () => {
    expect(pickedLegend(rows, { other: '1건' })).toHaveLength(3);
  });
});
