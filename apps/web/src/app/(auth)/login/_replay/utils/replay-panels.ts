/**
 * @module 책임: 색 칸 셋이 자리를 바꾸는 움직임 — 고른 장면의 칸이 왼쪽으로 펼쳐져 보던 칸을 덮고, 덮인 칸은 좁은 칸으로 다시 서는 것 — 을 소유한다. 칸의 제자리는 CSS가
 * 정한 그대로다.
 */
import type { Places } from './replay-places';
import {
  box,
  during,
  easeInOut,
  mix,
  nextOf,
  type Mark,
  type Panel,
  type Rect,
  type ReplayTime,
  type SceneIndex,
  type Tone
} from './replay-shapes';

const TILE_TONES = [
  'tile-opening',
  'tile-winner',
  'tile-nation'
] as const satisfies readonly Tone[];
/** 칸이 펼쳐지는 동안 장면의 그림은 이만큼 기다렸다 움직인다. */
export const PANEL_LEAD_SECONDS = 0.35;
/** 처음 들어와 로고가 그대로 서 있는 시간이다. */
export const LOGO_SECONDS = 0.6;

/** 좁은 칸의 이름과 작은 그림이 나타난 정도다. */
const slottedAt = ({ seconds, covers }: ReplayTime) =>
  covers === null ? during(seconds, 1.1, 1.4) : during(seconds, 0.55, 0.85);
/** 좁은 칸의 이름이 보여 누를 수 있는 때인지다. 그전의 단추는 아직 보이지 않거나 방금 다른 장면으로 바뀐 것이라, 두 번 누르면 고르지 않은 장면으로 간다. */
export const isNamed = (time: ReplayTime) => slottedAt(time) > 0.3;
/** 좁은 칸이 다 서서 다음 장면으로 떠나도 되는 때인지다. 그전에 떠나면 아직 펼쳐지던 칸이 한 번에 사라져 튄다. */
export const isPickable = (time: ReplayTime) => slottedAt(time) === 1;

const between = (from: Rect, to: Rect, ratio: number): Rect => ({
  x: mix(from.x, to.x, ratio),
  y: mix(from.y, to.y, ratio),
  width: mix(from.width, to.width, ratio),
  height: mix(from.height, to.height, ratio)
});
/** 칸의 오른쪽 끝에 폭 없이 선 모습이다. 여기서 왼쪽으로 펼쳐지며 들어온다. */
const folded = ({ x, y, width, height }: Rect): Rect => ({ x: x + width, y, width: 0, height });

function tile({ x, y, width, height }: Rect, radius: number, scene: SceneIndex): Mark {
  return box({
    x: x + width / 2,
    y: y + height / 2,
    width,
    height,
    radius: Math.min(radius, width / 2, height / 2),
    from: TILE_TONES[scene]
  });
}

interface Unfolding {
  /** 장면의 그림이 서는 칸이다. 펼쳐지는 동안에는 아직 좁다. */
  readonly clip: Panel;
  /** 지금 장면의 칸이다. 앞 장면을 덮으므로 가장 나중에 칠한다. */
  readonly tile: Mark;
  readonly slots: readonly Mark[];
  /** 앞 장면의 큰 칸이 아직 뒤에 남아 있는지다. */
  readonly covering: boolean;
  /** 지금 장면의 칸이 글 자리까지 왔는지다. */
  readonly underText: boolean;
  /** 좁은 칸의 이름과 작은 그림이 나타난 정도다. */
  readonly slotted: number;
  /** 앞 장면의 작은 그림이 아직 남은 정도다. */
  readonly leaving: number;
}

/** 처음에는 로고가 선 칸 하나가 창을 채우고 있다가 오른쪽에서 좁은 칸 둘이 들어온다. */
function unfoldFromLogo(time: ReplayTime, { room }: Places): Unfolding {
  const { width, height, main, next, last, radius, slotRadius } = room;
  const moved = easeInOut(during(time.seconds, 0.55, 1.25));
  const clip = { ...between({ x: 0, y: 0, width, height }, main, moved), radius };
  const edge = (slot: Rect) => ({ ...folded(slot), x: width });
  return {
    clip,
    tile: tile(clip, radius, 0),
    slots: [
      tile(between(edge(next), next, moved), slotRadius, 1),
      tile(between(edge(last), last, moved), slotRadius, 2)
    ],
    covering: false,
    underText: true,
    slotted: slottedAt(time),
    leaving: 0
  };
}

/** 고른 장면은 제가 기다리던 칸에서 펼쳐진다. 남은 칸 하나는 비운 자리로 옮겨 가고, 덮인 장면은 그 반대쪽 칸에 새로 선다. */
function unfoldFromSlot(time: ReplayTime, covered: SceneIndex, { room }: Places): Unfolding {
  const { scene, seconds } = time;
  const { main, next, last, radius, slotRadius } = room;
  const follows = nextOf(covered) === scene;
  const [own, other] = follows ? [next, last] : [last, next];
  const moved = easeInOut(during(seconds, 0, 0.7));
  const clip = { ...between(own, main, moved), radius: mix(slotRadius, radius, moved) };
  return {
    clip,
    tile: tile(clip, clip.radius, scene),
    slots: [
      tile(between(folded(other), other, moved), slotRadius, covered),
      tile(between(other, own, moved), slotRadius, (3 - scene - covered) as SceneIndex)
    ],
    covering: moved < 1,
    underText: seconds >= 0.45,
    slotted: slottedAt(time),
    leaving: 1 - during(seconds, 0, 0.15)
  };
}

export const unfold = (time: ReplayTime, places: Places) =>
  time.covers === null
    ? unfoldFromLogo(time, places)
    : unfoldFromSlot(time, time.covers.scene, places);

/** 큰 칸을 가득 채운 칸이다. 덮이는 장면이 새 칸에 다 가릴 때까지 이 모습으로 남는다. */
export const wholeTile = (scene: SceneIndex, { room }: Places) =>
  tile(room.main, room.radius, scene);
