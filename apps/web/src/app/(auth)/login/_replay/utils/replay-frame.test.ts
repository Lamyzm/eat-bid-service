import { describe, expect, test } from 'bun:test';

import { LOGO, LOGO_PARTS } from './logo-shape';
import { REPLAY_SCENES, OPENINGS_BY_HALF_HOUR } from './replay-data';
import { REPLAY_SECONDS, SCENE_STARTS, replayFrame, sceneAt } from './replay-frame';
import { DOT_COUNT, DOT_RAYS, DOT_SEATS, GROUPS } from './replay-layout';
import {
  NATION_TEXT,
  PHONE,
  SMALL_PHONE,
  WIDE
} from '@/app/(auth)/login/__fixtures__/replay-rooms';
import type { BoxMark, Mark, ReplayFrame } from './replay-shapes';

const NOW = { hour: 300, minute: 90 } as const;
const at = (seconds: number, places = WIDE) => replayFrame(seconds, NOW, false, places);
/** 장면이 바뀌는 앞뒤의 아주 짧은 사이다. */
const INSTANT = 0.0005;
/** 장면의 그림이 다 그려진 때다. */
const SETTLED = 3;

const pictureOf = ({ layers }: ReplayFrame) => layers.at(-1)!.marks;
const isTile = (mark: Mark): mark is BoxMark =>
  mark.kind === 'box' && mark.from.startsWith('tile-') && mark.width > 0.5;
/** 눈에 보이는 색 칸 셋의 색과 네 변이다. */
const tilesOf = ({ layers }: ReplayFrame) =>
  layers
    .flatMap(({ marks }) => marks.filter(isTile))
    .map(({ from, x, y, width, height }) => ({
      from,
      sides: [x - width / 2, y - height / 2, width, height].map(Math.round)
    }))
    .toSorted((a, b) => a.from.localeCompare(b.from));

/** 좁은 칸 안의 작은 그림에서 네모의 자리다. */
const smallPicturesOf = ({ layers }: ReplayFrame) =>
  layers
    .at(-2)!
    .marks.filter(
      (mark) => mark.kind === 'box' && !mark.from.startsWith('tile-') && mark.opacity > 0.5
    )
    .map(({ x, y }) => [Math.round(x), Math.round(y)]);

