/** @module 책임: layout이 읽은 세션과 지금 세션이 같은 계정인지 정한다. 다르면 layout이 함께 읽은 개인 자료를 쓰지 않는다(ADR 0032 §9). */
import type { CurrentSessionV1Response } from '@/api/account';

export function isSameAccount(
  left: CurrentSessionV1Response | undefined,
  right: CurrentSessionV1Response | undefined
): boolean {
  return (
    left?.state === 'active' &&
    right?.state === 'active' &&
    left.principalId === right.principalId &&
    left.workspace.workspaceId === right.workspace.workspaceId
  );
}
