import { describe, expect, test } from 'bun:test';

import { rosterOf } from '@/app/(workspace)/openings/__fixtures__/auction-roster';
import {
  businessNotice,
  REPLAY_NOTICE
} from '@/app/(workspace)/openings/__fixtures__/replay-notice';
import { frameOf, type ReplayColors } from './frame';
import { geometryOf } from './geometry';
import type { Label } from './label-parts';
import { replayOf } from './replay-model';
import { scenesOf } from './scenes';
import { shotAt } from './shot';
import { behindText, shownLabels } from './shown-labels';
import { bidAppears, timelineOf } from './timeline';

const LABEL: Label = {
  key: 'award',
  tone: 'award',
  x: 100,
  y: 100,
  width: 80,
  height: 22,
  lines: [
    { text: '해들푸드', value: null, font: '', valueFont: '', valueAt: 0, width: 80, height: 22 }
  ],
  alignRight: false,
  from: { x: 90, y: 111, radius: 8 }
};

test('이름표의 글에 닿는 점은 글이 나타난 만큼 거두고, 떨어진 점은 그대로 둔다', () => {
  const behind = behindText({ labels: [{ label: LABEL, alpha: 0.4 }], gap: null }, 1);
  expect(behind({ x: 140, y: 111, radius: 4 })).toBe(0.4);
  expect(behind({ x: 183, y: 111, radius: 4 })).toBe(0.4);
  expect(behind({ x: 190, y: 111, radius: 4 })).toBe(0);
  expect(behind({ x: 140, y: 130, radius: 4 })).toBe(0);
});

/** 업체 열 곳이 넣었다. 셋째가 낙찰받았고 여섯째가 내 사업장이다. */
const replay = replayOf({
  notice: REPLAY_NOTICE,
  roster: rosterOf(
    Array.from({ length: 10 }, (_, turn) => ({
      name: turn === 5 ? '가나푸드' : `업체 ${turn + 1}`,
      won: 9_046_000 + (turn === 2 ? 0 : 800 * (turn + 1)),
      awarded: turn === 2
    }))
  ),
  mine: businessNotice([
    {
      businessId: '1',
      rate: '90.5080',
      representative: true,
      recommended: { rate: '90.4550', won: '9045500.00', wins: true }
    }
  ]),
  businessOf: new Map([['105', '1']])
})!;
const measure = (text: string) => text.length * 9;
const font = (weight: number, size: number) => `${weight} ${size}px 시험`;
const geometry = geometryOf(replay, { width: 1302, height: 435, unit: 1 });
const timeline = timelineOf({ bidCount: 10, withDraw: true, awarded: true });
const scenes = scenesOf({ replay, geometry, font, measure });

/** 그 시각에 보이는 이름표의 열쇠다. */
function shownAt(time: number, pickedId: string | null = null): readonly string[] {
  const context = { font: '', measureText: (text: string) => ({ width: measure(text) }) };
  const frame = frameOf({
    context: context as unknown as CanvasRenderingContext2D,
    colors: {} as ReplayColors,
    unit: 1,
    font,
    replay,
    timeline,
    geometry,
    shot: shotAt(timeline, time),
    opening: null,
    appeared: 1,
    pickedId
  });
  return shownLabels(frame, scenes)
    .labels.map(({ label }) => label.key)
    .toSorted();
}

const idOf = (turn: number) => replay.bids.find((bid) => bid.turn === turn)!.id;
const END = timeline.pullBack + 5_000;

describe('장면마다 보이는 이름표', () => {
  test('내 값은 찍힌 바로 뒤에만 적고, 하한은 선을 그은 뒤에 적는다', () => {
    const landed = bidAppears(timeline, 10, 5);
    expect(shownAt(landed)).toEqual([]);
    expect(shownAt(landed + 400)).toEqual(['mine']);
    expect(shownAt(timeline.drawEnd)).toEqual([]);
    expect(shownAt(timeline.belowFloor + 700)).toEqual(['floor']);
  });

  test('낙찰을 넓힌 장면에서는 낙찰 고리가 퍼지기 전에 낙찰 업체를 적지 않는다', () => {
    expect(shownAt(timeline.awardRing)).not.toContain('award');
    expect(shownAt(timeline.pullBack - 10)).toEqual(['award', 'floor', 'runner-up']);
  });

  test('결과 장면에는 하한, 낙찰, 내 값, 추천을 모두 적는다', () => {
    expect(shownAt(END)).toEqual(expect.arrayContaining(['award', 'floor', 'mine', 'recommended']));
  });
});

describe('명단에서 고른 업체의 이름표', () => {
  test('점이 찍히기 전에는 적지 않는다', () => {
    const landed = bidAppears(timeline, 10, 8);
    expect(shownAt(landed - 1, idOf(8))).not.toContain('picked');
    expect(shownAt(landed + 1, idOf(8))).toContain('picked');
  });

  test('이름표가 이미 있는 낙찰 업체와 내 사업장에는 하나 더 적지 않는다', () => {
    expect(shownAt(END, idOf(2))).not.toContain('picked');
    expect(shownAt(END, idOf(5))).not.toContain('picked');
    expect(shownAt(END, idOf(8))).toContain('picked');
  });
});
