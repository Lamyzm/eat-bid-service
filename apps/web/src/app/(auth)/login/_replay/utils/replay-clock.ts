/** @module 책임: 그림의 시각을 한 걸음 옮기는 판정 — 처음 들어온 때, 고른 장면의 시작, 다 그려져 쉬는 때, 장면의 끝 — 만 소유한다. */
import { SCENE_SECONDS } from './replay-frame';
import { nextOf, type ReplayTime, type SceneIndex } from './replay-shapes';

/** 어느 장면이든 이만큼 지나면 다 그려져 끝까지 같은 그림이다. 여기부터는 다시 칠하지 않고, 붙들면 여기서 멈춘다. */
const SETTLED_SECONDS = 2.7;
/** 탭에 돌아왔을 때나 화면이 버벅일 때 한 번에 건너뛰는 시간의 상한이다. */
const LONGEST_STEP_SECONDS = 0.06;

/** 화면에 처음 들어온 때다. 로고에서 시작한다. */
export const ENTRY: ReplayTime = { scene: 0, seconds: 0, covers: null, chosen: false };

/** 고른 장면의 처음이다. `left`에서 보이던 그림을 덮으며 펼쳐진다. */
export function startOf(scene: SceneIndex, left: ReplayTime): ReplayTime {
  const covers = { scene: left.scene, seconds: left.seconds, fromLogo: left.covers === null };
  return { scene, seconds: 0, covers, chosen: true };
}

export const isSettled = ({ seconds }: ReplayTime) => seconds >= SETTLED_SECONDS;

/** 지금 장면이 끝날 때까지 남은 초다. */
export const secondsLeft = ({ scene, seconds }: ReplayTime) => SCENE_SECONDS[scene] - seconds;

/** 쉬는 동안 흐른 만큼 옮긴다. 기기가 잠들었다 깨어 한참 지났어도 지금 장면을 넘어가지 않는다. */
export function rest(time: ReplayTime, elapsedSeconds: number): ReplayTime {
  const most = Math.max(0, secondsLeft(time) - LONGEST_STEP_SECONDS);
  return { ...time, seconds: time.seconds + Math.min(most, elapsedSeconds) };
}

/** 장면이 끝나 저절로 다음 장면으로 넘어간다. */
export const nextScene = (time: ReplayTime): ReplayTime => ({
  ...startOf(nextOf(time.scene), time),
  chosen: false
});

/** 그림이 움직이는 동안 한 걸음 옮긴다. */
export function advance(time: ReplayTime, elapsedSeconds: number): ReplayTime {
  return { ...time, seconds: time.seconds + Math.min(LONGEST_STEP_SECONDS, elapsedSeconds) };
}
