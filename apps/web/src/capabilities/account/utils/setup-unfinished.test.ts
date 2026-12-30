import { describe, expect, test } from 'bun:test';

import type { MyReadinessV1Response } from '@/api/account';

import { isSetupUnfinished } from './setup-unfinished';

const PASS = { state: 'active', expiresOn: '2027-01-31', endingSoon: false } as const;
const connected = { businessId: '1', firstEatObservedAt: '2026-12-15T01:00:00Z' };
const waiting = { businessId: '2', firstEatObservedAt: null };

function readiness(input: Partial<MyReadinessV1Response>): MyReadinessV1Response {
  return { pass: PASS, businesses: [connected], ...input } as MyReadinessV1Response;
}

describe('계정 단추의 점', () => {
  test('이용권이 있고 모든 사업장이 연결됐으면 점이 없다', () => {
    expect(isSetupUnfinished(readiness({}))).toBe(false);
  });

  test('이용권이 없거나 끝났으면 점이 있다', () => {
    expect(isSetupUnfinished(readiness({ pass: { state: 'none' } }))).toBe(true);
    expect(
      isSetupUnfinished(readiness({ pass: { state: 'ended', expiresOn: '2026-12-01' } }))
    ).toBe(true);
  });

  test('사업장이 없거나 한 곳이라도 연결 전이면 점이 있다', () => {
    expect(isSetupUnfinished(readiness({ businesses: [] }))).toBe(true);
    expect(isSetupUnfinished(readiness({ businesses: [connected, waiting] }))).toBe(true);
  });
});
