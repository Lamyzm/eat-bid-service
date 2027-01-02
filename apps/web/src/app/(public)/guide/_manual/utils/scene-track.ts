/**
 * @module 책임: 움직이는 그림의 움직임을 시각마다의 모습으로 적는 꼴과, 여러 장면이 함께 쓰는 움직임(커서로 누르기, 눌린 단추, 옆 화면으로
 * 밀기)을 소유한다(#1633). 브라우저가 쓰는 키프레임으로 바꾸는 계산까지 하고, 실제로 움직이는 일은 `scene-player`가 한다.
 */
import { percent, type PicturePoint } from './picture-box';

/** 장면이 시작하고 몇 초 뒤의 모습이다. */
export type Moment = readonly [second: number, look: Keyframe];

export interface SceneTrack {
  /** 움직일 조각의 `data-part` 이름이다. */
  readonly part: string;
  readonly moments: readonly Moment[];
}

export interface ScenePress {
  /** 커서가 움직이기 시작하는 때다. */
  readonly from: number;
  readonly arrive: number;
  readonly press: number;
  readonly at: PicturePoint;
}

const GLIDE = 'cubic-bezier(.35,0,.15,1)';

/** 처음과 끝을 채워 장면 길이에 맞춘다. 비워 두면 브라우저가 CSS의 모습과 섞는다. */
export function keyframesOf(moments: readonly Moment[], seconds: number): Keyframe[] {
  const frames = moments.map(([second, look]) => ({ ...look, offset: second / seconds }));
  const first = frames[0];
  const last = frames.at(-1);
  if (first === undefined || last === undefined) return [];
  return [
    ...(first.offset > 0 ? [{ ...first, offset: 0 }] : []),
    ...frames,
    ...(last.offset < 1 ? [{ ...last, offset: 1 }] : [])
  ];
}

/** 사진을 키웠으면(`manual-scene.css`의 `--zoom`) 사진 위의 점도 같이 옮겨 간다. */
const moved = (ratio: number, look: string) =>
  `calc((${percent(ratio)} - var(${look})) * var(--zoom))`;
const spot = ([left, top]: PicturePoint): Keyframe => ({
  left: moved(left, '--look-left'),
  top: moved(top, '--look-top')
});

/** 커서가 나타나 움직이고 누른다. 누를 때마다 그 자리에 고리가 한 번 퍼진다. */
export function pointerTracks({
  from,
  presses,
  leave
}: {
  /** 커서가 나타나는 자리다. */
  readonly from: PicturePoint;
  readonly presses: readonly [ScenePress, ...ScenePress[]];
  readonly leave: number;
}): readonly SceneTrack[] {
  const appear = presses[0].from;
  const path: Moment[] = [[0, spot(from)]];
  let here = from;
  for (const { from: start, arrive, at } of presses) {
    path.push([start, { ...spot(here), easing: GLIDE }], [arrive, spot(at)]);
    here = at;
  }
  return [
    { part: 'cursor', moments: path },
    {
      part: 'cursor',
      moments: [
        [0, { opacity: 0 }],
        [appear - 0.35, { opacity: 0 }],
        [appear - 0.1, { opacity: 1 }],
        [leave, { opacity: 1 }],
        [leave + 0.25, { opacity: 0 }]
      ]
    },
    {
      part: 'cursor-arrow',
      moments: presses.flatMap(({ press }): Moment[] => [
        [press - 0.12, { transform: 'scale(1)' }],
        [press, { transform: 'scale(.8)' }],
        [press + 0.2, { transform: 'scale(1)' }]
      ])
    },
    ...presses.map(({ press, at }, index): SceneTrack => {
      const ring = (scale: number, opacity: number): Keyframe => ({
        ...spot(at),
        transform: `translate(-50%,-50%) scale(${scale})`,
        opacity
      });
      return {
        part: `ripple-${index + 1}`,
        moments: [
          [0, ring(0.3, 0)],
          [press, ring(0.3, 0)],
          [press + 0.05, ring(0.5, 1)],
          [press + 0.55, ring(1, 0)]
        ]
      };
    })
  ];
}

/** 단추가 눌린 동안 잠깐 어두워진다. */
export function pressedTrack(press: number): SceneTrack {
  return {
    part: 'pressed',
    moments: [
      [0, { opacity: 0 }],
      [press - 0.02, { opacity: 0 }],
      [press + 0.04, { opacity: 1 }],
      [press + 0.22, { opacity: 1 }],
      [press + 0.4, { opacity: 0 }]
    ]
  };
}

/** 안 보이던 조각이 나타났다가 `hide`가 있으면 그때 다시 사라진다. */
export function appearTrack(part: string, show: number, hide?: number): SceneTrack {
  return {
    part,
    moments: [
      [0, { opacity: 0 }],
      [show, { opacity: 0 }],
      [show + 0.08, { opacity: 1 }],
      ...(hide === undefined
        ? []
        : ([
            [hide, { opacity: 1 }],
            [hide + 0.3, { opacity: 0 }]
          ] as const))
    ]
  };
}

const at = (x: number): Keyframe => ({ transform: `translateX(${x}%)` });

/** 나란히 붙은 두 화면 가운데 옆 화면으로 밀고, 끝나면 흐려졌다가 첫 화면으로 돌아온다. */
export function slideTracks({
  from,
  to,
  start,
  stop,
  back
}: {
  /** 두 화면을 이은 폭에 대한 %다. 왼쪽 화면이 0, 오른쪽 화면이 -50이다. */
  readonly from: 0 | -50;
  readonly to: 0 | -50;
  readonly start: number;
  readonly stop: number;
  readonly back: number;
}): readonly SceneTrack[] {
  return [
    {
      part: 'world',
      moments: [
        [0, at(from)],
        [start, { ...at(from), easing: GLIDE }],
        [stop, at(to)],
        [back + 0.29, at(to)],
        [back + 0.3, at(from)]
      ]
    },
    {
      part: 'world',
      moments: [
        [0, { opacity: 1 }],
        [back, { opacity: 1 }],
        [back + 0.28, { opacity: 0 }],
        [back + 0.32, { opacity: 0 }],
        [back + 0.6, { opacity: 1 }]
      ]
    }
  ];
}
