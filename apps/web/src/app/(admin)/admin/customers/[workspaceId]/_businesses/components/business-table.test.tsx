import { describe, expect, mock, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { OperatorCustomerBusiness } from '@/api/operator';
import { doubleClickMs } from '@/shared/lib/use-click-guard';

/** 지역과 함께 넣은 고객은 읽지 않은 채로 둔다. 어느 줄이 펼쳐지고 접히는지만 본다. */
const navigation = await import('next/navigation');
mock.module('next/navigation', () => ({
  ...navigation,
  useRouter: () => ({ refresh: () => undefined })
}));
const api = await import('@/api/operator');
const { revokeCustomerBusiness } = api.operatorQueries;
mock.module('@/api/operator', () => ({
  ...api,
  operatorQueries: {
    ...api.operatorQueries,
    revokeCustomerBusiness: (...target: [workspaceId: string, businessId: string]) => ({
      ...revokeCustomerBusiness(...target),
      mutationFn: async () => undefined
    })
  }
}));

const { BusinessTable } = await import('./business-table');

function renderTable(count: number) {
  const businesses = Array.from({ length: count }, (_, index) => ({
    registeredBusinessId: `70${index}`,
    businessNumber: `900000000${index}`,
    label: `해들푸드 ${index + 1}`,
    registeredAt: '2026-12-28T05:02:00Z',
    monthBidCount: 7 + index,
    status: 'learned',
    sameNumberWorkspaceIds: []
  })) as unknown as OperatorCustomerBusiness[];
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { enabled: false } } })}
    >
      <BusinessTable workspaceId='42' businesses={businesses} asOf='2026-12-30T01:00:00Z' />
    </QueryClientProvider>
  );
}

describe('새 고객의 사업장 표', () => {
  test('한 번에 한 사업장만 펼치고 펼친 줄을 다시 누르면 접는다', async () => {
    const user = userEvent.setup();
    const screen = renderTable(3);
    const row = (number: number) =>
      screen.getByRole('button', { name: new RegExp(`^해들푸드 ${number}`, 'u') });
    expect(row(1).getAttribute('aria-expanded')).toBe('true');

    await user.click(row(2));
    expect(row(1).getAttribute('aria-expanded')).toBe('false');
    expect(row(2).getAttribute('aria-expanded')).toBe('true');
    const panel = document.getElementById(row(2).getAttribute('aria-controls') ?? '');
    expect(panel?.textContent).toContain('등록일');

    await user.click(row(2));
    expect(row(2).getAttribute('aria-expanded')).toBe('false');
    expect(row(2).hasAttribute('aria-controls')).toBe(false);
  });

  test('줄을 덮는 단추는 누를 때 줄어들지 않아 어느 칸을 눌러도 펼쳐진다', () => {
    const screen = renderTable(4);
    // `pressable`은 누르는 동안 단추를 줄이고, 줄어든 단추는 덮개의 기준 상자가 되어 다른 칸의 누름을 놓친다.
    for (const row of screen.getAllByRole('button', { name: /^해들푸드/u })) {
      expect(row.classList.contains('pressable')).toBe(false);
    }
  });

  test('사업장을 삭제하면 표 위에서 알려, 다음 사업장이 펼쳐져도 알림이 밀려나지 않는다', async () => {
    const user = userEvent.setup();
    const screen = renderTable(2);
    await user.click(screen.getByRole('button', { name: '사업장 삭제, 해들푸드 1' }));
    await Bun.sleep(doubleClickMs);
    await user.click(screen.getByRole('button', { name: '삭제' }));

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    const notice = screen.getByText('900-00-00000 사업장을 삭제했어요');
    expect(document.activeElement).toBe(notice);
    expect(
      notice.compareDocumentPosition(screen.getByRole('table')) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  test('등록한 사업장이 없으면 표 대신 없다고 말한다', () => {
    const screen = renderTable(0);
    expect(screen.getByText('등록한 사업장이 없어요')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
  });
});
