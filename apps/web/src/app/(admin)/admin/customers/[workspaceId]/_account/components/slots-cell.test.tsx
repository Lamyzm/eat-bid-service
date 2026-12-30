import { beforeEach, describe, expect, mock, test } from 'bun:test';
import { Temporal } from '@eatbid/domain';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { OperatorCustomerBusiness } from '@/api/operator';

/** 서버 왕복은 여기서 증명하지 않는다. 어떤 칸 수를 보내고 실패를 어디에 말하는지만 본다. */
let sent: number[] = [];
let failing = false;
const real = await import('@/api/operator');
mock.module('@/api/operator', () => ({
  ...real,
  setOperatorBusinessSlots: async (_workspaceId: string, slots: number) => {
    sent.push(slots);
    if (failing) throw new Error('저장 실패');
  }
}));
const navigation = await import('next/navigation');
mock.module('next/navigation', () => ({
  ...navigation,
  useRouter: () => ({ refresh: () => undefined })
}));

const { SlotsCell } = await import('./slots-cell');

const businesses = Array.from({ length: 3 }, (_, index) => ({
  registeredBusinessId: `70${index}`,
  businessNumber: `111223333${index}`,
  label: `해들푸드 ${index + 1}`,
  registeredAt: '2026-12-28T05:02:00Z'
})) as unknown as OperatorCustomerBusiness[];

beforeEach(() => {
  sent = [];
  failing = false;
});

function renderCell(slots: number | null) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <SlotsCell
        read={{
          workspaceId: '42',
          asOf: '2026-12-30T01:00:00Z',
          slots,
          activeBusinessCount: 3,
          changes: []
        }}
        businesses={businesses}
        today={Temporal.PlainDate.from('2026-12-30')}
      />
    </QueryClientProvider>
  );
}

describe('띠의 사업장 칸', () => {
  test('칸 수를 넘으면 넘은 사업장과 등록 시각을 말하고 등록한 수만큼 한 번에 늘린다', async () => {
    const user = userEvent.setup();
    const screen = renderCell(2);
    expect(screen.getByText('1곳 초과')).toBeTruthy();
    expect(screen.getByText(/해들푸드 3/u).textContent).toBe('해들푸드 3 · 12-28 14:02 등록');

    await user.click(screen.getByRole('button', { name: '칸 늘리기, 2곳에서 3곳으로' }));
    await waitFor(() => expect(sent).toEqual([3]));
  });

  test('칸 늘리기를 더블클릭해도 한 번만 보낸다', async () => {
    const screen = renderCell(2);
    const widen = screen.getByRole('button', { name: '칸 늘리기, 2곳에서 3곳으로' });
    await act(async () => {
      widen.click();
      widen.click();
    });
    await waitFor(() => expect(sent.length).toBeGreaterThan(0));
    expect(sent).toEqual([3]);
  });

  test('칸이 남았거나 칸 수를 정하지 않았으면 칸 늘리기를 두지 않는다', () => {
    for (const slots of [5, null]) {
      const screen = renderCell(slots);
      expect(screen.queryByRole('button', { name: /^칸 늘리기/u })).toBeNull();
      screen.unmount();
    }
  });
});

describe('사업장 칸 수 창', () => {
  test('정한 적이 없으면 등록한 수에서 시작해 그대로 저장할 수 있다', async () => {
    const user = userEvent.setup();
    const screen = renderCell(null);
    await user.click(screen.getByRole('button', { name: '칸 수 정하기' }));

    expect(screen.getByText('등록 3곳 · 빈 칸 없음')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: '저장' }));
    await waitFor(() => expect(sent).toEqual([3]));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  test('지금 칸 수 그대로면 저장이 꺼져 있고, 줄이면 넘는 곳 수를 먼저 말한다', async () => {
    const user = userEvent.setup();
    const screen = renderCell(3);
    await user.click(screen.getByRole('button', { name: '칸 수 바꾸기' }));
    const save = () => screen.getByRole('button', { name: '저장' }) as HTMLButtonElement;
    expect(save().disabled).toBe(true);

    await user.click(screen.getByRole('button', { name: '사업장 칸 줄이기' }));
    expect(screen.getByText('등록 3곳 · 1곳 초과')).toBeTruthy();
    expect(save().disabled).toBe(false);
  });

  test('저장하지 못하면 창 안에서 말하고 고른 수를 그대로 둔 채 다시 시도하게 한다', async () => {
    failing = true;
    const user = userEvent.setup();
    const screen = renderCell(3);
    await user.click(screen.getByRole('button', { name: '칸 수 바꾸기' }));
    await user.click(screen.getByRole('button', { name: '사업장 칸 늘리기' }));
    await user.click(screen.getByRole('button', { name: '저장' }));

    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('저장하지 못했어요'));
    expect(screen.getByText('등록 3곳 · 빈 칸 1')).toBeTruthy();
    expect(screen.getByRole('button', { name: '다시 시도' })).toBeTruthy();
  });
});
