/**
 * @module 책임: 하루 그림의 상자, 공고 줄, 줄 아래 글의 자리를 창 크기와 공고 수로 정한다. 길이는 배율 1의 px에 `unit`(1rem ÷ 16)을 곱해 글자와 함께
 * 커진다. 무엇을 칠할지는 모른다.
 */
import { awardDistance, type DaySort } from '@/app/(workspace)/openings/_utils/day-view';
import { FLOOR_GROUPS, type FloorGroup } from '@/app/(workspace)/openings/_utils/opening-notice';

import type { Lane, LaneGroup } from './lanes';
import { placeNames, type PlacedName } from './names';

/** 공고가 이만큼 적으면 줄 너비에 한계를 두지 않고 줄마다 학교 이름과 낙찰을 적는다. */
export const FEW_NOTICES = 12;

/** 줄이 이보다 넓으면 넣은 순서대로 옆으로 편다. */
const SPREAD_WIDTH = 40;
/** 줄이 이보다 넓어야 줄 바탕과 둥근 막대를 그린다. */
const LANE_WIDTH = 7;
/** 줄이 이보다 좁으면 고른 줄을 띠 대신 세로선으로 보이고, 줄이 아니라 가까운 표시로 공고를 찾는다. */
const BAND_WIDTH = 3;
const MAX_WIDTH = 92;
const EDGE = 12;
const BOX_GAP = 12;
const BOX_TOP = 51;
const MIN_BOX = 180;
const PAD = { left: 78, right: 14, top: 58 };
const SIDE = PAD.left + PAD.right;

export interface Box {
  /** 업체 적은 순은 상자가 하나이고 하한율 묶음이 없다. */
  readonly group: FloorGroup | null;
  readonly lanes: readonly Lane[];
  /** 첫 줄이 그림 전체에서 몇 번째인가다. */
  readonly start: number;
  readonly x: number;
  readonly width: number;
  readonly laneStart: number;
}

export interface Layout {
  readonly unit: number;
  readonly width: number;
  readonly sort: DaySort;
  readonly boxes: readonly Box[];
  readonly lanes: readonly Lane[];
  readonly centers: readonly number[];
  readonly top: number;
  readonly bottom: number;
  /** 눈금이 서는 자리의 위와 아래다. */
  readonly plotTop: number;
  readonly plotBottom: number;
  /** 줄 하나가 차지하는 너비와 그 안의 바탕 너비다. */
  readonly pitch: number;
  readonly laneWidth: number;
  readonly few: boolean;
  readonly names: readonly PlacedName[];
  /** 내 공고가 12건 이하일 때, 낙찰에 가장 가까운 내 공고다. 이 공고에만 차이 글을 쓴다. */
  readonly nearest: Lane | null;
}

export interface LayoutInput {
  readonly width: number;
  readonly height: number;
  readonly unit: number;
  readonly sort: DaySort;
  readonly groups: readonly LaneGroup[];
  /** 줄 아래 이름의 글과 너비다. */
  readonly nameOf: (
    lane: Lane,
    nearest: boolean
  ) => { readonly text: string; readonly width: number };
}

export const isSpread = ({ pitch, unit }: Pick<Layout, 'pitch' | 'unit'>): boolean =>
  pitch >= SPREAD_WIDTH * unit;
export const hasLanes = ({ pitch, unit }: Pick<Layout, 'pitch' | 'unit'>): boolean =>
  pitch >= LANE_WIDTH * unit;
export const hasBand = ({ pitch, unit }: Pick<Layout, 'pitch' | 'unit'>): boolean =>
  pitch >= BAND_WIDTH * unit;
export const isFew = (count: number): boolean => count > 0 && count <= FEW_NOTICES;

/** 상자들이 나눠 쓸 폭과 상자 하나의 최소 너비다. 휴대폰처럼 최소 너비로도 다 들어가지 않으면 똑같이 나눈다. */
function roomOf(
  width: number,
  unit: number,
  boxes: number
): { readonly room: number; readonly least: number } {
  const room = width - (2 * EDGE + (boxes - 1) * BOX_GAP) * unit;
  return { room, least: Math.min(MIN_BOX * unit, room / boxes) };
}

/** 줄 하나의 너비다. 상자가 최소 너비보다 좁아지면 그 상자를 고정하고 남은 폭을 다시 나눈다. */
export function pitchOf(width: number, unit: number, counts: readonly number[]): number {
  const total = counts.reduce((sum, count) => sum + count, 0);
  const limit = isFew(total) ? Number.POSITIVE_INFINITY : MAX_WIDTH * unit;
  const { room, least } = roomOf(width, unit, counts.length);
  const fixed = new Set<number>();
  let pitch = limit;
  for (let round = 0; round < counts.length; round++) {
    const free = counts.filter((_, index) => !fixed.has(index));
    const lanes = free.reduce((sum, count) => sum + count, 0);
    if (lanes === 0) break;
    pitch = Math.min(limit, (room - fixed.size * least - free.length * SIDE * unit) / lanes);
    const narrow = counts.flatMap((count, index) =>
      !fixed.has(index) && SIDE * unit + count * pitch < least - 0.5 ? [index] : []
    );
    if (narrow.length === 0 || narrow.length === free.length) break;
    narrow.forEach((index) => fixed.add(index));
  }
  return Number.isFinite(pitch) ? pitch : 0;
}

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

