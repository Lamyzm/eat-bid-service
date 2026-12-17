import { describe, expect, it } from 'bun:test';

import { workspaceGateDecision } from './session-gate';

const account = { displayName: '김이름', maskedEmail: 'k***@example.com' } as const;
const workspace = { workspaceId: '1', name: '내 워크스페이스', role: 'owner' } as const;
const active = {
  kind: 'session',
  response: { state: 'active', account, principalId: '7', workspace, operator: false }
} as const;
const OPEN = { requested: '/results', onlyAccount: false } as const;

describe('업무 route 세션 게이트 판정', () => {
  it('미로그인은 로그인 화면으로 보낸다', () => {
    expect(
      workspaceGateDecision({ kind: 'session', response: { state: 'unauthenticated' } }, OPEN)
    ).toEqual({ kind: 'login' });
  });

  it('초기화 미완료는 로그인이 아니라 내 계정 시작하기로 보낸다', () => {
    // 재로그인은 초기화를 대신하지 못한다. 로그인으로 보내면 고칠 수 없는 로그인을 반복한다.
    expect(
      workspaceGateDecision(
        { kind: 'session', response: { state: 'uninitialized', account } },
        OPEN
      )
    ).toEqual({ kind: 'setup' });
  });

  it('초기화 미완료라도 내 계정 주소 자체는 통과시켜 자기 자신으로 돌려보내는 고리를 만들지 않는다', () => {
    const uninitialized = {
      kind: 'session',
      response: { state: 'uninitialized', account }
    } as const;
    expect(
      workspaceGateDecision(uninitialized, {
        requested: '/account?next=%2Fwork',
        onlyAccount: false
      })
    ).toEqual({ kind: 'allow' });
    // 내 계정 아래 다른 탭은 계정이 있어야 읽으므로 시작하기로 보낸다.
    expect(
      workspaceGateDecision(uninitialized, { requested: '/account/reports', onlyAccount: false })
    ).toEqual({ kind: 'setup' });
  });

  it('활성 세션만 업무 화면을 통과시킨다', () => {
    expect(workspaceGateDecision(active, OPEN)).toEqual({ kind: 'allow' });
  });

  it('이용권 없는 계정은 업무 화면 대신 내 계정으로 보내고 내 계정 탭들은 연다', () => {
    expect(workspaceGateDecision(active, { requested: '/results', onlyAccount: true })).toEqual({
      kind: 'account'
    });
    expect(workspaceGateDecision(active, { requested: '/account', onlyAccount: true })).toEqual({
      kind: 'allow'
    });
    expect(
      workspaceGateDecision(active, { requested: '/account/contact', onlyAccount: true })
    ).toEqual({ kind: 'allow' });
    // 앞만 같은 다른 주소는 내 계정이 아니다.
    expect(workspaceGateDecision(active, { requested: '/accountx', onlyAccount: true })).toEqual({
      kind: 'account'
    });
  });

  it('인증 의존성이 없는 배포는 업무 화면을 열지 않고 진입 화면으로 보낸다', () => {
    expect(workspaceGateDecision({ kind: 'auth-unavailable' }, OPEN)).toEqual({ kind: 'login' });
  });
});
