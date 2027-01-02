import { describe, expect, test } from 'bun:test';

import { RULE, firm, firmListResponse } from '@/app/(admin)/admin/firms/__fixtures__/firms';
import { reasonsOf } from './set-aside';

describe('빼는 까닭', () => {
  test('정하지 않은 기준의 까닭은 켜고 끌 수 없다', () => {
    const all = reasonsOf(firmListResponse());
    expect(all).toContain('excluded-area');
    expect(all).toContain('few-recommendable');
    const rule = { ...RULE, excludedAreaCodeValueIds: [], recommendableShareBelow: null };
    expect(reasonsOf(firmListResponse({ rule }))).toEqual([
      'customer',
      'declined',
      'inactive',
      'occupied-seat'
    ]);
    expect(reasonsOf(firmListResponse({ rule: null }))).toEqual(['customer', 'declined']);
  });

  test('추천이 나오는 공고를 아직 세지 않았거나 옛 서버의 응답이면 그 까닭을 내지 않는다', () => {
    const { recommendableBids: _, ...before } = firm('1');
    for (const counted of [firm('1', { recommendableBids: null }), before]) {
      expect(reasonsOf(firmListResponse({ firms: [counted] }))).not.toContain('few-recommendable');
    }
  });
});
