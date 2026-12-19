import { describe, expect, it } from 'bun:test';

import { opensOnlyAccount, passMissing } from './pass-door';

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

describe('이용권 문 판정', () => {
  it('이용권이 없거나 끝난 고객은 내 계정만 연다', () => {
    expect(
      opensOnlyAccount(customer, {
        kind: 'readiness',
        response: { businesses: [], pass: { state: 'none' } }
      })
    ).toBe(true);
    expect(
      opensOnlyAccount(customer, {
        kind: 'readiness',
        response: { businesses: [], pass: { state: 'ended', expiresOn: '2026-12-01' } }
      })
    ).toBe(true);
  });

  it('이용 중인 고객은 모든 화면을 연다', () => {
    expect(
      opensOnlyAccount(customer, {
        kind: 'readiness',
        response: {
          businesses: [],
          pass: { state: 'active', expiresOn: '2027-03-31', endingSoon: false }
        }
      })
    ).toBe(false);
  });

  it('운영자는 이용권과 상관없이 연다', () => {
    expect(
      opensOnlyAccount(operator, {
        kind: 'readiness',
        response: { businesses: [], pass: { state: 'none' } }
      })
    ).toBe(false);
  });

  it('준비 상태를 못 읽었으면 닫지 않는다', () => {
    expect(opensOnlyAccount(customer, { kind: 'unread' })).toBe(false);
  });
});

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
