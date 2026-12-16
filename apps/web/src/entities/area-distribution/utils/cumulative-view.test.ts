import { describe, expect, test } from 'bun:test';

import { SAMPLE_DISTRIBUTION } from '../__fixtures__/sample-distribution';
import { cumulativeSteps, markStep, stepTip } from './cumulative-view';

describe('누적 곡선 마디(cumulative-view)', () => {
  const steps = cumulativeSteps(SAMPLE_DISTRIBUTION);

  test('첫 마디는 낙찰 공고 전체이고 마지막 마디는 그림 밖 건수다', () => {
    expect(steps[0]).toEqual({ atOrAbovePp: '0.00', count: 120 });
    expect(steps.at(-1)).toEqual({ atOrAbovePp: '0.30', count: 4 });
    expect(steps).toHaveLength(SAMPLE_DISTRIBUTION.bins.length + 1);
  });

  test('마디는 오른쪽으로 갈수록 줄기만 한다', () => {
    const counts = steps.map((step) => step.count);
    expect(counts).toEqual(counts.toSorted((a, b) => b - a));
  });

  test('마디 팁은 자리와 공고 수·몫을 말한다', () => {
    expect(stepTip({ atOrAbovePp: '0.05', count: 30 }, 120)).toEqual({
      title: '하한선보다 +0.050%p 이상에서 낙찰',
      lines: ['낙찰 공고 120건 중 30건 (25%)']
    });
  });

  test('내 점은 그 값을 품은 구간의 왼쪽 경계 마디에 선다', () => {
    const mark = SAMPLE_DISTRIBUTION.marks[0]!;
    expect(markStep(mark, steps).atOrAbovePp).toBe('0.03');
  });
});
