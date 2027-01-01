import { describe, expect, test } from 'bun:test';

import { ENTRY, advance, isSettled, nextScene, rest, secondsLeft, startOf } from './replay-clock';
import { SCENE_SECONDS, replayFrame } from './replay-frame';
import type { ReplayTime } from './replay-shapes';
import { WIDE } from '@/app/(auth)/login/__fixtures__/replay-rooms';
import { inScene } from '@/app/(auth)/login/__fixtures__/replay-times';

const FRAME_SECONDS = 1 / 60;

describe('로그인 그림의 시각', () => {
  test.each([
    ['처음 들어온 개찰 시각', ENTRY],
    ['개찰 시각', inScene(0, 0)],
    ['낙찰', inScene(1, 0)],
    ['전국 투찰', inScene(2, 0)],
    ['개찰 시각에서 바로 온 전국 투찰', startOf(2, inScene(0, 3))]
  ])('%s 장면은 다 그려진 뒤 끝까지 같은 그림이라 다시 칠하지 않아도 된다', (_, start) => {
    const now = { hour: 100, minute: 200 };
    let time: ReplayTime = start;
    while (!isSettled(time)) time = advance(time, FRAME_SECONDS);
    const { progress: _settled, ...settled } = replayFrame(time, now, WIDE);
    const last = { ...time, seconds: time.seconds + secondsLeft(time) - 0.001 };
    const { progress, ...ending } = replayFrame(last, now, WIDE);
    expect(ending).toEqual(settled);
    expect(progress).toBeCloseTo(1, 2);
  });

  test('쉬다가 오래 떠났다 와도 그 장면에 머물고, 장면이 끝나면 다음 하나로만 넘어간다', () => {
    const settled = inScene(1, 3);
    expect(rest(settled, 1)).toEqual(inScene(1, 4));
    expect(rest(settled, 600).seconds).toBeLessThan(SCENE_SECONDS[1]);
    expect(nextScene(settled)).toMatchObject({ scene: 2, seconds: 0 });
    expect(nextScene(nextScene(settled))).toMatchObject({ scene: 0, seconds: 0 });
  });

  test('한 바퀴를 돌아온 첫 장면은 로고가 아니라 전국 투찰을 덮으며 들어온다', () => {
    const again = nextScene(nextScene(nextScene(ENTRY)));
    expect(again.scene).toBe(ENTRY.scene);
    expect(again.covers?.scene).toBe(2);
  });

  test('탭을 오래 떠났다 와도 장면을 건너뛰지 않는다', () => {
    expect(advance(inScene(0, 0), 600).seconds).toBeLessThan(0.1);
  });
});
