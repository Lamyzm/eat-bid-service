import { describe, expect, test } from 'bun:test';

import { callPhone } from './call-phone';

const startedAt = '2026-12-30T06:00:00Z';
const openCall = { callId: '9', principalId: '1', startedAt };
const phoneAt = (updatedAt: string) => ({
  phoneNumber: '042-000-0100',
  source: null,
  confirmedOn: null,
  updatedAt
});

describe('이 통화로 건 번호', () => {
  test('통화를 시작하기 전부터 적혀 있으면 건 번호다', () => {
    const firm = { phone: phoneAt('2026-12-30T05:59:59.120Z'), openCall };
    expect(callPhone({ firm, calls: [] }, '9')).toBe('dialled');
  });

  test('통화를 시작한 뒤에 바뀌었으면 건 번호가 아니다', () => {
    const firm = { phone: phoneAt('2026-12-30T06:00:00.500Z'), openCall };
    expect(callPhone({ firm, calls: [] }, '9')).toBe('replaced');
  });

  test('결과를 남기지 않고 나온 통화는 그 통화를 시작한 때로 견준다', () => {
    const firm = { phone: phoneAt('2026-12-30T07:00:00Z'), openCall: null };
    expect(callPhone({ firm, calls: [{ callId: '9', startedAt }] }, '9')).toBe('replaced');
  });

  test('번호가 없으면 없다고 한다', () => {
    expect(callPhone({ firm: { phone: null, openCall }, calls: [] }, '9')).toBe('none');
  });
});
