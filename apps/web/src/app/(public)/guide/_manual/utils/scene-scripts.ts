/**
 * @module 책임: 움직이는 그림 여섯 장면이 몇 초에 무엇을 하는지를 소유한다(#1633).
 *
 * 첫 장면은 누를 곳에 테를 두른 그대로 1초쯤 서 있다. 멈춰 있어도 어디를 누르는지 알 수 있게 하려는 것이다. 자리는 모두 사진을 키우기 전의
 * 비율로 적고, 좁은 폭에서 키우는 일은 `manual-scene.css`가 한다.
 */
import type { SceneName } from './manual-steps';
import { pointIn, type PicturePoint } from './picture-box';
import {
  BUSINESS_BUTTON,
  BUSINESS_NUMBER,
  CONFIRM_BUTTON,
  DOOR_BUTTON,
  FILL_BUTTON,
  LOGIN_BUTTON,
  STORE_BUTTON,
  TYPED_FRAMES
} from './scene-places';
import {
  appearTrack,
  pointerTracks,
  pressedTrack,
  slideTracks,
  type Moment,
  type SceneTrack
} from './scene-track';

export interface SceneScript {
  readonly seconds: number;
  readonly tracks: readonly SceneTrack[];
}

/** 여섯 장면이 모두 첫 단추를 같은 때에 누른다. 움직임을 익히면 다음 그림에서도 언제 눌리는지 안다. */
const PRESS = 2.05;
const firstPress = (at: PicturePoint) => ({ from: 1.1, arrive: 1.9, press: PRESS, at });

/** 사업자번호를 `count`자까지 적은 모습이다. 한 자씩 적은 사진을 세로로 이어 두고 한 칸씩 올린다. */
const typed = (count: number): Keyframe => ({
  transform: `translateY(${(-count * 100) / TYPED_FRAMES}%)`,
  easing: 'steps(1,end)'
});

/** 확인 창이 스토어 화면 위에 뜬다. 창의 크기(`--window`)는 그림 폭에 따라 `manual-scene.css`가 정한다. */
const popped = (by: number, opacity: number): Keyframe => {
  const gap = (ratio: number) => `calc((1 - var(--window) * ${by}) * ${ratio}%)`;
  return {
    opacity,
    transform: `translate(${gap(50)},${gap(38)}) scale(calc(var(--window) * ${by}))`
  };
};

/** 단추를 누르면 단추와 테가 함께 사라지고, 화면이 첫 모습으로 돌아올 때 같이 돌아온다. */
const gone = (part: string): SceneTrack => ({
  part,
  moments: [
    [0, { opacity: 1 }],
    [2.3, { opacity: 1 }],
    [2.42, { opacity: 0 }],
    [5.69, { opacity: 0 }],
    [5.7, { opacity: 1 }]
  ]
});

export const SCENE_SCRIPTS: Readonly<Record<SceneName, SceneScript>> = {
  login: {
    seconds: 5,
    tracks: [
      ...pointerTracks({
        from: [0.3, 0.97],
        presses: [firstPress(pointIn(LOGIN_BUTTON, 0.84))],
        leave: 3.2
      }),
      pressedTrack(PRESS),
      appearTrack('going', 2.3, 4.3)
    ]
  },
  business: {
    seconds: 7.2,
    tracks: [
      ...pointerTracks({
        from: [0.5, 0.97],
        presses: [
          { from: 1, arrive: 1.7, press: 1.85, at: pointIn(BUSINESS_NUMBER, 0.74, 0.6) },
          { from: 4.4, arrive: 5.1, press: 5.25, at: pointIn(BUSINESS_BUTTON, 0.74) }
        ],
        leave: 6.3
      }),
      appearTrack('typed', 1.88, 6.5),
      {
        part: 'typed-strip',
        moments: Array.from(
          { length: TYPED_FRAMES },
          (_, count): Moment => [count === 0 ? 0 : 2.18 + count * 0.17, typed(count)]
        )
      },
      pressedTrack(5.25)
    ]
  },
  store: {
    seconds: 5.6,
    tracks: [
      ...pointerTracks({
        from: [0.42, 0.96],
        presses: [firstPress(pointIn(STORE_BUTTON))],
        leave: 2.35
      }),
      pressedTrack(PRESS),
      {
        part: 'window',
        moments: [
          [0, popped(0.9, 0)],
          [2.5, { ...popped(0.9, 0), easing: 'cubic-bezier(.2,.9,.3,1)' }],
          [2.75, popped(1, 1)],
          [4.9, popped(1, 1)],
          [5.2, popped(1, 0)]
        ]
      }
    ]
  },
  confirm: {
    seconds: 4.4,
    tracks: [
      ...pointerTracks({
        from: [0.08, 0.95],
        presses: [firstPress(pointIn(CONFIRM_BUTTON, 0.6, 0.84))],
        leave: 3.5
      }),
      pressedTrack(PRESS)
    ]
  },
  door: {
    seconds: 6.2,
    tracks: [
      ...pointerTracks({
        from: [0.3, 0.94],
        presses: [firstPress(pointIn(DOOR_BUTTON, 0.82, 0.86))],
        leave: 2.3
      }),
      pressedTrack(PRESS),
      gone('door'),
      gone('ring'),
      ...slideTracks({ from: 0, to: -50, start: 2.45, stop: 3, back: 5.4 })
    ]
  },
  fill: {
    seconds: 7,
    tracks: [
      ...pointerTracks({
        from: [0.85, 0.97],
        presses: [firstPress(pointIn(FILL_BUTTON))],
        leave: 2.3
      }),
      pressedTrack(PRESS),
      ...slideTracks({ from: -50, to: 0, start: 2.5, stop: 3.1, back: 6.2 }),
      appearTrack('filled', 3.55),
      {
        part: 'done',
        moments: [
          [0, { opacity: 0, transform: 'scale(1.16)' }],
          [3.55, { opacity: 0, transform: 'scale(1.16)', easing: 'ease-out' }],
          [3.9, { opacity: 1, transform: 'scale(1)' }]
        ]
      }
    ]
  }
};
