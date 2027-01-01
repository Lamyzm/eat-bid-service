import { describe, expect, test } from 'bun:test';

import {
  ENTRY,
  advance,
  isSettled,
  nextScene,
  rest,
  secondsLeft,
  startOf,
  type ReplayTime
} from './replay-clock';
import { REPLAY_SECONDS, SCENE_STARTS, replayFrame, sceneAt } from './replay-frame';
import { WIDE } from '@/app/(auth)/login/__fixtures__/replay-rooms';

const FRAME_SECONDS = 1 / 60;

function play(from: ReplayTime, seconds: number): ReplayTime {
  let time = from;
  for (let passed = 0; passed < seconds; passed += FRAME_SECONDS) {
    time = advance(time, FRAME_SECONDS);
  }
  return time;
}

describe('로그인 그림의 시각', () => {
  test.each([0, 1, 2] as const)(
    '%i번 장면은 다 그려진 뒤 끝까지 같은 그림이라 다시 칠하지 않아도 된다',
    (scene) => {
      const now = { hour: 100, minute: 200 };
      for (const intro of scene === 0 ? [true, false] : [false]) {
        let time: ReplayTime = { seconds: SCENE_STARTS[scene], intro };
        while (!isSettled(time)) time = advance(time, FRAME_SECONDS);
        const { progress: _, ...settled } = replayFrame(time.seconds, now, intro, WIDE);
        const last = time.seconds + secondsLeft(time) - 0.001;
        const { progress: __, ...ending } = replayFrame(last, now, intro, WIDE);
        expect(ending).toEqual(settled);
      }
    }
  );

  test('쉬다가 오래 떠났다 와도 그 장면에 머물고, 장면이 끝나면 다음 하나로만 넘어간다', () => {
    const settled = { seconds: SCENE_STARTS[1] + 3, intro: false };
    expect(rest(settled, 1).seconds).toBeCloseTo(SCENE_STARTS[1] + 4);
    expect(sceneAt(rest(settled, 600).seconds)).toBe(1);
    expect(nextScene(settled).seconds).toBe(SCENE_STARTS[2]);
    expect(nextScene(nextScene(settled))).toEqual({ seconds: 0, intro: false });
  });

  test('한 바퀴가 끝나면 처음으로 돌아오고, 처음 들어온 장면은 다시 나오지 않는다', () => {
    const again = play(ENTRY, REPLAY_SECONDS + 1);
    expect(sceneAt(again.seconds)).toBe(0);
    expect(again.intro).toBe(false);
    expect(play(ENTRY, 3).intro).toBe(true);
  });

  test('탭을 오래 떠났다 와도 장면을 건너뛰지 않는다', () => {
    expect(advance(startOf(0), 600).seconds).toBeLessThan(0.1);
  });
});
