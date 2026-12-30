/** @module 책임: 세션 읽기의 꼴과, 그 답에서 개인 캐시 범위(계정·워크스페이스)를 꺼내는 규칙을 가진다. 활성이 아닌 세션에는 범위가 없다. */
import type { CurrentSessionV1Response } from '@eatbid/contracts/api/v1/session';

import type { PrivateWorkspaceScope } from './queries';

/** 서버가 요청 쿠키로 읽은 세션이다. 인증 의존성이 없는 배포는 예외가 아니라 화면이 말해야 하는 상태다. */
export type CurrentSessionRead =
  | { readonly kind: 'session'; readonly response: CurrentSessionV1Response }
  | { readonly kind: 'auth-unavailable' };

export function scopeOfSession(read: CurrentSessionRead): PrivateWorkspaceScope | null {
  if (read.kind !== 'session' || read.response.state !== 'active') return null;
  return {
    principalId: read.response.principalId,
    workspaceId: read.response.workspace.workspaceId
  };
}
