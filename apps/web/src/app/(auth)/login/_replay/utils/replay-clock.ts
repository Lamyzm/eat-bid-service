/** @module 책임: 그림의 시각을 한 걸음 옮기는 판정 — 다 그려져 쉬는 때, 한 바퀴 끝의 되돌아감, 처음 들어온 첫 장면의 끝 — 만 소유한다. */
import { REPLAY_SECONDS, SCENE_STARTS, sceneAt } from './replay-frame';
import type { SceneIndex } from './replay-shapes';

export interface ReplayTime {
  /** 한 바퀴 안의 초다. */
  readonly seconds: number;
  /** 화면에 처음 들어온 첫 장면인지다. */
  readonly intro: boolean;
}

/** 어느 장면이든 이만큼 지나면 다 그려져 끝까지 같은 그림이다. 여기부터는 다시 칠하지 않고, 붙들면 여기서 멈춘다. */
const SETTLED_SECONDS = 2.7;
/** 탭에 돌아왔을 때나 화면이 버벅일 때 한 번에 건너뛰는 시간의 상한이다. */
const LONGEST_STEP_SECONDS = 0.06;

/** 화면에 처음 들어온 때다. 로고에서 시작한다. */
export const ENTRY: ReplayTime = { seconds: 0, intro: true };

/** 고른 장면의 처음이다. */
export function startOf(scene: SceneIndex): ReplayTime {
  return { seconds: SCENE_STARTS[scene], intro: false };
}

export function isSettled({ seconds }: ReplayTime): boolean {
  return seconds - SCENE_STARTS[sceneAt(seconds)] >= SETTLED_SECONDS;
}

/** 지금 장면이 끝날 때까지 남은 초다. */
export function secondsLeft({ seconds }: ReplayTime): number {
  return (SCENE_STARTS[sceneAt(seconds) + 1] ?? REPLAY_SECONDS) - seconds;
}

/** 쉬는 동안 흐른 만큼 옮긴다. 기기가 잠들었다 깨어 한참 지났어도 지금 장면을 넘어가지 않는다. */
export function rest(time: ReplayTime, elapsedSeconds: number): ReplayTime {
  const most = Math.max(0, secondsLeft(time) - LONGEST_STEP_SECONDS);
  return { ...time, seconds: time.seconds + Math.min(most, elapsedSeconds) };
}

/** 장면이 끝나 다음 장면으로 넘어간다. */
export function nextScene({ seconds }: ReplayTime): ReplayTime {
  return { seconds: SCENE_STARTS[sceneAt(seconds) + 1] ?? 0, intro: false };
}

/** 그림이 움직이는 동안 한 걸음 옮긴다. */
export function advance(time: ReplayTime, elapsedSeconds: number): ReplayTime {
  const seconds = time.seconds + Math.min(LONGEST_STEP_SECONDS, elapsedSeconds);
  return {
    seconds: seconds >= REPLAY_SECONDS ? seconds - REPLAY_SECONDS : seconds,
    intro: time.intro && seconds < SCENE_STARTS[1]
  };
}
