import { describe, expect, test } from 'bun:test';
import { Temporal } from '@eatbid/domain';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { OperatorFirmDeclineChange } from '@/api/operator';

import { DeclinePanel } from './decline-panel';

/** 쓰기 왕복은 보지 않는다. 지금 값과 사유 칸 열림에 따라 머리 단추·사유 줄·폼이 어떻게 갈리는지만 본다. */
const today = Temporal.PlainDate.from('2026-12-12');

function show(changes: readonly OperatorFirmDeclineChange[]) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <DeclinePanel supplierPartyId='1' changes={changes} today={today} />
    </QueryClientProvider>
  );
}

describe('업체 영업 안 함 판', () => {
  test('꺼져 있으면 머리에 켜기만 서고, 켜기를 누르면 머리 단추 대신 사유 폼이 열린다', async () => {
    const user = userEvent.setup();
    const screen = show([]);
    expect(screen.getByRole('heading').textContent).toBe('영업 안 함꺼짐');
    expect(screen.queryByRole('button', { name: '영업 안 함 끄기' })).toBeNull();

    await user.click(screen.getByRole('button', { name: '영업 안 함 켜기' }));

    expect(screen.queryByRole('button', { name: '영업 안 함 켜기' })).toBeNull();
    expect(screen.getByRole('form', { name: '영업 안 함 켜기' })).toBeTruthy();
    expect(screen.getByLabelText('사유')).toBeTruthy();
  });

  test('사유 폼을 그대로 두고 닫으면 폼이 사라지고 초점이 다시 선 켜기 단추로 간다', async () => {
    const user = userEvent.setup();
    const screen = show([]);
    await user.click(screen.getByRole('button', { name: '영업 안 함 켜기' }));

    await user.click(screen.getByRole('button', { name: '그대로 두기' }));

    expect(screen.queryByRole('form', { name: '영업 안 함 켜기' })).toBeNull();
    const head = screen.getByRole('button', { name: '영업 안 함 켜기' });
    await waitFor(() => expect(document.activeElement).toBe(head));
  });

  test('켜져 있으면 머리에 끄기가 서고 사유와 켠 때를 한 줄로 쓰며, 사유 폼은 없다', () => {
    const screen = show([
      { declined: true, reason: '거래처가 정해져 있다고 하심', changedAt: '2026-12-10T05:20:00Z' },
      { declined: false, changedAt: '2026-12-01T00:00:00Z' }
    ] as unknown as readonly OperatorFirmDeclineChange[]);
    expect(screen.getByRole('heading').textContent).toBe('영업 안 함켜짐');
    expect(screen.getByRole('button', { name: '영업 안 함 끄기' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: '영업 안 함 켜기' })).toBeNull();
    expect(screen.getByText('거래처가 정해져 있다고 하심')).toBeTruthy();
    expect(screen.getByText(/부터$/u)).toBeTruthy();
    expect(screen.queryByRole('form')).toBeNull();
    expect(screen.getByRole('button', { name: '바꾼 기록 2건' })).toBeTruthy();
  });
});
