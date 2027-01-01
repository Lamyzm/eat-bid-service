import { describe, expect, test } from 'bun:test';
import { createLoader } from 'nuqs/server';

import { buildSeatRoute } from '@/routing/admin';

import { seatSearchParsers } from './seat-search';

const load = createLoader(seatSearchParsers);

describe('자리 화면 주소', () => {
  test('만든 주소를 그대로 읽는다', () => {
    const query = (route: string) => new URL(route, 'https://example.test').searchParams;
    expect(load(query(buildSeatRoute({ workspaceId: '12' })))).toEqual({
      customer: '12',
      area: null
    });
    expect(load(query(buildSeatRoute({ workspaceId: '12', areaCodeValueId: '915653' })))).toEqual({
      customer: '12',
      area: '915653'
    });
  });

  test('번호 꼴이 아니면 고르지 않은 것과 같다', () => {
    expect(load(new URLSearchParams('customer=012&area=김해시'))).toEqual({
      customer: null,
      area: null
    });
  });
});