describe('로그인 그림의 한 순간', () => {
  test.each([
    ['개찰 시각에서 낙찰로', SCENE_STARTS[1]],
    ['낙찰에서 전국 투찰로', SCENE_STARTS[2]],
    ['전국 투찰에서 다시 개찰 시각으로', REPLAY_SECONDS]
  ])('%s 넘어갈 때 색 칸 셋이 뛰지 않고, 앞 그림은 그대로 남아 덮이기를 기다린다', (_, seconds) => {
    for (const places of [WIDE, PHONE]) {
      const [before, after] = [at(seconds - INSTANT, places), at(seconds + INSTANT, places)];
      expect(tilesOf(after)).toEqual(tilesOf(before));
      expect(smallPicturesOf(after)).toEqual(smallPicturesOf(before));
      expect(after.layers[1]!.marks).toEqual(pictureOf(before));
    }
  });

  test('다 그려진 그림은 큰 칸 밖으로 나가지 않고, 어느 순간에도 셈이 깨지지 않는다', () => {
    for (const places of [WIDE, PHONE, SMALL_PHONE]) {
      const { main } = places.room;
      for (const start of SCENE_STARTS) {
        for (const mark of pictureOf(at(start + SETTLED, places))) {
          expect(mark.x).toBeGreaterThanOrEqual(main.x);
          expect(mark.x).toBeLessThanOrEqual(main.x + main.width);
          expect(mark.y).toBeGreaterThanOrEqual(main.y);
          expect(mark.y).toBeLessThanOrEqual(main.y + main.height);
        }
      }
      for (let seconds = 0; seconds < REPLAY_SECONDS; seconds += 0.05) {
        for (const mark of at(seconds, places).layers.flatMap(({ marks }) => marks)) {
          const numbers = Object.values(mark).filter((value) => typeof value === 'number');
          expect(numbers.every(Number.isFinite)).toBe(true);
        }
      }
    }
  });

  test('전국 지도는 가장 좁은 창에서도 글을 가리지 않는다', () => {
    for (const [places, text] of [
      [WIDE, NATION_TEXT.wide],
      [PHONE, NATION_TEXT.phone],
      [SMALL_PHONE, NATION_TEXT.phone]
    ] as const) {
      const covering = pictureOf(at(SCENE_STARTS[2] + SETTLED, places)).filter(
        (mark) =>
          mark.kind === 'box' &&
          mark.opacity > 0 &&
          mark.x - mark.width / 2 < text.right &&
          mark.y - mark.height / 2 < text.bottom
      );
      expect(covering).toEqual([]);
    }
  });

  test('처음 들어왔을 때는 첫 HTML과 같은 로고에서 시작하고, 누가 언제 열어도 같다', () => {
    const first = replayFrame(0, NOW, true, WIDE);
    expect(replayFrame(0, { hour: 10, minute: 20 }, true, WIDE)).toEqual(first);
    expect({ captioned: first.captioned, slotted: first.slotted }).toEqual({
      captioned: false,
      slotted: false
    });
    // 첫 HTML의 SVG가 `width: 80%; height: 72%`에 비율을 지켜 맞추는 것과 같은 셈이다.
    const { width, height } = WIDE.room;
    const cell = Math.min((width * 0.8) / LOGO.width, (height * 0.72) / LOGO.height);
    const [left, top] = [(width - LOGO.width * cell) / 2, (height - LOGO.height * cell) / 2];
    const shown = pictureOf(first).filter(({ kind, opacity }) => kind === 'box' && opacity > 0);
    expect(shown).toHaveLength(LOGO_PARTS.length);
    LOGO_PARTS.forEach((part, index) => {
      const mark = shown[index] as BoxMark;
      expect(mark.x - mark.width / 2).toBeCloseTo(left + part.x * cell, 3);
      expect(mark.y - mark.height / 2).toBeCloseTo(top + part.y * cell, 3);
      expect(mark.width).toBeCloseTo(part.width * cell, 3);
      expect(mark.height).toBeCloseTo(part.height * cell, 3);
    });
  });

  test('한 바퀴를 돌면 첫 장면으로 돌아오고, 장면마다 지난 정도는 0에서 1로 찬다', () => {
    expect(at(REPLAY_SECONDS + 1).scene).toBe(0);
    expect(SCENE_STARTS.map((start) => sceneAt(start))).toEqual([0, 1, 2]);
    for (const start of [...SCENE_STARTS.slice(1), REPLAY_SECONDS]) {
      expect(at(start - INSTANT).progress).toBeCloseTo(1, 2);
    }
  });

  test('네모 하나하나가 묶음 하나에 속하고, 묶음마다 비슷한 수로 나뉜다', () => {
    for (const groups of [DOT_SEATS, DOT_RAYS]) {
      const sizes = Array.from(
        { length: GROUPS },
        (_, group) => groups.filter((g) => g === group).length
      );
      expect(sizes.reduce((sum, size) => sum + size, 0)).toBe(DOT_COUNT);
      expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
    }
  });
});

describe('로그인 그림의 숫자와 글', () => {
  const countsIn = (scene: number) =>
    REPLAY_SCENES[scene]!.detail.flat()
      .join(' ')
      .match(/\d[\d,]*(?=건)/g)!
      .map((n) => Number(n.replaceAll(',', '')));

  test('전국 장면은 지도와 건수만 보이고, 하한선이나 이름표로 투찰을 나누지 않는다', () => {
    const seen = pictureOf(at(SCENE_STARTS[2] + SETTLED)).filter(({ opacity }) => opacity > 0);
    expect(new Set(seen.map((mark) => (mark.kind === 'box' ? mark.to : mark.kind)))).toEqual(
      new Set(['map', 'map-near'])
    );
  });

  test('100건 중 42건이라는 말과 오전 11시 막대가 센 값과 맞는다', () => {
    const [notices, atEleven] = countsIn(0);
    expect(Math.round((atEleven! / notices!) * 100)).toBe(42);
    // 오전 11시 칸은 11:00~11:29라 정각 개찰보다 조금 많다.
    expect(Math.max(...OPENINGS_BY_HALF_HOUR)).toBeGreaterThanOrEqual(atEleven!);
  });

  test('지어낸 업체와 값에는 예시 표지가 붙는다', () => {
    expect(REPLAY_SCENES.map(({ example }) => example ?? false)).toEqual([false, true, false]);
  });
});
