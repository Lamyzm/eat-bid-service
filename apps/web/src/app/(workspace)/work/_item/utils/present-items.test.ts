import { describe, expect, test } from 'bun:test';

import { FACETS } from '@/app/(workspace)/work/__fixtures__/notices';
import { itemBars, itemFaceName, itemLines, unknownBar } from './present-items';

const namesOf = (scope: Parameters<typeof itemLines>[1]) =>
  itemLines(FACETS, scope).map(({ name, picked }) => [name, picked]);

describe('품목(present-items)', () => {
  test('막대는 많은 차례이고 0건도 남는다', () => {
    expect(
      itemBars(FACETS, ['육류']).map(({ item, ratio, picked }) => [item, ratio, picked])
    ).toEqual([
      ['수산물', 1, false],
      ['육류', 0.5, true],
      ['곡류', 0, false]
    ]);
  });

  test('접힌 이름은 고른 첫 품목과 나머지 수다', () => {
    expect([itemFaceName([]), itemFaceName(['육류']), itemFaceName(['육류', '곡류'])]).toEqual([
      '전체',
      '육류',
      '육류 외\u00a01개'
    ]);
  });

  test('품목 미표시는 품목으로 거르는 동안에만 누를 수 있다', () => {
    expect(unknownBar(FACETS, { picked: [], unknown: false })).toMatchObject({
      count: 3,
      canPick: false
    });
    expect(unknownBar(FACETS, { picked: ['육류'], unknown: true })).toMatchObject({
      canPick: true,
      picked: true
    });
  });

  test('접힌 줄은 목록에 든 품목과 품목 미표시가 앞에 서고 나머지는 옅게 뒤에 선다', () => {
    expect(namesOf({ picked: ['육류'], unknown: true })).toEqual([
      ['육류', true],
      ['품목 미표시', true],
      ['수산물', false],
      ['곡류', false]
    ]);
    expect(namesOf({ picked: ['육류'], unknown: false })).toEqual([
      ['육류', true],
      ['수산물', false],
      ['곡류', false]
    ]);
    expect(namesOf({ picked: [], unknown: false }).every(([, picked]) => picked)).toBe(true);
  });
});