function laneWidthOf(pitch: number, unit: number): number {
  if (pitch >= SPREAD_WIDTH * unit) return pitch - clamp(pitch * 0.12, 8 * unit, 22 * unit);
  if (pitch >= LANE_WIDTH * unit) return pitch - clamp(pitch * 0.2, 2 * unit, 9 * unit);
  return pitch;
}

/** 공고가 없어도 눈금이 선 빈 상자 하나를 그린다. */
const emptyGroup = (sort: DaySort): LaneGroup => ({
  group: sort === 'floor' ? FLOOR_GROUPS[0] : null,
  lanes: []
});

export function layoutOf(input: LayoutInput): Layout {
  const { width, height, unit, sort } = input;
  const groups = input.groups.length === 0 ? [emptyGroup(sort)] : input.groups;
  const lanes = groups.flatMap((group) => group.lanes);
  const pitch = pitchOf(
    width,
    unit,
    groups.map((group) => group.lanes.length)
  );
  const boxes = boxesOf(groups, { width, unit, pitch, total: lanes.length });
  const few = isFew(lanes.length);
  const mine = lanes.filter((lane) => lane.mine.length > 0);
  const named = mine.length > 0 && mine.length <= FEW_NOTICES;
  const nearest = named
    ? mine.reduce((near, lane) =>
        awardDistance(lane.item) < awardDistance(near.item) ? lane : near
      )
    : null;
  const underLanes = few && sort === 'floor';
  const names =
    !named || underLanes
      ? []
      : placeNames(
          boxes.map((box) => {
            const [low, high] = [box.x + 12 * unit, box.x + box.width - 10 * unit];
            // 차이까지 적은 이름이 상자보다 길면 이름만 적는다. 그대로 두면 이 상자의 이름이 모두 빠진다.
            const nameOf = (lane: Lane) => {
              const name = input.nameOf(lane, lane === nearest);
              return name.width > high - low ? input.nameOf(lane, false) : name;
            };
            return {
              low,
              high,
              names: box.lanes.flatMap((lane, index) =>
                lane.mine.length === 0
                  ? []
                  : [
                      {
                        ...nameOf(lane),
                        index: box.start + index,
                        center: box.laneStart + (index + 0.5) * pitch,
                        priority: awardDistance(lane.item)
                      }
                    ]
              )
            };
          }),
          unit
        );
  const bottom = height - EDGE * unit;
  return {
    unit,
    width,
    sort,
    boxes,
    lanes,
    centers: boxes.flatMap((box) =>
      box.lanes.map((_, index) => box.laneStart + (index + 0.5) * pitch)
    ),
    top: BOX_TOP * unit,
    bottom,
    plotTop: (BOX_TOP + PAD.top) * unit,
    plotBottom: bottom - footOf({ sort, few, named, names }) * unit,
    pitch,
    laneWidth: laneWidthOf(pitch, unit),
    few,
    names,
    nearest
  };
}

/** 줄 아래에 비워 둘 높이다. */
function footOf({
  sort,
  few,
  named,
  names
}: {
  readonly sort: DaySort;
  readonly few: boolean;
  readonly named: boolean;
  readonly names: readonly PlacedName[];
}): number {
  if (few && sort === 'floor') return named ? 66 : 50;
  const base = sort === 'bidders' ? 32 : 14;
  if (!named) return base;
  return base + (names.some(({ level }) => level === 1) ? 33 : 16) + (sort === 'bidders' ? 5 : 0);
}

function boxesOf(
  groups: LayoutInput['groups'],
  { width, unit, pitch, total }: { width: number; unit: number; pitch: number; total: number }
): readonly Box[] {
  const { room, least } = roomOf(width, unit, groups.length);
  const needs = groups.map(({ lanes }) => Math.max(least, SIDE * unit + lanes.length * pitch));
  const spare = Math.max(0, room - needs.reduce((sum, need) => sum + need, 0));
  let [x, start] = [EDGE * unit, 0];
  return groups.map(({ group, lanes }, index) => {
    const boxWidth = (needs[index] ?? 0) + spare * (total === 0 ? 1 : lanes.length / total);
    const laneStart = x + PAD.left * unit + (boxWidth - SIDE * unit - lanes.length * pitch) / 2;
    const box = { group, lanes, start, x, width: boxWidth, laneStart };
    x += boxWidth + BOX_GAP * unit;
    start += lanes.length;
    return box;
  });
}
