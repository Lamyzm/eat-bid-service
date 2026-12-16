import { describe, expect, test } from 'bun:test';

import { SAMPLE_DISTRIBUTION } from '../__fixtures__/sample-distribution';
import {
  areaLegendEntries,
  binPicked,
  legendRowsOf,
  markPicked,
  stepPicked
} from './distribution-legend';

describe('지역 낙찰 값 그림 범례(distribution-legend)', () => {
  test('분포 막대와 누적 곡선은 같은 줄 수라 보기를 바꿔도 범례 높이가 같다', () => {
    const bars = areaLegendEntries(SAMPLE_DISTRIBUTION, 'bars', 3);
    const curve = areaLegendEntries(SAMPLE_DISTRIBUTION, 'curve', 3);
    expect(bars.map((entry) => [entry.name, entry.value])).toEqual([
      ['낙찰 값', '120건'],
      ['내 값', '3건'],
      ['낙찰 값 가운데', '+0.045%p']
    ]);
    expect(curve).toHaveLength(bars.length);
    expect(curve[0]?.swatch).toBe('line');
  });

  test('점을 끈 동안에도 원래 내 점 수로 내 값 줄을 남긴다', () => {
    const off = { ...SAMPLE_DISTRIBUTION, marks: [] };
    expect(areaLegendEntries(off, 'bars', 3).map((entry) => entry.id)).toContain('own');
  });

  test('짚은 막대는 그 구간 낙찰 공고 수와 같은 구간 내 값 수를 낸다', () => {
    expect(binPicked(SAMPLE_DISTRIBUTION, 3)).toEqual({ award: '14건', own: '2건' });
  });

  test('축 오른쪽 끝을 넘은 내 값은 그림처럼 끝 구간 점으로 세어 범례 수가 그림의 점 수와 맞는다', () => {
    const last = SAMPLE_DISTRIBUTION.bins.length - 1;
    const first = SAMPLE_DISTRIBUTION.marks[0];
    if (first === undefined) throw new Error('표본에 내 점이 있어야 한다');
    const far = {
      ...SAMPLE_DISTRIBUTION,
      marks: [...SAMPLE_DISTRIBUTION.marks, { ...first, gapPp: '99' }]
    };
    const before = Number.parseInt(binPicked(SAMPLE_DISTRIBUTION, last).own ?? '0', 10);
    expect(binPicked(far, last).own).toBe(`${before + 1}건`);
  });

  test('짚은 마디는 그 자리 이상 낙찰 몫, 짚은 내 점은 하한선과의 차를 낸다', () => {
    expect(stepPicked({ atOrAbovePp: '0.05', count: 30 }, 120)).toEqual({ award: '25%' });
    const mark = SAMPLE_DISTRIBUTION.marks[0];
    expect(mark === undefined ? null : markPicked(mark)).toEqual({ own: '+0.032%p' });
  });

  test('내 값 줄만 켜고 끄는 단추가 된다', () => {
    const rows = legendRowsOf(areaLegendEntries(SAMPLE_DISTRIBUTION, 'bars', 3), {
      count: 3,
      pressed: true,
      onPressedChange: () => {}
    });
    expect(rows.filter((row) => row.toggle !== undefined).map((row) => row.id)).toEqual(['own']);
  });
});
