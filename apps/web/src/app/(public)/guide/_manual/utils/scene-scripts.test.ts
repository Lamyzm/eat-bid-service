import { describe, expect, it } from 'bun:test';

import { SCENE_SCRIPTS } from './scene-scripts';
import { keyframesOf } from './scene-track';

const SCENES = Object.entries(SCENE_SCRIPTS);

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

  it('처음 1초는 누를 곳에 테를 두른 첫 장면 그대로다', () => {
    for (const [name, { tracks }] of SCENES)
      for (const { part, moments } of tracks) {
        const [first] = moments;
        const moved = moments.find(([, look]) => look.opacity !== first?.[1].opacity);
        if (part === 'cursor' && moved !== undefined)
          expect([name, moved[0] >= 0.9]).toEqual([name, true]);
      }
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
