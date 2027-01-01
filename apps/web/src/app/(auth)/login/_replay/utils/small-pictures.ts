/** @module 책임: 좁은 칸의 아래쪽에 서는 작은 그림 — 시계·투찰 줄·지도를 줄인 것 — 을 소유한다. 큰 장면의 모양이 바뀌면 함께 고친다. */
import { DOTS, MAP_ROWS, TURN, onDial } from './replay-layout';
import type { Places } from './replay-places';
import { box, nextOf, previousOf, type Mark, type Rect, type SceneIndex } from './replay-shapes';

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

function smallPicture(slot: Rect, scene: SceneIndex, opacity: number): readonly Mark[] {
  const size = Math.min(slot.width * 0.74, slot.height * 0.3);
  const x = slot.x + slot.width / 2;
  const y = slot.y + slot.height - slot.width * 0.13 - size * (scene === 2 ? 0.62 : 0.5);
  if (scene === 0) return smallClock(x, y, size, opacity);
  if (scene === 1) return smallRow(x, y, size, opacity, slot.width * 0.74);
  return smallMap(x, y, size, opacity);
}

/** `scene`이 큰 칸에 있을 때 좁은 칸 둘에 서는 그림이다. */
export function smallPictures(scene: SceneIndex, { room }: Places, opacity: number) {
  if (opacity <= 0) return [];
  return [
    ...smallPicture(room.next, nextOf(scene), opacity),
    ...smallPicture(room.last, previousOf(scene), opacity)
  ];
}
