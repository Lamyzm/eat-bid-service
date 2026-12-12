import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { Temporal } from '@eatbid/domain';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { bulkExtendAccountPasses, OperatorCustomerSummary } from '@/api/operator';

type BulkExtendAccountPassCommand = Parameters<typeof bulkExtendAccountPasses>[0];

/** 서버 왕복은 여기서 증명하지 않는다. 폼 틀로 옮긴 띠가 고른 기간·사유를 보내고, 같은 묶음을 다시 보내면 같은 요청 id를 쓰는지만 본다. */
const real = await import('@/api/operator');
let sent: BulkExtendAccountPassCommand[] = [];
mock.module('@/api/operator', () => ({
  ...real,
  bulkExtendAccountPasses: async (command: BulkExtendAccountPassCommand) => {
    sent.push(command);
    throw new Error('보내지 못함');
  }
}));
const navigation = await import('next/navigation');
mock.module('next/navigation', () => ({
  ...navigation,
  useRouter: () => ({ refresh: () => {} })
}));

const { BulkBand } = await import('./bulk-band');

afterEach(cleanup);
beforeEach(() => {
  sent = [];
});

const customer = {
  workspaceId: '7',
  pass: { lastPass: null }
} as unknown as OperatorCustomerSummary;

function show() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <BulkBand
        selected={[customer]}
        nameOf={() => '청솔푸드'}
        today={Temporal.PlainDate.from('2026-12-12')}
        onDone={() => {}}
      />
    </QueryClientProvider>
  );
}

describe('일괄 연장 띠', () => {
  test('사유를 고르기 전에는 연장 단추가 꺼져 있고, 연장 단추는 폼을 보내는 단추다', () => {
    const screen = show();
    const submit = screen.getByRole('button', { name: '선택한 1곳 연장' });
    expect(submit.getAttribute('type')).toBe('submit');
    expect((submit as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole('button', { name: '선택 풀기' }).getAttribute('type')).toBe('button');
  });

  test('고른 기간·사유로 보내고, 같은 묶음을 다시 보내면 같은 요청 id를 쓴다', async () => {
    const user = userEvent.setup();
    const screen = show();

    await user.click(screen.getByRole('combobox', { name: '사유' }));
    await user.click(await screen.findByRole('option', { name: '입금' }));
    const submit = screen.getByRole('button', { name: '선택한 1곳 연장' });
    await waitFor(() => expect((submit as HTMLButtonElement).disabled).toBe(false));

    await user.click(submit);
    await waitFor(() => expect(sent.length).toBe(1));
    expect(sent[0]).toMatchObject({ workspaceIds: ['7'], months: 3, reason: 'payment' });

    await waitFor(() => expect((submit as HTMLButtonElement).disabled).toBe(false));
    await user.click(submit);
    await waitFor(() => expect(sent.length).toBe(2));
    expect(sent[1]?.requestId).toBe(sent[0]?.requestId);
  });
});
