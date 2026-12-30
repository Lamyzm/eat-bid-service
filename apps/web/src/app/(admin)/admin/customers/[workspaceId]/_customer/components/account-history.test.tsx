import { beforeEach, describe, expect, mock, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { accountPassAfter } from '@/app/(admin)/admin/customers/__fixtures__/customers';

/** 줄 글은 present-history 시험이 본다. 여기서는 취소를 누른 뒤 초점과 거절 글이 어디에 남는지만 본다. */
let answer: () => Promise<unknown>;
let canceled: unknown[] = [];
const real = await import('@/api/operator');
mock.module('@/api/operator', () => ({
  ...real,
  cancelAccountPass: async (workspaceId: string, command: unknown) => {
    canceled.push([workspaceId, command]);
    return answer();
  }
}));
const navigation = await import('next/navigation');
mock.module('next/navigation', () => ({
  ...navigation,
  useRouter: () => ({ refresh: () => undefined })
}));

const { AccountHistory } = await import('./account-history');

const extended = accountPassAfter();
const afterCancel = { ...extended, passes: [], events: [] };

beforeEach(() => {
  canceled = [];
  answer = async () => ({ kind: 'saved', accountPass: afterCancel });
});

/** 계정 쪽 기록은 비어 있는 채로 이미 읽었다. */
function renderHistory() {
  const client = new QueryClient({ defaultOptions: { queries: { enabled: false } } });
  client.setQueryData(
    real.operatorQueries.customerChanges('42').queryKey,
    // 이 화면이 보는 칸만 채운다.
    { kind: 'found', response: { items: [] } } as never
  );
  const history = (board: typeof extended) => (
    <QueryClientProvider client={client}>
      <AccountHistory workspaceId='42' board={board} slotChanges={[]} businesses={[]} />
    </QueryClientProvider>
  );
  const screen = render(history(extended));
  return { screen, show: (board: typeof extended) => screen.rerender(history(board)) };
}

describe('이력에서 이용권 취소', () => {
  test('취소해서 단추가 사라지면 초점을 이력 제목으로 보낸다', async () => {
    const user = userEvent.setup();
    const { screen, show } = renderHistory();
    await user.click(screen.getByRole('button', { name: '취소, 연장 · 3달 · 입금' }));
    await waitFor(() => expect(canceled).toEqual([['42', { accountPassId: '71' }]]));

    await act(async () => show(afterCancel));
    expect(screen.queryByRole('button', { name: /^취소/u })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: '이용권과 칸 이력' }));
  });

  test('서버가 거절하면 누른 줄에서 까닭을 말하고 단추를 남긴다', async () => {
    answer = async () => ({ kind: 'rejected', rejection: { reason: 'expiry-before-start' } });
    const user = userEvent.setup();
    const { screen } = renderHistory();
    const button = screen.getByRole('button', { name: /^취소, 연장/u });
    await user.click(button);

    const alert = await screen.findByRole('alert');
    expect(alert.closest('li')).toBe(button.closest('li'));
  });
});
