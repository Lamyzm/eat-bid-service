import { AUCTION_ITEM_ATOMS } from '@eatbid/contracts/api/v1/auctions';
import { describe, expect, test } from 'bun:test';

import { recentItems, resolveItems } from './items';
import { EVERY_ITEM, toggleItem, toggleItemUnknown } from '@/app/(workspace)/work/_utils/notice-change';

const historyOf = (items: readonly string[]) =>
  ({ total: { items: items.map((item) => ({ item })) } }) as never;

describe('품목 거름(items)', () => {
  test('고른 적이 없으면 넣은 품목으로 거르고 품목 미표시도 함께 본다', () => {
    expect(resolveItems({ item: null, itemUnknown: null }, ['육류'])).toEqual({
      picked: ['육류'],
      unknown: true
    });
    expect(resolveItems({ item: null, itemUnknown: false }, ['육류']).unknown).toBe(false);
  });

  test('직접 고른 품목은 그 품목만 보고, 모든 품목이면 품목 미표시를 따로 싣지 않는다', () => {
    expect(resolveItems({ item: ['곡류'], itemUnknown: null }, ['육류'])).toEqual({
      picked: ['곡류'],
      unknown: false
    });
    expect(resolveItems({ item: [], itemUnknown: true }, ['육류'])).toEqual({
      picked: [],
      unknown: false
    });
  });

  test('넣은 기록이 없거나 모든 품목을 넣었으면 품목으로 거르지 않는다', () => {
    expect(recentItems(historyOf([]))).toEqual([]);
    expect(recentItems(historyOf(AUCTION_ITEM_ATOMS))).toEqual([]);
    expect(recentItems(historyOf(['육류', '가금류']))).toEqual(['육류', '가금류']);
  });

  test('처음 거름에 품목을 더하면 직접 고른 것이라 그 품목만 보고, 모두 끄면 전체 품목이다', () => {
    const picked = {
      item: null,
      itemUnknown: null,
      ...toggleItem({ picked: ['육류'], unknown: true }, '곡류')
    };
    expect(resolveItems(picked, ['육류'])).toEqual({ picked: ['육류', '곡류'], unknown: false });
    expect(toggleItem({ picked: ['육류'], unknown: true }, '육류')).toEqual(EVERY_ITEM);
  });

  test('품목 미표시를 껐다 켜면 처음 상태로 돌아가 주소에 남지 않는다', () => {
    const first = { item: null };
    expect(toggleItemUnknown({ picked: ['육류'], unknown: true }, first)).toEqual({
      itemUnknown: false
    });
    expect(toggleItemUnknown({ picked: ['육류'], unknown: false }, first)).toEqual({
      itemUnknown: null
    });
    expect(toggleItemUnknown({ picked: ['육류'], unknown: false }, { item: ['육류'] })).toEqual({
      itemUnknown: true
    });
  });
});
