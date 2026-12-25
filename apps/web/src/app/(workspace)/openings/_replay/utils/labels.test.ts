import { describe, expect, test } from 'bun:test';

import { rosterOf } from '@/app/(workspace)/openings/__fixtures__/auction-roster';
import {
  businessNotice,
  REPLAY_NOTICE
} from '@/app/(workspace)/openings/__fixtures__/replay-notice';
import { geometryOf } from './geometry';
import type { Label } from './label-parts';
import { leadOf } from './label-place';
import { labelsOf, type LabelScene } from './labels';
import { replayOf } from './replay-model';

/** 글자의 너비를 어림한다. 한글은 글자 크기의 0.9배, 숫자와 기호는 0.63배다. Pretendard에서 잰 값보다 조금 넓다. */
const measure = (text: string, font: string) =>
  [...text].reduce((sum, letter) => sum + (letter > '가' ? 0.9 : 0.63), 0) *
  Number(/(\d+)px/u.exec(font)?.[1]);

/** 1024×633, 1280×633, 1366×633, 1920×945, 2560×1305 창에서 무대의 크기다. */
const STAGES = [
  [960, 397],
  [1216, 435],
  [1302, 435],
  [1856, 740],
  [2496, 1100]
] as const;

/** 하한(9,045,000원)에서 떨어진 금액이다. 낙찰, 내 값, 추천 값이 이 순서다. */
const NOTICES = [
  [1, 6_000, 3_200],
  [500, 1_500, 100],
  [1_000, 1_200, 800],
  [2_000, 30_000, 1_900],
  [5_000, -5_000, 4_800],
  [8_000, 9_000, 9_500],
  [15_000, 16_000, 14_000],
  [40_000, 60_000, 41_000],
  [5_000, 60_000, 6_000],
  [5_000, 90_000, 6_000],
  [90_000, -90_000, 88_000]
] as const;

/** 낙찰 업체와 내 사업장이 몇 번째로 넣었는가다. 늦게 넣을수록 점이 오른쪽에 있어 추천 값과 가깝다. */
const TURNS = [
  [18, 0],
  [13, 7],
  [18, 11],
  [36, 30],
  [37, 36]
] as const;

const wonOf = (above: number) => 9_045_000 + above;

function labelsAt(
  [award, own, recommended]: (typeof NOTICES)[number],
  [width, height]: (typeof STAGES)[number],
  [awardTurn, ownTurn]: (typeof TURNS)[number],
  scene: LabelScene
): readonly Label[] {
  const bids = Array.from({ length: 38 }, (_, index) => {
    if (index === awardTurn)
      return { name: '해들푸드 산지직송센터', won: wonOf(award), awarded: true };
    if (index === ownTurn) return { name: '가나푸드', won: wonOf(own) };
    return { name: `업체 ${index + 1}`, won: wonOf(award + 700 * (index + 1)) };
  });
  const replay = replayOf({
    notice: REPLAY_NOTICE,
    roster: rosterOf(bids),
    mine: businessNotice([
      {
        businessId: '1',
        rate: (wonOf(own) / 100_000).toFixed(4),
        representative: true,
        recommended: {
          rate: (wonOf(recommended) / 100_000).toFixed(4),
          won: `${wonOf(recommended)}.00`,
          wins: true
        }
      }
    ]),
    businessOf: new Map([[String(100 + ownTurn), '1']])
  })!;
  const { floor, labels, gap } = labelsOf({
    scene,
    replay,
    geometry: geometryOf(replay, { width, height, unit: 1 }),
    font: (weight, size) => `${weight} ${size}px 시험`,
    measure
  });
  return [floor, ...labels, ...(gap?.label ? [gap.label] : [])];
}

const covers = (left: Label, right: Label) =>
  left.x < right.x + right.width &&
  right.x < left.x + left.width &&
  left.y < right.y + right.height &&
  right.y < left.y + left.height;

/** 공고와 창마다 서로 덮은 이름표의 짝이다. */
const coveredIn = (scene: LabelScene) =>
  NOTICES.flatMap((notice) =>
    STAGES.flatMap((stage) =>
      TURNS.flatMap((turns) => {
        const labels = labelsAt(notice, stage, turns, scene);
        return labels.flatMap((label, index) =>
          labels
            .slice(index + 1)
            .filter((other) => covers(label, other))
            .map((other) => ({ notice, stage, turns, pair: [label.key, other.key] }))
        );
      })
    )
  );

