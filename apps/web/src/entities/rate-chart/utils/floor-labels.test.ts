import { describe, expect, test } from 'bun:test';

import { LABEL_MAX_SHIFT, LABEL_POINT_LIMIT, labelWidth, planFloorLabels } from './floor-labels';

const bounds = { left: 96, right: 1152 };
const text = '하한보다 0.040%p 아래';

describe('하한미달 점 라벨 자리', () => {
  test('규칙 값은 점 문턱 셋·밀림 32px이다(#306)', () => {
    expect(LABEL_POINT_LIMIT).toBe(3);
    expect(LABEL_MAX_SHIFT).toBe(32);
  });

  test('점이 셋이고 서로 멀면 점마다 자기 점 밑에 곧게 놓는다', () => {
    const plan = planFloorLabels(
      [
        { key: 'a', x: 300, text },
        { key: 'b', x: 600, text },
        { key: 'c', x: 900, text }
      ],
      bounds
    );
    expect(plan.kind).toBe('points');
    if (plan.kind !== 'points') return;
    expect(plan.labels.map((label) => label.center)).toEqual([300, 600, 900]);
  });

  test('점이 문턱 셋을 넘으면 거리와 상관없이 범례로 접는다', () => {
    const requests = [200, 400, 600, 800].map((x, index) => ({ key: String(index), x, text }));
    expect(planFloorLabels(requests, bounds).kind).toBe('legend');
  });

  test('이웃 라벨을 피하느라 32px 안으로 밀리면 점 라벨을 유지한다', () => {
    const width = labelWidth(text);
    // 두 라벨 사이가 폭+틈보다 30px 모자라면 오른쪽 라벨이 30px 밀린다 — 상한 안이다.
    const tight = planFloorLabels(
      [
        { key: 'a', x: 400, text },
        { key: 'b', x: 400 + width + 12 - 30, text }
      ],
      bounds
    );
    expect(tight.kind).toBe('points');
    if (tight.kind !== 'points') return;
    expect(Math.abs(tight.labels[1]!.center - tight.labels[1]!.x)).toBeLessThanOrEqual(
      LABEL_MAX_SHIFT
    );
  });

  test('32px보다 더 밀려야 하면 범례로 접는다', () => {
    const width = labelWidth(text);
    const plan = planFloorLabels(
      [
        { key: 'a', x: 400, text },
        { key: 'b', x: 400 + width + 12 - 40, text }
      ],
      bounds
    );
    expect(plan.kind).toBe('legend');
  });

  test('그림 오른쪽 끝 점은 라벨을 안으로 당기되 상한을 넘으면 접는다', () => {
    const width = labelWidth(text);
    const near = planFloorLabels([{ key: 'a', x: bounds.right - width / 2 + 20, text }], bounds);
    expect(near.kind).toBe('points');
    const far = planFloorLabels([{ key: 'a', x: bounds.right - 2, text }], bounds);
    expect(far.kind).toBe('legend');
  });

  test('하한미달 점이 없으면 라벨도 범례 접기도 없다', () => {
    expect(planFloorLabels([], bounds)).toEqual({ kind: 'points', labels: [] });
  });
});
