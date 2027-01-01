import { describe, expect, test } from 'bun:test';

import { LOGO, LOGO_PARTS, LOGO_SHARE } from './logo-shape';
import { ENTRY, startOf } from './replay-clock';
import { REPLAY_SCENES, OPENINGS_BY_HALF_HOUR } from './replay-data';
import { SCENE_SECONDS, replayFrame } from './replay-frame';
import { DOT_COUNT, DOT_RAYS, DOT_SEATS, GROUPS } from './replay-layout';
import { PHONE, WIDE, WINDOWS } from '@/app/(auth)/login/__fixtures__/replay-rooms';
import { inScene } from '@/app/(auth)/login/__fixtures__/replay-times';
import {
  nextOf,
  previousOf,
  type BoxMark,
  type Mark,
  type ReplayFrame,
  type ReplayTime
} from './replay-shapes';

const NOW = { hour: 300, minute: 90 } as const;
const at = (time: ReplayTime, places = WIDE) => replayFrame(time, NOW, places);
/** 장면의 그림이 다 그려진 때다. */
const SETTLED = 3;
const SCENES = [0, 1, 2] as const;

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

/** 눈에 보이는 네모와 이름표의 네 모서리다. 이름표의 폭은 글꼴이 정해 왼쪽 끝과 위아래만 본다. */
function cornersOf(mark: Mark): readonly (readonly [number, number])[] {
  if (mark.opacity === 0) return [];
  if (mark.kind === 'label') {
    const left = mark.align === 'left' ? mark.x : mark.x - mark.size / 2;
    return [
      [left, mark.y - mark.size / 2],
      [left, mark.y + mark.size / 2]
    ];
  }
  if (mark.kind !== 'box') return [];
  const turned = (mark.rotation * Math.PI) / 180;
  return [-1, 1].flatMap((side) =>
    [-1, 1].map((end) => {
      const [dx, dy] = [(side * mark.width) / 2, (end * mark.height) / 2];
      return [
        mark.x + dx * Math.cos(turned) - dy * Math.sin(turned),
        mark.y + dx * Math.sin(turned) + dy * Math.cos(turned)
      ] as const;
    })
  );
}

describe('로그인 그림의 한 순간', () => {
  test.each(
    SCENES.flatMap((scene) => [
      [scene, nextOf(scene), '차례대로'] as const,
      [scene, previousOf(scene), '둘째 좁은 칸을 눌러'] as const
    ])
  )(
    '%i번에서 %i번 장면으로 %s 넘어갈 때 색 칸 셋이 뛰지 않고, 보던 그림은 그대로 남아 덮이기를 기다린다',
    (from, to, _how) => {
      for (const places of [WIDE, PHONE]) {
        for (const seconds of [1, SCENE_SECONDS[from]]) {
          const left = inScene(from, seconds);
          const [before, after] = [at(left, places), at(startOf(to, left), places)];
          expect(tilesOf(after)).toEqual(tilesOf(before));
          expect(smallPicturesOf(after)).toEqual(smallPicturesOf(before));
          expect(after.layers[1]!.marks).toEqual(pictureOf(before));
          // 글 자리는 아직 보던 칸 위라 글 색도 그대로다.
          expect(after.ground).toBe(before.ground);
        }
      }
    }
  );

  test('전국 장면은 앞 장면의 하한선을, 차례를 건너뛴 낙찰 장면은 보지 않은 시계를 들고 오지 않는다', () => {
    const kinds = (time: ReplayTime) =>
      new Set(
        pictureOf(at(time))
          .filter(({ opacity }) => opacity > 0)
          .map(({ kind }) => kind)
      );
    expect(kinds(startOf(2, inScene(0, SETTLED)))).toEqual(new Set(['box']));
    expect(kinds(startOf(1, inScene(2, SETTLED)))).toEqual(new Set(['box']));
    expect(kinds(startOf(2, inScene(1, SETTLED)))).toEqual(new Set(['box']));
    expect(kinds(startOf(1, inScene(0, SETTLED)))).toContain('disc');
  });

  test.each([...WINDOWS])(
    '다 그려진 그림은 큰 칸 밖으로 잘려 나가지 않는다 ($name)',
    ({ places }) => {
      const { main } = places.room;
      for (const scene of SCENES) {
        for (const [x, y] of pictureOf(at(inScene(scene, SETTLED), places)).flatMap(cornersOf)) {
          expect(x).toBeGreaterThanOrEqual(main.x);
          expect(x).toBeLessThanOrEqual(main.x + main.width);
          expect(y).toBeGreaterThanOrEqual(main.y);
          expect(y).toBeLessThanOrEqual(main.y + main.height);
        }
      }
    }
  );

  test.each([...WINDOWS])(
    '글이 보이는 동안에는 움직이는 네모도 글을 가리지 않는다 ($name)',
    ({ places, texts }) => {
      for (const scene of SCENES) {
        for (let seconds = 0; seconds < SETTLED; seconds += 0.02) {
          const frame = at(inScene(scene, seconds), places);
          if (!frame.captioned) continue;
          const corners = pictureOf(frame).flatMap(cornersOf);
          for (const { right, bottom } of texts[scene]!) {
            expect(corners.filter(([x, y]) => x < right && y < bottom)).toEqual([]);
          }
        }
      }
    }
  );

  test.each([...WINDOWS])('어느 순간에도 셈이 깨지지 않는다 ($name)', ({ places }) => {
    for (const scene of SCENES) {
      for (let seconds = 0; seconds < SETTLED; seconds += 0.05) {
        const frame = at(inScene(scene, seconds), places);
        for (const mark of frame.layers.flatMap(({ marks }) => marks)) {
          const numbers = Object.values(mark).filter((value) => typeof value === 'number');
          expect(numbers.every(Number.isFinite)).toBe(true);
        }
      }
    }
  });

  test('처음 들어왔을 때는 첫 HTML과 같은 로고에서 시작하고, 누가 언제 열어도 같다', () => {
    const first = replayFrame(ENTRY, NOW, WIDE);
    expect(replayFrame(ENTRY, { hour: 10, minute: 20 }, WIDE)).toEqual(first);
    expect(first).toMatchObject({ captioned: false, slotted: false, standing: false });
    // 첫 HTML의 SVG가 제 몫의 네모에 비율을 지켜 맞추는 것과 같은 셈이다.
    const { width, height } = WIDE.room;
    const cell = Math.min(
      (width * LOGO_SHARE.width) / LOGO.width,
      (height * LOGO_SHARE.height) / LOGO.height
    );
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
    const seen = pictureOf(at(inScene(2, SETTLED))).filter(({ opacity }) => opacity > 0);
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
