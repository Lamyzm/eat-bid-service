import { beforeEach, describe, expect, mock, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { PropsWithChildren } from 'react';

import { callFirm, callListResponse } from '@/app/(admin)/admin/firms/__fixtures__/calls';

import { presentCallList } from '../utils/present-call-list';

const real = await import('@/api/operator-calls');
const list = (all: readonly string[]) =>
  callListResponse({ firms: all.map((id) => callFirm(id, { listed: null })) });
/** 저장할 때마다 서버에서 새로 읽는 목록이다. */
let latest: readonly string[] = [];
let sent: (readonly string[])[] = [];
let answer: (kind: 'saved' | 'list-changed') => void = () => {};
mock.module('@/api/operator-calls', () => ({
  ...real,
  readOperatorCallList: async () => ({ kind: 'list', response: list(latest) }),
  setOperatorCallListOrder: (ids: readonly string[]) => {
    sent.push(ids);
    return new Promise((resolve) => {
      answer = (kind) => resolve({ kind });
    });
  }
}));

const { useCallOrder } = await import('./use-call-order');

const listOf = (...all: string[]) => presentCallList(list(all));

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
  latest = ['1', '2', '3'];
});

/** 보낸 차례에 답하고 그 답이 그려지기를 기다린다. */
async function reply(kind: 'saved' | 'list-changed', count: number) {
  await waitFor(() => expect(sent).toHaveLength(count));
  await act(async () => answer(kind));
}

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
    await reply('saved', 1);
    expect(sent).toEqual([['2', '1', '3']]);
    await waitFor(() => expect(result.current.ordering).toBe(false));
  });

  test('옮기는 사이 다른 담당자가 담고 뺀 업체에 맞춰 저장한다', async () => {
    const { result } = show('1', '2', '3');
    act(() => result.current.start());
    act(() => void result.current.move('1', 'down'));
    latest = ['1', '3', '4'];
    act(() => result.current.save());
    await reply('saved', 1);
    expect(sent).toEqual([['1', '3', '4']]);
  });

  test('보내는 사이에 목록이 또 바뀌면 한 번 더 맞춰 보내고, 그래도 안 되면 옮긴 차례를 남긴다', async () => {
    const { result, shown } = show('1', '2', '3');
    act(() => result.current.start());
    act(() => void result.current.move('1', 'down'));
    act(() => result.current.save());
    await waitFor(() => expect(sent).toHaveLength(1));
    latest = ['1', '2', '3', '4'];
    await reply('list-changed', 1);
    await reply('list-changed', 2);
    expect(sent).toEqual([
      ['2', '1', '3'],
      ['2', '1', '3', '4']
    ]);
    await waitFor(() => expect(result.current.saving).toBe(false));
    expect(result.current.ordering).toBe(true);
    expect(shown()).toEqual(['2', '1', '3']);
  });

  test('차례를 바꾸지 않고 저장하면 보내지 않고 끝낸다', () => {
    const { result } = show('1', '2');
    act(() => result.current.start());
    act(() => result.current.save());
    expect(sent).toEqual([]);
    expect(result.current.ordering).toBe(false);
  });
});
