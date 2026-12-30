import { beforeEach, describe, expect, mock, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/** 서버 왕복은 여기서 증명하지 않는다. 빼기를 어떻게 한 번 더 묻고 초점을 어디로 보내는지만 본다. */
let revoked: string[][] = [];
let refreshed = 0;
const real = await import('@/api/operator');
mock.module('@/api/operator', () => ({
  ...real,
  revokeOperatorCustomerBusiness: async (workspaceId: string, businessId: string) => {
    revoked.push([workspaceId, businessId]);
  }
}));
const navigation = await import('next/navigation');
mock.module('next/navigation', () => ({
  ...navigation,
  useRouter: () => ({
    refresh: () => {
      refreshed += 1;
    }
  })
}));

const { RevokeBusiness } = await import('./revoke-business');

beforeEach(() => {
  revoked = [];
  refreshed = 0;
});

function renderRevoke() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <h2 id='business-title' tabIndex={-1}>
        사업장
      </h2>
      <RevokeBusiness
        workspaceId='42'
        registeredBusinessId='7'
        businessLabel='해들푸드'
        headingId='business-title'
      />
    </QueryClientProvider>
  );
}

describe('사업장 빼기', () => {
  test('누르면 그대로 두기에 초점이 가고 Escape로 물러서면 처음 단추로 돌아온다', async () => {
    const user = userEvent.setup();
    const screen = renderRevoke();

    await user.click(screen.getByRole('button', { name: '사업장 빼기, 해들푸드' }));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: '그대로 두기' }));
    await user.keyboard('{Escape}');
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: '사업장 빼기, 해들푸드' })
    );
    expect(revoked).toEqual([]);
  });

  test('빼기 확인을 누르면 사업장을 빼고 사업장 제목으로 초점을 보낸 뒤 화면을 새로 읽는다', async () => {
    const user = userEvent.setup();
    const screen = renderRevoke();

    await user.click(screen.getByRole('button', { name: '사업장 빼기, 해들푸드' }));
    await user.click(screen.getByRole('button', { name: '빼기 확인, 해들푸드' }));

    await waitFor(() => expect(refreshed).toBe(1));
    expect(revoked).toEqual([['42', '7']]);
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: '사업장' }));
    expect(
      (screen.getByRole('button', { name: '그대로 두기' }) as HTMLButtonElement).disabled
    ).toBe(true);
  });
});
