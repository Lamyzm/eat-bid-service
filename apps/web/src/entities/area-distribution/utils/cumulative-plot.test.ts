import { describe, expect, test } from 'bun:test';

import { SAMPLE_DISTRIBUTION } from '../__fixtures__/sample-distribution';
import { cumulativePlot } from './cumulative-plot';
import { cumulativeSteps } from './cumulative-view';
import { zoomAxis } from './distribution-view';

const steps = cumulativeSteps(SAMPLE_DISTRIBUTION);
const plotOf = (domain?: readonly [number, number]) =>
  cumulativePlot({ view: SAMPLE_DISTRIBUTION, steps, width: 600, height: 300, domain });

describe('누적 곡선 좌표(cumulative-plot)', () => {
  test('전체 범위에서는 하한선과 하한미달 면, 내 점 셋을 모두 둔다', () => {
    const plot = plotOf();
    expect(plot.floorX).not.toBeNull();
    expect(plot.underRight).toBe(plot.floorX);
    expect(plot.markTargets).toHaveLength(3);
  });

  test('하한선 오른쪽으로 확대하면 하한선·면·범위 밖 내 점을 가장자리에 당기지 않고 뺀다', () => {
    const plot = plotOf([0.033, 0.2]);
    expect(plot.floorX).toBeNull();
    expect(plot.underRight).toBeNull();
    expect(plot.markTargets.map((target) => target.index)).toEqual([1]);
    expect(plot.order.every((target) => target.x >= 4 && target.x <= 600 - 44)).toBe(true);
  });

  test('확대한 범위에 맞춰 눈금은 1·2·5 단계로 넷 안팎이다', () => {
    expect(zoomAxis(0.02, 0.1).ticksPp).toEqual(['0.02', '0.04', '0.06', '0.08', '0.1']);
    expect(zoomAxis(-0.05, 0.3).ticksPp).toEqual(['0', '0.1', '0.2', '0.3']);
  });
});
