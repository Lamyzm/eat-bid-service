import { describe, expect, test } from 'bun:test';

import { SAMPLE_DISTRIBUTION } from '../__fixtures__/sample-distribution';
import { cumulativeSteps, markStep, stepTip } from './cumulative-view';

describe('누적 곡선 마디(cumulative-view)', () => {
  const steps = cumulativeSteps(SAMPLE_DISTRIBUTION);

  test('첫 마디는 하한선 자리이고 마지막 마디는 그림 밖 건수다', () => {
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
      title: '낙찰 값이 하한선보다 0.050%p 이상 높았던 공고',
      lines: ['낙찰 공고 120건 중 30건 (25%)']
    });
  });

  test('하한선 아래 칸이 있어도 화면용 왼쪽 끝으로 마디를 짓지 않는다', () => {
    const withBelow = {
      ...SAMPLE_DISTRIBUTION,
      bins: [{ fromPp: '-0.05', toPp: '0', count: 7 }, ...SAMPLE_DISTRIBUTION.bins],
      total: 127
    };
    const below = cumulativeSteps(withBelow);
    expect(below[0]).toEqual({ atOrAbovePp: '0.00', count: 120 });
    expect(below.some((step) => Number(step.atOrAbovePp) < 0)).toBe(false);
  });

  test('내 값 팁 끝줄은 그 값이 든 칸의 왼쪽 경계 마디를 쓴다', () => {
    const mark = SAMPLE_DISTRIBUTION.marks[0]!;
    expect(markStep(mark, steps).atOrAbovePp).toBe('0.03');
  });
});
