import { beforeEach, describe, expect, mock, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { Table, TableBody } from '@/shared/ui/table';

/** 판 읽기는 여기서 증명하지 않는다. 읽기 상태와 판의 모양마다 사업장 아래 줄이 무엇을 말하는지만 본다. */
let state: unknown;
let retried = 0;
mock.module('../hooks/use-shared-customers', () => ({
  useSharedCustomers: () => state
}));

const { SharedCustomerRow } = await import('./shared-customer-row');

const counterpart = {
  customer: { workspaceId: '5', name: { kind: 'unnamed' }, standing: 'active' },
  registeredBusinessId: '51',
  businessNumber: '1248100998',
  label: '오뚜기축산',
  sharedCount: 41,
  ownAttemptCount: 212,
  counterpartAttemptCount: 60,
  ownBasis: 'bids',
  counterpartBasis: 'bids',
  lastSharedOn: '2026-12-08'
};
const business = {
  registeredBusinessId: '7',
  basis: 'bids',
  attemptCount: 212,
  counterpartCount: 3,
  counterparts: [counterpart],
  uncountableCount: 0,
  uncountableCounterparts: []
};
const window = { fromMonth: '2026-01', throughMonth: '2026-12' };

function ready(businesses: readonly unknown[]) {
  return { kind: 'ready', board: { window, businesses }, retry: () => (retried += 1) };
}

beforeEach(() => {
  retried = 0;
});

function renderRow() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <Table>
        <TableBody>
          <SharedCustomerRow
            workspaceId='42'
            registeredBusinessId='7'
            businessName='청솔푸드'
            businessTitle='청솔푸드'
            columnCount={5}
            today='2026-12-12'
          />
        </TableBody>
      </Table>
    </QueryClientProvider>
  );
}

describe('함께 넣은 고객 줄', () => {
  test('읽는 중에는 머리만 두고 기간을 붙이지 않는다', () => {
    state = { kind: 'reading' };
    const screen = renderRow();

    expect(screen.getByText('함께 넣은 고객').textContent).toBe('함께 넣은 고객');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('읽지 못하면 실패를 말하고 다시 읽기를 준다', async () => {
    const user = userEvent.setup();
    state = { kind: 'failed', retry: () => (retried += 1) };
    const screen = renderRow();

    expect(screen.getByRole('alert')).toBeTruthy();
    await user.click(screen.getByRole('button'));
    expect(retried).toBe(1);
  });

  test('판을 읽은 뒤 등록한 사업장이라 판에 없으면 실패처럼 다시 읽기를 준다', async () => {
    const user = userEvent.setup();
    state = ready([{ ...business, registeredBusinessId: '8' }]);
    const screen = renderRow();

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByText('함께 넣은 고객').textContent).toBe('함께 넣은 고객');
    await user.click(screen.getByRole('button'));
    expect(retried).toBe(1);
  });

  test('판이 있으면 머리에 기간과 이 사업장 투찰 수를 붙이고 상대마다 한 줄과 나머지 수를 둔다', () => {
    state = ready([business]);
    const screen = renderRow();

    expect(screen.getByText('함께 넣은 고객').textContent).toBe(
      '함께 넣은 고객 · 2026-01~2026-12 · 청솔푸드 투찰 212건'
    );
    expect(screen.getByRole('link', { name: '오뚜기축산' }).getAttribute('href')).toBe(
      '/admin/customers/5'
    );
    expect(screen.getByText('그 밖에 2곳')).toBeTruthy();
  });

  test('이 사업장을 셀 수 없으면 머리에 투찰 수 없이 지역을 정하는 길을 준다', () => {
    state = ready([{ ...business, basis: null, counterparts: [], counterpartCount: 0 }]);
    const screen = renderRow();

    expect(screen.getByText('함께 넣은 고객').textContent).toBe('함께 넣은 고객 · 2026-01~2026-12');
    expect(screen.getByRole('link', { name: '넣을 지역 정하기' })).toBeTruthy();
  });

  test('상대가 없으면 없다고 말하고 셀 수 없는 상대는 이름으로 보인다', () => {
    state = ready([
      {
        ...business,
        counterparts: [],
        counterpartCount: 0,
        uncountableCount: 2,
        uncountableCounterparts: [
          {
            registeredBusinessId: '61',
            customer: {
              workspaceId: '6',
              name: { kind: 'named', text: '한빛식자재' },
              standing: 'new'
            }
          }
        ]
      }
    ]);
    const screen = renderRow();

    expect(screen.getByText('함께 넣은 고객이 없어요')).toBeTruthy();
    expect(screen.getByText('그 밖에 1곳')).toBeTruthy();
  });
});
