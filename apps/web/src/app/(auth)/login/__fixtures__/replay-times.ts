import { SCENE_SECONDS } from '../_replay/utils/replay-frame';
import { previousOf, type ReplayTime, type SceneIndex } from '../_replay/utils/replay-shapes';

/** 차례대로 앞 장면에서 넘어와 `seconds`초 지난 때다. */
export function inScene(scene: SceneIndex, seconds: number): ReplayTime {
  const before = previousOf(scene);
  return {
    scene,
    seconds,
    covers: { scene: before, seconds: SCENE_SECONDS[before], fromLogo: false },
    chosen: false
  };
}
