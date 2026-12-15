/**
 * @module 책임: 세션 읽기에서 결과 화면의 개인 캐시 범위(계정·워크스페이스)를 꺼낸다. 세션을 못 읽었거나 활성이 아니면 null이다.
 */
import type { PrivateWorkspaceScope } from '@/api/account';
import type { CurrentSessionRead } from '@/api/account/server';

export function scopeOfSession(read: CurrentSessionRead): PrivateWorkspaceScope | null {
  if (read.kind !== 'session' || read.response.state !== 'active') return null;
  return {
    principalId: read.response.principalId,
    workspaceId: read.response.workspace.workspaceId
  };
}
