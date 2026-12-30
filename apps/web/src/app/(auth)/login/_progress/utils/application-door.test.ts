import { describe, expect, test } from 'bun:test';

import type { MyReadinessRead } from '@/api/account/server';

import { applicationDoor } from './application-door';

type Session = Parameters<typeof applicationDoor>[0];

const ACTIVE = {
  state: 'active',
  account: { maskedEmail: 'da***@example.com', displayName: '예시' }
} as unknown as Session;

function readiness(pass: string, businesses: number): MyReadinessRead {
  return {
    kind: 'readiness',
    response: { pass: { state: pass }, businesses: Array.from({ length: businesses }, () => ({})) }
  } as unknown as MyReadinessRead;
}

describe('이용 신청 상태 화면에 설 사람', () => {
  test('사업장을 등록했고 이용권이 아직 없는 사람만 기다리는 중이다', () => {
    expect(applicationDoor(ACTIVE, readiness('none', 1))).toEqual({
      kind: 'waiting',
      email: 'da***@example.com'
    });
  });

  test('사업장이 없으면 신청한 적이 없으니 내 계정으로 간다', () => {
    expect(applicationDoor(ACTIVE, readiness('none', 0))).toEqual({
      kind: 'elsewhere',
      route: '/account'
    });
  });

  test.each(['active', 'ended'])('이용권이 %s이면 신청이 끝난 사람이라 홈으로 간다', (pass) => {
    expect(applicationDoor(ACTIVE, readiness(pass, 1))).toEqual({
      kind: 'elsewhere',
      route: '/home'
    });
  });

  test('준비 상태를 읽지 못했으면 신청을 받았다고 말하지 않는다', () => {
    expect(applicationDoor(ACTIVE, { kind: 'unread' } as MyReadinessRead).kind).toBe('elsewhere');
    expect(applicationDoor(ACTIVE, null).kind).toBe('elsewhere');
  });

  test('로그인하지 않았으면 로그인 화면으로, 계정이 아직 없으면 내 계정으로 간다', () => {
    expect(applicationDoor({ state: 'unauthenticated' }, null)).toEqual({
      kind: 'elsewhere',
      route: '/login'
    });
    expect(
      applicationDoor(
        { state: 'uninitialized', account: { maskedEmail: null } } as unknown as Session,
        null
      )
    ).toEqual({ kind: 'elsewhere', route: '/account' });
  });
});
