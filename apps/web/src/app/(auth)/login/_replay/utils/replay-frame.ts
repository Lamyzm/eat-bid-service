/**
 * @module 책임: 시각(초)을 받으면 그 순간 화면에 그릴 겹의 목록을 돌려주는 순수 함수 하나를 소유한다. 칸의 움직임(`replay-panels.ts`)과 세 장면(`scene-*.ts`)을 시간에
 * 맞춰 잇는다. 어느 순간이든 그대로 시험하고 사진으로 찍을 수 있다.
 */
import type { Places } from './replay-places';
import {
  LOGO_SECONDS,
  PANEL_LEAD_SECONDS,
  previousOf,
  previousTile,
  smallPictures,
  unfold
} from './replay-panels';
import type { HandAngles, Layer, ReplayFrame, SceneIndex } from './replay-shapes';
import { nationScene } from './scene-nation';
import { openingScene } from './scene-opening';
import { winnerScene } from './scene-winner';

/** 장면이 시작하는 초다. 개찰 시각 · 낙찰 순간 · 전국 투찰의 차례다. */
const SCENE_LENGTHS = [6.4, 6.95, 7.55] as const;
export const SCENE_STARTS = [0, SCENE_LENGTHS[0], SCENE_LENGTHS[0] + SCENE_LENGTHS[1]] as const;
export const REPLAY_SECONDS = SCENE_STARTS[2] + SCENE_LENGTHS[2];

export function sceneAt(time: number): SceneIndex {
  if (time < SCENE_STARTS[1]) return 0;
  return time < SCENE_STARTS[2] ? 1 : 2;
}

/** 칸 하나를 채우는 장면의 그림이다. `time`은 장면이 시작하고 지난 초다. */
function picture(scene: SceneIndex, time: number, now: HandAngles, places: Places, intro: boolean) {
  const moving = time - (intro ? LOGO_SECONDS : PANEL_LEAD_SECONDS);
  const played = intro ? moving : Math.max(0, moving);
  if (scene === 0) return openingScene(played, now, places, intro);
  return scene === 1 ? winnerScene(played, now, places) : nationScene(played, places);
}

/**
 * 한 바퀴 안의 시각 `seconds`에 그릴 것이다. `intro`는 화면에 처음 들어왔을 때의 첫 장면으로, 앞 장면에서 이어받을 그림이 없어 로고에서 시작한다.
 */
export function replayFrame(
  seconds: number,
  now: HandAngles,
  intro: boolean,
  places: Places
): ReplayFrame {
  const time = ((seconds % REPLAY_SECONDS) + REPLAY_SECONDS) % REPLAY_SECONDS;
  const scene = sceneAt(time);
  const inScene = time - SCENE_STARTS[scene];
  const opening = unfold(inScene, scene, places, intro);
  const { marks, captioned } = picture(scene, inScene, now, places, intro);
  const before = previousOf(scene);
  // 덮이는 동안 앞 장면은 다 그려진 모습 그대로 뒤에 남는다.
  const covered: readonly Layer[] = opening.covering
    ? [
        { clip: null, marks: [previousTile(scene, places)] },
        {
          clip: { ...places.room.main, radius: places.room.radius },
          marks: picture(before, SCENE_LENGTHS[before], now, places, false).marks
        }
      ]
    : [];
  return {
    scene,
    progress: inScene / SCENE_LENGTHS[scene],
    layers: [
      ...covered,
      {
        clip: null,
        marks: [
          ...opening.slots,
          opening.tile,
          ...smallPictures(before, places, opening.leaving),
          ...smallPictures(scene, places, opening.slotted)
        ]
      },
      { clip: opening.clip, marks }
    ],
    captioned,
    slotted: opening.slotted > 0.3
  };
}
