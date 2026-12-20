import { describe, expect, it } from 'bun:test';

import { passMissing } from './pass-door';

const account = { displayName: null, maskedEmail: 'k***@example.com' } as const;
const workspace = { workspaceId: '1', name: '내 워크스페이스', role: 'owner' } as const;
const customer = {
  kind: 'session',
  response: { state: 'active', account, principalId: '7', workspace, operator: false }
} as const;
const operator = {
  kind: 'session',
  response: { state: 'active', account, principalId: '1', workspace, operator: true }
} as const;

describe('이용권 없음 한 줄 판정(#1150)', () => {
  it('운영자도 자기 계정에 이용권이 없으면 한 줄을 받는다', () => {
    expect(
      passMissing(operator, {
        kind: 'readiness',
        response: { businesses: [], pass: { state: 'none' } }
      })
    ).toBe(true);
  });

  it('이용 중이거나 준비 상태를 못 읽었으면 한 줄을 두지 않는다', () => {
    expect(
      passMissing(customer, {
        kind: 'readiness',
        response: {
          businesses: [],
          pass: { state: 'active', expiresOn: '2027-03-31', endingSoon: false }
        }
      })
    ).toBe(false);
    expect(passMissing(customer, { kind: 'unread' })).toBe(false);
  });
});
