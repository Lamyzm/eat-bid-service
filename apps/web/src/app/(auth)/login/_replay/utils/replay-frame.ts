/**
 * @module 책임: 장면과 그 안의 시각을 받으면 그 순간 화면에 그릴 겹의 목록을 돌려주는 순수 함수 하나를 소유한다. 칸의 움직임(`replay-panels.ts`)과 세 장면(`scene-*.ts`)을
 * 시간에 맞춰 잇는다. 어느 순간이든 그대로 시험하고 사진으로 찍을 수 있다.
 */
import { LOGO_SECONDS, PANEL_LEAD_SECONDS, isNamed, unfold, wholeTile } from './replay-panels';
import type { Places } from './replay-places';
import {
  nextOf,
  type HandAngles,
  type Layer,
  type LeftScene,
  type ReplayFrame,
  type ReplayTime
} from './replay-shapes';
import { nationScene } from './scene-nation';
import { openingScene } from './scene-opening';
import { winnerScene } from './scene-winner';
import { smallPictures } from './small-pictures';

/** 장면마다 머무는 초다. 개찰 시각 · 낙찰 순간 · 전국 투찰의 차례다. */
export const SCENE_SECONDS = [6.4, 6.95, 7.55] as const;

interface PictureTime extends LeftScene {
  /** 차례대로 앞 장면에서 이어졌는지다. 좁은 칸을 골라 건너왔으면 낙찰 장면이 보지도 않은 시계를 들고 오지 않는다. */
  readonly follows: boolean;
}

/** 칸 하나를 채우는 장면의 그림이다. */
function picture(
  { scene, seconds, fromLogo, follows }: PictureTime,
  now: HandAngles,
  places: Places
) {
  const moving = seconds - (fromLogo ? LOGO_SECONDS : PANEL_LEAD_SECONDS);
  const played = fromLogo ? moving : Math.max(0, moving);
  if (scene === 0) return openingScene(played, now, places, fromLogo);
  return scene === 1 ? winnerScene(played, now, places, follows) : nationScene(played, places);
}

/** 덮이는 동안 앞 장면은 떠날 때의 모습 그대로 뒤에 남는다. 칸이 다 선 뒤에야 떠날 수 있어 그 앞 차례에서 들고 온 그림은 이미 없다. */
function coveredLayers({ covers }: ReplayTime, now: HandAngles, places: Places): readonly Layer[] {
  if (covers === null) return [];
  const { main, radius } = places.room;
  return [
    { clip: null, marks: [wholeTile(covers.scene, places)] },
    {
      clip: { ...main, radius },
      marks: picture({ ...covers, follows: true }, now, places).marks
    }
  ];
}

export function replayFrame(time: ReplayTime, now: HandAngles, places: Places): ReplayFrame {
  const { scene, seconds, covers, chosen } = time;
  const tiles = unfold(time, places);
  const { marks, captioned } = picture(
    {
      scene,
      seconds,
      fromLogo: covers === null,
      follows: covers !== null && nextOf(covers.scene) === scene
    },
    now,
    places
  );
  return {
    scene,
    ground: covers === null || tiles.underText ? scene : covers.scene,
    progress: seconds / SCENE_SECONDS[scene],
    layers: [
      ...(tiles.covering ? coveredLayers(time, now, places) : []),
      {
        clip: null,
        marks: [
          ...tiles.slots,
          tiles.tile,
          ...(covers === null ? [] : smallPictures(covers.scene, places, tiles.leaving)),
          ...smallPictures(scene, places, tiles.slotted)
        ]
      },
      { clip: tiles.clip, marks }
    ],
    captioned,
    slotted: isNamed(time),
    standing: covers !== null || isNamed(time),
    chosen
  };
}
