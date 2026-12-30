import { describe, expect, test } from 'bun:test';

import { inquiryRoute } from './inquiry-route';

const failed = { kind: 'failed', retry: () => undefined } as const;
const pending = { kind: 'pending' } as const;
const none = { kind: 'ready', value: null } as const;
const phone = { kind: 'ready', value: '010-0000-5678' } as const;

describe('이용권을 묻는 길', () => {
  test('문의 번호가 있으면 전화를 받고, 없으면 남긴 번호로 걸거나 번호를 남겨 달라고 한다', () => {
    const route = (
      inquiryPhone: typeof phone | typeof none,
      contactPhone: typeof phone | typeof none
    ) => inquiryRoute({ inquiryPhone, contactPhone, canWrite: true });
    expect([route(phone, none), route(phone, phone)]).toEqual(['call-us', 'call-us']);
    expect([route(none, phone), route(none, none)]).toEqual(['we-call', 'leave-number']);
  });

  test('어느 번호든 아직 모르면 전화 이야기를 하지 않는다', () => {
    for (const unknown of [failed, pending]) {
      expect(
        inquiryRoute({ inquiryPhone: unknown, contactPhone: none, canWrite: true })
      ).toBeNull();
      expect(
        inquiryRoute({ inquiryPhone: none, contactPhone: unknown, canWrite: true })
      ).toBeNull();
    }
  });

  test('번호를 적을 수 없는 사람에게는 번호를 남겨 달라고 하지 않는다', () => {
    expect(inquiryRoute({ inquiryPhone: none, contactPhone: none, canWrite: false })).toBeNull();
  });
});
