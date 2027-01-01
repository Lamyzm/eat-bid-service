import { beforeEach, describe, expect, mock, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { PropsWithChildren } from 'react';

import { callFirm, callListResponse } from '@/app/(admin)/admin/firms/__fixtures__/calls';

import { presentCallList } from '../utils/present-call-list';

const real = await import('@/api/operator-calls');
let sent: (readonly string[])[] = [];
let answer: () => void = () => {};
mock.module('@/api/operator-calls', () => ({
  ...real,
  setOperatorCallListOrder: (ids: readonly string[]) => {
    sent.push(ids);
    return new Promise((resolve) => {
      answer = () => resolve({ kind: 'saved' });
    });
  }
}));

const { useCallOrder } = await import('./use-call-order');

const listOf = (...all: string[]) =>
  presentCallList(callListResponse({ firms: all.map((id) => callFirm(id, { listed: null })) }));

function show(...all: string[]) {
  const client = new QueryClient();
  const hook = renderHook(({ firms }) => useCallOrder(firms), {
    initialProps: { firms: listOf(...all) },
    wrapper: ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    )
  });
  return { ...hook, shown: () => hook.result.current.firms.map(({ id }) => id) };
}

beforeEach(() => {
  sent = [];
});

describe('전화할 차례 바꾸기', () => {
  test('옮기는 사이 다른 담당자가 뺀 업체도 저장할 때까지 그 자리에 있다', () => {
    const { result, rerender, shown } = show('1', '2', '3');
    act(() => result.current.start());
    act(() => void result.current.move('1', 'down'));
    rerender({ firms: listOf('1', '3') });
    expect(shown()).toEqual(['2', '1', '3']);

    act(() => result.current.cancel());
    expect(shown()).toEqual(['1', '3']);
  });

  test('저장하는 사이에는 더 옮기지 못한다', async () => {
    const { result, shown } = show('1', '2', '3');
    act(() => result.current.start());
    act(() => void result.current.move('1', 'down'));
    act(() => result.current.save());
    await waitFor(() => expect(result.current.saving).toBe(true));

    expect(result.current.canMove('1', 'down')).toBe(false);
    act(() => expect(result.current.move('1', 'down')).toBeNull());
    expect(shown()).toEqual(['2', '1', '3']);
    await act(async () => answer());
    expect(sent).toEqual([['2', '1', '3']]);
    await waitFor(() => expect(result.current.ordering).toBe(false));
  });

  test('차례를 바꾸지 않고 저장하면 보내지 않고 끝낸다', () => {
    const { result } = show('1', '2');
    act(() => result.current.start());
    act(() => result.current.save());
    expect(sent).toEqual([]);
    expect(result.current.ordering).toBe(false);
  });
});
