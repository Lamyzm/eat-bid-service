import { describe, expect, test } from 'bun:test';

import { detailAuction } from './__fixtures__/detail';
import { readItems } from './load-same-day';

describe('같은 날 공고 품목 읽기', () => {
  test('품목이 있으면 품목을, 없으면 eaT 공고명을, 읽지 못하면 비워 둔다', async () => {
    const withItem = detailAuction({ auctionId: '1' });
    const withoutItem = { ...detailAuction({ auctionId: '2' }), classification: null };
    const items = await readItems(['1', '2', '3'], async ({ auctionId }) => {
      if (auctionId === '1') return { kind: 'auction', response: withItem };
      if (auctionId === '2') return { kind: 'auction', response: withoutItem };
      throw new Error('읽기 실패');
    });
    expect(items.get('1')).toBe('축산');
    expect(items.get('2')).toBe('12월 축산물 구매');
    expect(items.get('3')).toBeNull();
  });
});
