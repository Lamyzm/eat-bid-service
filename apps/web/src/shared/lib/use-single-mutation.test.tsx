import { describe, expect, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { PropsWithChildren } from 'react';

import { useSingleMutation } from './use-single-mutation';

/** 답을 시험이 정한 때에 준다. 보낸 값은 부른 차례대로 쌓인다. */
function show(onSuccess: () => Promise<void> = async () => {}) {
  const client = new QueryClient();
  const sent: string[] = [];
  let settle: { resolve: () => void; reject: () => void } | undefined;
  const { result } = renderHook(
    () =>
      useSingleMutation({
        mutationFn: (value: string) => {
          sent.push(value);
          return new Promise<void>((resolve, reject) => {
            settle = { resolve, reject: () => reject(new Error('보내지 못함')) };
          });
        },
        onSuccess
      }),
    {
      wrapper: ({ children }: PropsWithChildren) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      )
    }
  );
  return { result, sent, answer: (kind: 'resolve' | 'reject') => act(async () => settle![kind]()) };
}

describe('한 번에 하나만 보내는 저장', () => {
  test('화면이 다시 그려지기 전에 이어서 부른 둘째 호출은 보내지 않는다', async () => {
    const { result, sent } = show();
    act(() => {
      result.current.mutate('첫째');
      result.current.mutate('둘째');
    });
    await waitFor(() => expect(result.current.isPending).toBe(true));
    act(() => result.current.mutate('셋째'));
    expect(sent).toEqual(['첫째']);
  });

  test('저장한 뒤 할 일이 끝날 때까지 막고, 끝나면 다시 보낸다', async () => {
    let finish = () => {};
    const after = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const { result, sent, answer } = show(() => after);
    act(() => result.current.mutate('첫째'));
    await waitFor(() => expect(sent).toEqual(['첫째']));
    await answer('resolve');
    act(() => result.current.mutate('다시 읽는 중'));
    expect(sent).toEqual(['첫째']);

    await act(async () => finish());
    act(() => result.current.mutate('다음'));
    await waitFor(() => expect(sent).toEqual(['첫째', '다음']));
  });

  test('보내지 못했으면 다시 보낼 수 있다', async () => {
    const { result, sent, answer } = show();
    act(() => result.current.mutate('첫째'));
    await waitFor(() => expect(sent).toEqual(['첫째']));
    await answer('reject');
    await waitFor(() => expect(result.current.isError).toBe(true));
    act(() => result.current.mutate('다시'));
    await waitFor(() => expect(sent).toEqual(['첫째', '다시']));
  });

  test('보내는 중에 지우라고 해도 진행 중인 채로 남아, 눌리는 단추의 저장이 말없이 버려지지 않는다', async () => {
    const { result, sent, answer } = show();
    act(() => result.current.mutate('첫째'));
    await waitFor(() => expect(result.current.isPending).toBe(true));
    act(() => result.current.reset());
    await act(async () => new Promise((resolve) => setTimeout(resolve, 5)));
    expect(result.current.isPending).toBe(true);

    await answer('reject');
    await waitFor(() => expect(result.current.isError).toBe(true));
    act(() => result.current.reset());
    await waitFor(() => expect(result.current.isError).toBe(false));
    act(() => result.current.mutate('다시'));
    await waitFor(() => expect(sent).toEqual(['첫째', '다시']));
  });

  test('저장한 뒤 할 일이 실패해도 다시 보낼 수 있다', async () => {
    const { result, sent, answer } = show(() => Promise.reject(new Error('다시 읽지 못함')));
    act(() => result.current.mutate('첫째'));
    await waitFor(() => expect(sent).toEqual(['첫째']));
    await answer('resolve');
    await waitFor(() => expect(result.current.isError).toBe(true));
    act(() => result.current.mutate('다시'));
    await waitFor(() => expect(sent).toEqual(['첫째', '다시']));
  });
});
