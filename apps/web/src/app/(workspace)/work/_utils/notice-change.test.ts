import { describe, expect, test } from 'bun:test';

import { resolveItems } from '@/entities/open-notice/utils/items';

import { EVERY_ITEM, toggleItem, toggleItemUnknown } from './notice-change';

describe('품목 거름을 바꿀 때', () => {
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
