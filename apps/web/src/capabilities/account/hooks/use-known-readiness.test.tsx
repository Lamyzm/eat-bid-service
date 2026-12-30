import { describe, expect, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';

import { accountQueries, type MyReadinessV1Response } from '@/api/account';

import { useKnownReadiness } from './use-known-readiness';

const scope = { principalId: '1', workspaceId: '2' };
const none: MyReadinessV1Response = { businesses: [], pass: { state: 'none' } };
const active: MyReadinessV1Response = {
  businesses: [],
  pass: { state: 'active', expiresOn: '2027-01-31', endingSoon: false }
};

function setup() {
  const client = new QueryClient();
  const wrapper = ({ children }: { readonly children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, ...renderHook(() => useKnownReadiness(scope, none), { wrapper }) };
}

describe('묻지 않고 아는 준비 상태', () => {
  test('서버의 첫 답으로 시작하고 조회 항목을 만들지 않는다', () => {
    const { client, result } = setup();
    expect(result.current).toEqual(none);
    expect(client.getQueryCache().getAll()).toHaveLength(0);
  });

  test('다시 읽은 답을 따르고, 캐시가 비워져도 마지막 답을 지킨다', () => {
    const { client, result } = setup();
    act(() => void client.setQueryData(accountQueries.readiness(scope).queryKey, active));
    expect(result.current).toEqual(active);
    act(() => client.clear());
    expect(result.current).toEqual(active);
  });
});
