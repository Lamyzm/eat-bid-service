/**
 * @module 책임: 하루 그림의 한 점이 어느 공고인지 찾는다. 줄, 줄 위의 이름표, 줄 아래의 내 공고 이름이 모두 그 공고다. 줄이 아주 좁으면 가까이 있는 낙찰이나 내
 * 값을 고른다.
 */
import type { Lane } from './lanes';
import type { Layout } from './layout';
import { NAME_ROWS } from './names';
import { heightOf, type Stage } from './stage';
import { BAND_WIDTH, tagRect } from './tag';

export interface Spot {
  readonly x: number;
  readonly y: number;
}

/** 아주 좁은 줄에서 표시를 찾는 거리다. */
const REACH = 24;
/** 내 점이 이보다 가까우면 그 공고를 고른다. 겹친 이웃 줄의 낙찰이 몇 px 더 가까워도 눈에는 파란 점을 가리킨 것이다. */
const OWN_REACH = 5;

export function noticeAt(stage: Stage, picked: number | null, spot: Spot): number | null {
  const { layout, plotBottom } = stage;
  if (layout.lanes.length === 0) return null;
  if (picked !== null && onTag(stage, picked, spot)) return picked;
  const name = layout.names.find((placed) => onName(stage, placed, spot));
  if (name !== undefined) return name.index;
  const { unit } = layout;
  const under = layout.few && layout.sort === 'floor' ? layout.bottom : plotBottom + 8 * unit;
  if (spot.y < layout.plotTop - 9 * unit || spot.y > under) return null;
  return layout.pitch >= BAND_WIDTH * unit ? laneAt(layout, spot.x) : nearestMark(stage, spot);
}

function onTag(stage: Stage, picked: number, { x, y }: Spot): boolean {
  const tag = tagRect(stage, picked);
  const { unit } = stage.layout;
  return (
    tag !== null &&
    x >= tag.x &&
    x <= tag.x + tag.width &&
    y >= tag.y - 2 * unit &&
    y <= tag.y + tag.height + 4 * unit
  );
}

function onName(
  { layout, plotBottom }: Stage,
  name: Layout['names'][number],
  { x, y }: Spot
): boolean {
  const { unit } = layout;
  return (
    x >= name.x - 4 * unit &&
    x <= name.x + name.width + 4 * unit &&
    Math.abs(y - plotBottom - NAME_ROWS[name.level] * unit) <= 9 * unit
  );
}

function laneAt({ boxes, pitch }: Layout, x: number): number | null {
  const box = boxes.find(
    ({ laneStart, lanes }) => x >= laneStart && x < laneStart + lanes.length * pitch
  );
  if (box === undefined) return null;
  return box.start + Math.min(box.lanes.length - 1, Math.floor((x - box.laneStart) / pitch));
}

function nearestMark(stage: Stage, { x, y }: Spot): number | null {
  const { lanes, unit } = stage.layout;
  const nearestOf = (
    from: number,
    marksOf: (lane: Lane) => readonly { readonly gap: number }[]
  ) => {
    let nearest: number | null = null;
    let reach = (from * unit) ** 2;
    lanes.forEach((lane, index) => {
      const across = (stage.xOf(index) - x) ** 2;
      if (across >= reach) return;
      for (const { gap } of marksOf(lane)) {
        const distance = across + (heightOf(stage, lane, gap) - y) ** 2;
        if (distance < reach) [reach, nearest] = [distance, index];
      }
    });
    return nearest;
  };
  return (
    nearestOf(OWN_REACH, (lane) => lane.mine) ??
    nearestOf(REACH, (lane) => [lane.award, ...lane.mine])
  );
}
