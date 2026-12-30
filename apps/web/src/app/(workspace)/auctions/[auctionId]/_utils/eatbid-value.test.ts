import { describe, expect, test } from 'bun:test';

import { presentEatbidValues, recommendedNameOf, sourceAmong } from './eatbid-value';
import { responseOf, valuesOf } from '../__fixtures__/values';

const SEP = { auctionId: '1', month: '2026-09', replay: '88.300', models: { v6: '88.300' } };
const NOV = { auctionId: '2', month: '2026-11', replay: '88.400', models: { k2: '88.400' } };
const DEC = { auctionId: '3', month: '2026-12', replay: '88.500', models: { k2: '88.500' } };

describe('eatbid 추천의 값과 그 방식', () => {
  test('추천 값은 서버가 추천으로 준 값이고, 방식의 값을 이어 붙이지 않는다', () => {
    const values = valuesOf(
      [{ auctionId: '1', month: '2026-12', replay: '88.612', won: true, models: { k2: '88.400' } }],
      { '2026-12': null }
    );
    const { picked, models } = values.of('1');
    expect(picked).toMatchObject({ won: true, month: '2026-12', same: null });
    expect(picked?.rate.text).toBe('88.612');
    expect(models.map(({ modelId, rate }) => [modelId, rate.text])).toEqual([['k2', '88.400']]);
  });

  test('숫자가 같아도 서버가 같다고 하지 않으면 어느 방식과도 합치지 않는다', () => {
    const values = valuesOf([DEC], { '2026-12': null });
    expect(values.of('3').picked?.same).toBeNull();
    expect(sourceAmong(values, [{ auctionId: '3' }]).sole).toBeNull();
  });

  test('어느 방식인지 못 읽었으면 값은 보이고 합치지 않는다', () => {
    const values = presentEatbidValues(responseOf([DEC]), '1');
    expect(values.of('3').picked).toMatchObject({ same: null });
    expect(sourceAmong(values, [{ auctionId: '3' }])).toEqual({
      sole: null,
      months: [{ month: '2026-12', method: null }]
    });
  });

  test('보이는 공고가 모두 한 방식일 때만 합치고, 섞이면 달마다의 방식을 남긴다', () => {
    const values = valuesOf([SEP, NOV, DEC], {
      '2026-09': 'v6',
      '2026-11': 'k2',
      '2026-12': 'k2'
    });
    expect(sourceAmong(values, [{ auctionId: '2' }, { auctionId: '3' }]).sole).toBe('k2');
    expect(sourceAmong(values, [{ auctionId: '3' }, { auctionId: '1' }])).toEqual({
      sole: null,
      months: [
        { month: '2026-09', method: 'v6' },
        { month: '2026-12', method: 'k2' }
      ]
    });
  });

  test('값이 없는 공고는 방식을 정하는 데 끼지 않고, 값이 하나도 없으면 합칠 방식이 없다', () => {
    const values = valuesOf([DEC, { auctionId: '4', month: '2026-10', replay: null }], {
      '2026-12': 'k2'
    });
    expect(sourceAmong(values, [{ auctionId: '3' }, { auctionId: '4' }]).sole).toBe('k2');
    expect(sourceAmong(values, [{ auctionId: '4' }])).toEqual({ sole: null, months: [] });
  });

  test('글만 쓰는 자리는 합친 방식을 이름 뒤에 붙인다', () => {
    expect(recommendedNameOf('k2')).toBe('eatbid 추천 K2');
    expect(recommendedNameOf(null)).toBe('eatbid 추천');
  });
});
