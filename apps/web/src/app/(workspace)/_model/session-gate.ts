/** @module 책임: 업무 route가 세션 조회 결과와 이용권 문 하나로 통과·로그인·내 계정(시작하기)·내 계정(이용권 없음) 중 무엇을 해야 하는지 판정한다. */
import type { Route } from 'next';

import type { CurrentSessionRead } from '@/api/account/server';
import { isCurrentRoute } from '@/routing/current-route';

/**
 * 판정을 화면에서 떼어 놓는 이유는 두 가지다. `redirect`가 섞이면 이 규칙을 검사하려고 RSC 렌더를
 * 세워야 하고, 상태가 늘 때 화면이 조용히 한 갈래를 빠뜨린다. 갈래 이름은 사용자가 할 일이 다른
 * 만큼만 나눈다.
 */
export type WorkspaceGateDecision =
  | { readonly kind: 'allow' }
  | { readonly kind: 'login' }
  | { readonly kind: 'setup' }
  | { readonly kind: 'account' };

const ALLOW: WorkspaceGateDecision = { kind: 'allow' };
const LOGIN: WorkspaceGateDecision = { kind: 'login' };
const SETUP: WorkspaceGateDecision = { kind: 'setup' };
const ACCOUNT: WorkspaceGateDecision = { kind: 'account' };

const ACCOUNT_ROUTE: Route = '/account';

/** 게이트가 받은 요청 경로(query 포함)에서 주소 부분만 남긴다. 헤더가 없으면 주소를 모른다. */
function pathnameOf(requested: string | null): string | null {
  if (requested === null) return null;
  const query = requested.indexOf('?');
  return query === -1 ? requested : requested.slice(0, query);
}

export interface WorkspaceGateInput {
  /** proxy가 실어 보낸 요청 경로다. layout은 자기 URL을 받지 못한다. */
  readonly requested: string | null;
  /** 이용권이 없어 `내 계정`만 여는 계정인가(ADR 0089 사용자 결정 F). 판정은 `opensOnlyAccount`가 한다. */
  readonly onlyAccount: boolean;
}

/**
 * 인증 의존성이 없는 배포를 통과로 보지 않는다. 통과시키면 업무 화면이 열린 뒤 모든 조회가 503으로
 * 깨지고, 사용자는 무엇을 해야 하는지 알 수 없다. 진입 화면은 그 사실을 말할 수 있다(ADR 0032 §5).
 *
 * 초기화 미완료를 로그인으로 보내지 않는 이유는 재로그인이 초기화를 대신하지 못하기 때문이다. 그
 * 사용자는 이미 로그인해 있고 할 일은 내 계정 화면의 명시적 시작 command 하나다(ADR 0032 §2·§8). 내 계정도 이 묶음 안에 있으므로 그 주소
 * 자체는 통과시킨다 — 막으면 자기 자신으로 돌려보내는 고리가 된다. 내 계정 아래 다른 탭은 계정이 있어야 읽으므로 시작하기로 보낸다.
 *
 * 이용권이 없는 계정은 내 계정 탭들만 연다(ADR 0089 사용자 결정 F, 사장님 2026-12-18). 그 밖의 주소는 돌아갈 곳 없이 내 계정으로 보낸다 —
 * 이용권이 열리기 전에는 돌아가도 같은 문이다.
 */
export function workspaceGateDecision(
  read: CurrentSessionRead,
  { requested, onlyAccount }: WorkspaceGateInput
): WorkspaceGateDecision {
  if (read.kind === 'auth-unavailable') return LOGIN;
  const pathname = pathnameOf(requested);
  switch (read.response.state) {
    case 'unauthenticated':
      return LOGIN;
    case 'uninitialized':
      return pathname === ACCOUNT_ROUTE ? ALLOW : SETUP;
    case 'active':
      return onlyAccount && !isCurrentRoute(pathname, ACCOUNT_ROUTE) ? ACCOUNT : ALLOW;
  }
}
