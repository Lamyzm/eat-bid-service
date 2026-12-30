import { describe, expect, test } from 'bun:test';

import { REPLAY_SCENES, OPENINGS_BY_HALF_HOUR } from './replay-data';
import { REPLAY_SECONDS, SCENE_STARTS, replayFrame, sceneAt } from './replay-frame';
import { DOT_COUNT, DOT_RAYS, DOT_SEATS, GROUPS } from './replay-layout';
import type { FrameBox } from './replay-shapes';

const NOW = { hour: 300, minute: 90 } as const;
const at = (seconds: number) => replayFrame(seconds, NOW, false);
/** 장면이 바뀌는 앞뒤의 아주 짧은 사이다. */
const INSTANT = 0.0005;

/** `boxes`의 네모마다 `others`에서 가장 가까운 네모와의 차이 가운데 가장 큰 것이다. 겹친 네모는 눈에 하나로 보여 수는 견주지 않는다. */
function farthest(boxes: readonly FrameBox[], others: readonly FrameBox[]): number {
  const sides = ({ x, y, width, height }: FrameBox) => [x, y, width, height];
  const gap = (a: FrameBox, b: FrameBox) =>
    Math.max(...sides(a).map((side, index) => Math.abs(side - sides(b)[index]!)));
  return Math.max(...boxes.map((box) => Math.min(...others.map((other) => gap(box, other)))));
}

describe('로그인 그림의 한 순간', () => {
  test.each([
    ['개찰 시각에서 낙찰 순간으로', SCENE_STARTS[1]],
    ['낙찰 순간에서 전국 투찰로', SCENE_STARTS[2]],
    ['전국 투찰에서 다시 개찰 시각으로', REPLAY_SECONDS]
  ])('%s 넘어갈 때 네모가 뛰지 않고 같은 자리에서 이어진다', (_, seconds) => {
    const before = at(seconds - INSTANT).boxes;
    const after = at(seconds + INSTANT).boxes;
    expect(farthest(after, before)).toBeLessThan(0.3);
    expect(farthest(before, after)).toBeLessThan(0.3);
  });

  test('어느 순간에도 그림이 200×200 창을 벗어나지 않고 셈이 깨지지 않는다', () => {
    for (let seconds = 0; seconds < REPLAY_SECONDS; seconds += 0.05) {
      for (const { x, y, width, height, blend } of at(seconds).boxes) {
        expect([x, y, width, height, blend].every(Number.isFinite)).toBe(true);
        expect(Math.min(x, y)).toBeGreaterThanOrEqual(0);
        expect(Math.max(x, y)).toBeLessThanOrEqual(200);
      }
    }
  });

  test('처음 들어왔을 때의 첫 그림은 누가 언제 열어도 같다', () => {
    const later = replayFrame(0, { hour: 10, minute: 20 }, true);
    expect(replayFrame(0, NOW, true)).toEqual(later);
  });

  test('한 바퀴를 돌면 첫 장면으로 돌아오고, 장면마다 지난 정도는 0에서 1로 찬다', () => {
    expect(at(REPLAY_SECONDS + 1).scene).toBe(0);
    expect(SCENE_STARTS.map((start) => sceneAt(start))).toEqual([0, 1, 2]);
    for (const start of [...SCENE_STARTS.slice(1), REPLAY_SECONDS]) {
      expect(at(start - INSTANT).progress).toBeCloseTo(1, 2);
    }
  });

  test('네모 하나하나가 묶음 하나에 속하고, 묶음마다 비슷한 수로 나뉜다', () => {
    for (const groups of [DOT_SEATS, DOT_RAYS]) {
      const sizes = Array.from(
        { length: GROUPS },
        (_, group) => groups.filter((g) => g === group).length
      );
      expect(sizes.reduce((sum, size) => sum + size, 0)).toBe(DOT_COUNT);
      expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
    }
  });
});

describe('로그인 그림의 숫자와 글', () => {
  const countsIn = (scene: number) =>
    REPLAY_SCENES[scene]!.detail.join(' ')
      .match(/\d[\d,]*(?=건)/g)!
      .map((n) => Number(n.replaceAll(',', '')));

  test('전국 장면은 지도와 건수만 보이고, 하한선이나 이름표로 투찰을 나누지 않는다', () => {
    const { floor, belowFloorOpacity, texts, boxes } = at(SCENE_STARTS[2] + 3);
    expect(floor?.opacity).toBe(0);
    expect(belowFloorOpacity).toBe(0);
    expect(texts.every(({ opacity }) => opacity === 0)).toBe(true);
    expect(new Set(boxes.map(({ to }) => to))).toEqual(new Set(['map', 'map-near']));
  });

  test('100건 중 42건이라는 말과 오전 11시 막대가 센 값과 맞는다', () => {
    const [notices, atEleven] = countsIn(0);
    expect(Math.round((atEleven! / notices!) * 100)).toBe(42);
    // 오전 11시 칸은 11:00~11:29라 정각 개찰보다 조금 많다.
    expect(Math.max(...OPENINGS_BY_HALF_HOUR)).toBeGreaterThanOrEqual(atEleven!);
  });

  test('지어낸 업체와 값에는 예시 표지가 붙는다', () => {
    expect(REPLAY_SCENES.map(({ example }) => example ?? false)).toEqual([false, true, false]);
  });
});
