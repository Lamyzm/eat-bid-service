import { describe, expect, it } from 'bun:test';

import { SCENE_SCRIPTS } from './scene-scripts';
import { keyframesOf, type Moment } from './scene-track';

const SCENES = Object.entries(SCENE_SCRIPTS);
const lookOf = ([, { easing: _, ...look }]: Moment) => JSON.stringify(look);

/** 모습이 처음 달라지기 시작하는 때다. 한 칸씩 바뀌는 움직임은 다음 시각이 되어야 달라진다. */
function startOf(moments: readonly Moment[]): number {
  for (const [index, moment] of moments.entries()) {
    const before = moments[index - 1];
    if (before !== undefined && lookOf(moment) !== lookOf(before))
      return before[1].easing === 'steps(1,end)' ? moment[0] : before[0];
  }
  return Infinity;
}

describe('움직이는 그림의 장면', () => {
  it('한 바퀴는 4초에서 8초 사이다', () => {
    for (const [name, { seconds }] of SCENES)
      expect([name, seconds >= 4 && seconds <= 8]).toEqual([name, true]);
  });

  it('조각마다 시각이 앞에서 뒤로만 가고 장면 안에서 끝난다', () => {
    for (const [name, { seconds, tracks }] of SCENES)
      for (const { part, moments } of tracks) {
        const times = moments.map(([second]) => second);
        expect([name, part, times]).toEqual([name, part, times.toSorted((a, b) => a - b)]);
        expect([name, part, (times.at(-1) ?? 0) <= seconds, (times[0] ?? 0) >= 0]).toEqual([
          name,
          part,
          true,
          true
        ]);
      }
  });

  it('커서가 나타나기 전 0.6초 동안은 어느 조각도 움직이지 않아 첫 장면이 그대로 보인다', () => {
    for (const [name, { tracks }] of SCENES)
      for (const { part, moments } of tracks)
        expect([name, part, startOf(moments) >= 0.6]).toEqual([name, part, true]);
  });
});

describe('브라우저에 넘기는 키프레임', () => {
  it('처음과 끝을 채워 장면 길이 전체를 정한다', () => {
    const frames = keyframesOf(
      [
        [1, { opacity: 0 }],
        [2, { opacity: 1 }]
      ],
      4
    );
    expect(frames.map(({ offset, opacity }) => [offset, opacity])).toEqual([
      [0, 0],
      [0.25, 0],
      [0.5, 1],
      [1, 1]
    ]);
  });
});
