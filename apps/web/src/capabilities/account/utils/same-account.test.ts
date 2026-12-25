import { expect, test } from 'bun:test';

import type { CurrentSessionV1Response } from '@/api/account';

import { isSameAccount } from './same-account';

function active(principalId: string, workspaceId: string) {
  return { state: 'active', principalId, workspace: { workspaceId } } as CurrentSessionV1Response;
}

test('사람과 작업 공간이 모두 같아야 같은 계정이다', () => {
  expect(isSameAccount(active('1', '11'), active('1', '11'))).toBe(true);
  expect(isSameAccount(active('1', '11'), active('2', '11'))).toBe(false);
  expect(isSameAccount(active('1', '11'), active('1', '12'))).toBe(false);
  expect(isSameAccount(undefined, active('1', '11'))).toBe(false);
});
