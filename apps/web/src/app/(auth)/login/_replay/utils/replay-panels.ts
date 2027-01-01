/**
 * @module 책임: 색 칸 셋이 자리를 바꾸는 움직임 — 다음 장면의 칸이 왼쪽으로 펼쳐져 앞 칸을 덮고, 덮인 칸은 맨 끝에 좁은 칸으로 다시 서는 것 — 과 좁은 칸 안의 작은 그림을
 * 소유한다. 칸의 제자리는 CSS가 정한 그대로다.
 */
import { DOTS, MAP_ROWS, TURN, onDial } from './replay-layout';
import type { Places } from './replay-places';
import {
  box,
  during,
  easeInOut,
  mix,
  type Mark,
  type Panel,
  type Rect,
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

const nextOf = (scene: SceneIndex) => ((scene + 1) % 3) as SceneIndex;
export const previousOf = (scene: SceneIndex) => ((scene + 2) % 3) as SceneIndex;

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

interface Opening {
  /** 장면의 그림이 서는 칸이다. 펼쳐지는 동안에는 아직 좁다. */
  readonly clip: Panel;
  /** 지금 장면의 칸이다. 앞 장면을 덮으므로 가장 나중에 칠한다. */
  readonly tile: Mark;
  readonly slots: readonly Mark[];
  /** 앞 장면의 큰 칸이 아직 뒤에 남아 있는지다. */
  readonly covering: boolean;
  /** 좁은 칸의 이름과 작은 그림이 나타난 정도다. */
  readonly slotted: number;
  /** 앞 장면의 작은 그림이 아직 남은 정도다. */
  readonly leaving: number;
}

/** 처음에는 로고가 선 칸 하나가 창을 채우고 있다가 오른쪽에서 좁은 칸 둘이 들어온다. */
function unfoldFromLogo(time: number, { room }: Places): Opening {
  const { width, height, main, next, last, radius, slotRadius } = room;
  const moved = easeInOut(during(time, 0.55, 1.25));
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
    slotted: during(time, 1.1, 1.4),
    leaving: 0
  };
}

function unfoldFromSlot(time: number, scene: SceneIndex, { room }: Places): Opening {
  const { main, next, last, radius, slotRadius } = room;
  const moved = easeInOut(during(time, 0, 0.7));
  const clip = { ...between(next, main, moved), radius: mix(slotRadius, radius, moved) };
  return {
    clip,
    tile: tile(clip, clip.radius, scene),
    slots: [
      tile(between(folded(last), last, moved), slotRadius, previousOf(scene)),
      tile(between(last, next, moved), slotRadius, nextOf(scene))
    ],
    covering: moved < 1,
    slotted: during(time, 0.55, 0.85),
    leaving: 1 - during(time, 0, 0.15)
  };
}

export const unfold = (time: number, scene: SceneIndex, places: Places, intro: boolean) =>
  intro ? unfoldFromLogo(time, places) : unfoldFromSlot(time, scene, places);

/** 앞 장면이 서 있던 큰 칸이다. 새 칸이 다 덮을 때까지 뒤에 남는다. */
export const previousTile = (scene: SceneIndex, { room }: Places) =>
  tile(room.main, room.radius, previousOf(scene));

function smallClock(x: number, y: number, size: number, opacity: number): readonly Mark[] {
  const scale = size / 124;
  return Array.from({ length: 12 }, (_, hour) => {
    const length = hour === 11 ? 34 : hour === 10 ? 20 : 9;
    const [dx, dy] = onDial(30 + length / 2, (hour / 12) * TURN);
    return box({
      x: x + dx * scale,
      y: y + dy * scale,
      width: 11 * scale,
      height: length * scale,
      radius: 3.4 * scale,
      rotation: hour * 30,
      from: hour === 11 ? 'ray-top' : 'ray-mid',
      opacity
    });
  });
}

const SMALL_BIDS = [
  { x: -58, y: 50, size: 17, tone: 'below' },
  { x: -34, y: 40, size: 17, tone: 'below' },
  { x: 52, y: 4, size: 17, tone: 'bid' },
  { x: 66, y: -26, size: 17, tone: 'bid' },
  { x: 2, y: 2, size: 42, tone: 'won' }
] as const;

function smallRow(x: number, y: number, size: number, opacity: number, width: number) {
  const scale = size / 150;
  const line: Mark = {
    kind: 'band',
    x: x - width / 2,
    y: y + 24 * scale,
    width,
    height: Math.max(1.5, 3 * scale),
    tone: 'floor',
    opacity
  };
  const bids = SMALL_BIDS.map((bid) =>
    box({
      x: x + bid.x * scale,
      y: y + bid.y * scale,
      width: bid.size * scale,
      height: bid.size * scale,
      from: bid.tone,
      opacity
    })
  );
  return [line, ...bids];
}

function smallMap(x: number, y: number, size: number, opacity: number): readonly Mark[] {
  const cell = (size * 1.24) / MAP_ROWS;
  return DOTS.map((dot) =>
    box({
      x: x + (dot.x - 10) * cell,
      y: y + (dot.y - 15) * cell,
      width: cell * 0.9,
      height: cell * 0.9,
      from: dot.tone,
      opacity
    })
  );
}

/** 좁은 칸의 아래쪽에 그 장면을 줄인 그림을 둔다. */
function smallPicture(slot: Rect, scene: SceneIndex, opacity: number): readonly Mark[] {
  const size = Math.min(slot.width * 0.74, slot.height * 0.3);
  const x = slot.x + slot.width / 2;
  const y = slot.y + slot.height - slot.width * 0.13 - size * (scene === 2 ? 0.62 : 0.5);
  if (scene === 0) return smallClock(x, y, size, opacity);
  if (scene === 1) return smallRow(x, y, size, opacity, slot.width * 0.74);
  return smallMap(x, y, size, opacity);
}

export function smallPictures(scene: SceneIndex, { room }: Places, opacity: number) {
  if (opacity <= 0) return [];
  return [
    ...smallPicture(room.next, nextOf(scene), opacity),
    ...smallPicture(room.last, previousOf(scene), opacity)
  ];
}