/** 공고와 창마다 다른 이름표의 글을 지나는 선이다. 1024 창은 그림의 너비가 306px라 점 셋이 붙어 있으면 피할 곳이 없어 뺀다. */
const crossedIn = (scene: LabelScene) =>
  NOTICES.flatMap((notice) =>
    STAGES.slice(1).flatMap((stage) =>
      TURNS.flatMap((turns) => {
        const labels = labelsAt(notice, stage, turns, scene);
        return labels.flatMap((label) => {
          const lead = leadOf(label, label.from, 1);
          return labels
            .filter((other) => lead !== null && other !== label && passes(lead, other))
            .map((other) => ({ notice, stage, turns, pair: [label.key, other.key] }));
        });
      })
    )
  );

type Lead = NonNullable<ReturnType<typeof leadOf>>;
const passes = ({ start, end }: Lead, { x, y, width, height }: Label) =>
  Array.from({ length: 101 }, (_, step) => step / 100).some((at) => {
    const across = start.x + (end.x - start.x) * at;
    const down = start.y + (end.y - start.y) * at;
    return across > x && across < x + width && down > y && down < y + height;
  });

describe('이름표는 서로 덮지 않는다', () => {
  test('재생하는 동안', () => {
    expect(coveredIn('playing')).toEqual([]);
  });

  test('낙찰을 넓힌 장면', () => {
    expect(coveredIn('zoomed')).toEqual([]);
  });

  test('결과 장면', () => {
    expect(coveredIn('result')).toEqual([]);
  });
});

test('이름표를 점과 잇는 선이 다른 이름표의 글을 지나지 않는다', () => {
  expect(crossedIn('zoomed')).toEqual([]);
  expect(crossedIn('result')).toEqual([]);
});

/** 주요 점의 가운데가 다른 이름표의 글에 덮인 짝이다. 하한과 선 곁의 차이는 가리키는 점이 없다. */
const buriedIn = (scene: LabelScene) =>
  NOTICES.flatMap((notice) =>
    STAGES.flatMap((stage) =>
      TURNS.flatMap((turns) => {
        const labels = labelsAt(notice, stage, turns, scene);
        return labels
          .filter(({ key }) => key !== 'floor' && key !== 'gap')
          .flatMap(({ key, from }) =>
            labels
              .filter(
                ({ x, y, width, height }) =>
                  from.x > x - 4 &&
                  from.x < x + width + 4 &&
                  from.y > y - 4 &&
                  from.y < y + height + 4
              )
              .map((over) => ({ notice, stage, turns, pair: [over.key, key] }))
          );
      })
    )
  );

test('이름표와 선 곁의 차이가 낙찰, 내 값, 추천의 점을 덮지 않는다', () => {
  expect(buriedIn('zoomed')).toEqual([]);
  expect(buriedIn('result')).toEqual([]);
});

test('넓힌 장면에서 내가 2위면 그 이름표가 제 점 곁에 선다', () => {
  for (const stage of STAGES.slice(1)) {
    const next = labelsAt([1_000, 1_200, 800], stage, [18, 0], 'zoomed').find(
      ({ key }) => key === 'runner-up'
    )!;
    expect(leadOf(next, next.from, 1)).toBeNull();
  }
});

/** 점이 하한선에 닿아 보이면 어느 쪽에 적어도 잘못 읽히지 않는다. */
const CLEAR_OF_FLOOR = 8;

test('1280 이상의 창에서는 하한 위의 점에 붙은 이름표가 하한선 위에 있다', () => {
  const sunkIn = (scene: LabelScene) =>
    NOTICES.flatMap((notice) =>
      STAGES.slice(1).flatMap((stage) =>
        TURNS.flatMap((turns) => {
          const [floor, ...labels] = labelsAt(notice, stage, turns, scene);
          return labels
            .filter(
              ({ from, y, height }) =>
                from.y < floor!.from.y - CLEAR_OF_FLOOR && y + height > floor!.from.y
            )
            .map(({ key }) => ({ notice, stage, turns, key }));
        })
      )
    );
  expect(sunkIn('zoomed')).toEqual([]);
  expect(sunkIn('result')).toEqual([]);
});

test('결과 장면에는 낙찰과 내 값의 이름표가 늘 있다', () => {
  for (const notice of NOTICES)
    for (const stage of STAGES)
      for (const turns of TURNS)
        expect(labelsAt(notice, stage, turns, 'result').map(({ key }) => key)).toEqual(
          expect.arrayContaining(['award', 'mine'])
        );
});
