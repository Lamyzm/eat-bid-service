import { describe, expect, test } from 'bun:test';

import { viewedId } from './viewed-firm';

describe('좁은 창에서 값을 보이는 사업장(viewed-firm)', () => {
  test('고른 사업장의 번호이고, 모르거나 등록한 사업장이 없으면 null이다', () => {
    const firm = { businessId: '301', shortName: '예시푸드' } as never;
    expect(viewedId({ kind: 'firm', firms: [firm], firm, choose: () => {} })).toBe('301');
    expect(viewedId({ kind: 'failed', retry: () => {} })).toBeNull();
    expect(viewedId({ kind: 'pending' })).toBeNull();
    expect(viewedId({ kind: 'none' })).toBeNull();
  });
});
