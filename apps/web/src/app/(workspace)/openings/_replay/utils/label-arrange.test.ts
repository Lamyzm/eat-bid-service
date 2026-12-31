import { describe, expect, test } from 'bun:test';

import { arrange, type Wanted } from './label-arrange';
import type { LabelLine } from './label-parts';
import type { Ground, Obstacle } from './label-place';

const line = (text: string, width: number): LabelLine => ({
  text,
  value: null,
  font: '',
  valueFont: '',
  valueAt: 0,
  width,
  height: 20
});

const wanted = (over: Partial<Wanted> & Pick<Wanted, 'key'>): Wanted => ({
  x: 200,
  y: 200,
  radius: 8,
  tone: 'ink',
  lines: [line('가나푸드', 100)],
  ...over
});

const ground = (obstacles: readonly Obstacle[] = []): Ground => ({
  bounds: { x: 0, y: 0, width: 400, height: 400 },
  obstacles,
  dots: [],
  unit: 1
});

/** 점의 곁에 이만큼만 빈 곳을 남긴다. */
const roomOf = (width: number): readonly Obstacle[] => [
  { x: 0, y: 0, width: 400, height: 180 },
  { x: 0, y: 220, width: 400, height: 180 },
  { x: 0, y: 180, width: 180, height: 40 },
  { x: 214 + width + 5, y: 180, width: 400, height: 40 }
];

const textsOf = (labels: ReturnType<typeof arrange>['labels']) =>
  labels.map(({ lines }) => lines.map(({ text }) => text));

describe('이름표 여럿을 함께 놓는다', () => {
  test('먼저 적을 이름표가 나중 것의 하나뿐인 자리를 막으면 순서를 바꿔 놓는다', () => {
    // 점의 곁과 그 위에 한 자리씩 비어 있고, 내 값은 곁에만 설 수 있다.
    const twoRooms: readonly Obstacle[] = [
      { x: 0, y: 0, width: 190, height: 400 },
      { x: 0, y: 0, width: 400, height: 112 },
      { x: 228, y: 156, width: 172, height: 26 },
      { x: 0, y: 220, width: 400, height: 180 }
    ];
    const { labels } = arrange(
      [wanted({ key: 'award' }), wanted({ key: 'mine', within: { below: 180 } })],
      ground(twoRooms)
    );
    expect(labels.find(({ key }) => key === 'mine')?.y).toBe(190);
    expect(labels.find(({ key }) => key === 'award')?.y).toBeLessThan(150);
  });

  test('다 적을 자리가 없으면 줄여 적는다', () => {
    const label = wanted({ key: 'mine', shorter: [[line('내 값', 40)]] });
    expect(textsOf(arrange([label], ground()).labels)).toEqual([['가나푸드']]);
    expect(textsOf(arrange([label], ground(roomOf(40))).labels)).toEqual([['내 값']]);
  });

  test('줄여도 덮으면 명단에 같은 값이 있는 이름표만 뺀다', () => {
    const everywhere = ground(roomOf(10));
    expect(arrange([wanted({ key: 'recommended', isSpare: true })], everywhere).labels).toEqual([]);
    expect(arrange([wanted({ key: 'mine' })], everywhere).labels).toHaveLength(1);
  });
});
