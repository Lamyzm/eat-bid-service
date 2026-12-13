import { beforeEach, describe, expect, mock, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/** 서버 왕복은 여기서 증명하지 않는다. 같은 번호 칸이 무엇을 보이고 빼기를 어떻게 한 번 더 묻는지만 본다. */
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

const { SameNumberCell } = await import('./same-number-cell');

beforeEach(() => {
  revoked = [];
  refreshed = 0;
});

function renderCell(sameNumberWorkspaceIds: readonly string[]) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <h2 id='business-heading' tabIndex={-1}>
        사업장
      </h2>
      <SameNumberCell
        workspaceId='42'
        registeredBusinessId='7'
        businessLabel='청솔푸드'
        headingId='business-heading'
        sameNumberWorkspaceIds={sameNumberWorkspaceIds}
      />
    </QueryClientProvider>
  );
}

describe('같은 사업자번호 칸', () => {
  test('같은 번호 고객이 없으면 아무것도 그리지 않는다', () => {
    const screen = renderCell([]);

    expect(screen.queryByText('같은 사업자번호')).toBeNull();
  });

  test('같은 번호 고객마다 그 고객 화면으로 가는 링크를 둔다', () => {
    const screen = renderCell(['8', '9']);

    expect(screen.getByText('같은 사업자번호')).toBeTruthy();
    expect(screen.getByRole('link', { name: '고객 8' }).getAttribute('href')).toBe(
      '/admin/customers/8'
    );
    expect(screen.getByRole('link', { name: '고객 9' })).toBeTruthy();
  });

  test('빼기를 누르면 그대로 두기에 초점이 가고 Escape로 물러서면 처음 단추로 돌아온다', async () => {
    const user = userEvent.setup();
    const screen = renderCell(['8']);

    await user.click(screen.getByRole('button', { name: '이 고객에서 빼기 — 청솔푸드' }));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: '그대로 두기' }));
    await user.keyboard('{Escape}');
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: '이 고객에서 빼기 — 청솔푸드' })
    );
    expect(revoked).toEqual([]);
  });

  test('빼기 확인을 누르면 사업장을 빼고 표 제목으로 초점을 보낸 뒤 화면을 새로 읽는다', async () => {
    const user = userEvent.setup();
    const screen = renderCell(['8']);

    await user.click(screen.getByRole('button', { name: '이 고객에서 빼기 — 청솔푸드' }));
    await user.click(screen.getByRole('button', { name: '빼기 확인 — 청솔푸드' }));

    await waitFor(() => expect(refreshed).toBe(1));
    expect(revoked).toEqual([['42', '7']]);
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: '사업장' }));
    expect(
      (screen.getByRole('button', { name: '그대로 두기' }) as HTMLButtonElement).disabled
    ).toBe(true);
  });
});
