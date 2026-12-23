import { describe, expect, test } from 'bun:test';

import { itemOptions } from './item-options';

describe('품목 고르기', () => {
  test('많은 품목부터 세우고 품목 미표시는 가장 많아도 끝에 둔다', () => {
    const options = itemOptions({
      items: [
        { item: '육류', count: 148 },
        { item: '가금류', count: 99 },
        { item: '농산물', count: 0 },
        { item: '가공식품', count: 158 }
      ],
      unknownItemCount: 316
    });
    expect(options.map(({ name, count }) => `${name} ${count}`)).toEqual([
      '가공식품 158',
      '육류 148',
      '가금류 99',
      '농산물 0',
      '품목 미표시 316'
    ]);
    expect(options.map(({ share }) => share)).toEqual([0.5, 148 / 316, 99 / 316, 0, 1]);
  });

  test('모두 0건이어도 막대 길이를 0으로 나누지 않는다', () => {
    const options = itemOptions({ items: [{ item: '육류', count: 0 }], unknownItemCount: 0 });
    expect(options.every(({ share }) => share === 0)).toBe(true);
  });
});
