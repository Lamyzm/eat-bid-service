import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { Temporal } from '@eatbid/domain';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { customerRow } from '@/app/(admin)/admin/customers/__fixtures__/customers';

/** 기간 계산은 pass-form 시험이 본다. 여기서는 몇 번 보내는지와 저장하지 못했을 때 무엇을 어디에 말하는지만 본다. */
let sent = 0;
let failing = true;
const real = await import('@/api/operator');
mock.module('@/api/operator', () => ({
  ...real,
  extendAccountPass: async () => {
    sent += 1;
    if (failing) throw new Error('저장 실패');
    return { kind: 'saved' };
  }
}));
const navigation = await import('next/navigation');
mock.module('next/navigation', () => ({
  ...navigation,
  useRouter: () => ({ refresh: () => undefined })
}));

const { ExpiryCell } = await import('./expiry-cell');

afterEach(cleanup);
beforeEach(() => {
  sent = 0;
  failing = true;
});

/** 더블클릭이다. 두 누름 사이에 화면이 다시 그려지지 않아, 진행 중 표시만으로는 둘째 누름이 막히지 않는다. */
const pressTwice = (button: HTMLElement) =>
  act(async () => {
    button.click();
    button.click();
  });

function show() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <ExpiryCell
        target={customerRow()}
        endsAt='2027-01-11T15:00:00Z'
        name='이나래'
        headingId='customer-title'
        now={Temporal.Instant.from('2026-12-30T00:00:00Z')}
        today={Temporal.PlainDate.from('2026-12-30')}
      />
    </QueryClientProvider>
  );
}

describe('만료일 칸의 연장', () => {
  test('더블클릭해도 한 번만 연장한다', async () => {
    failing = false;
    const screen = show();
    await pressTwice(screen.getByRole('button', { name: /^3달 연장/u }));
    await waitFor(() => expect(sent).toBeGreaterThan(0));
    expect(sent).toBe(1);
  });
});

describe('만료일 칸의 다른 기간', () => {
  test('연장을 더블클릭해도 한 번만 보낸다', async () => {
    const user = userEvent.setup();
    const screen = show();
    await user.click(screen.getByRole('button', { name: '다른 기간' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(screen.getByRole('radio', { name: '입금' }));
    await pressTwice(
      screen.getAllByRole('button', { name: '연장' }).find((button) => dialog.contains(button))!
    );
    await screen.findByRole('alert');
    expect(sent).toBe(1);
  });

  test('저장하지 못하면 고른 값을 둔 채 창 안에서 말하고, 다시 시도해 저장되면 닫는다', async () => {
    const user = userEvent.setup();
    const screen = show();
    await user.click(screen.getByRole('button', { name: '다른 기간' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(screen.getByRole('radio', { name: '3달' }));
    await user.click(screen.getByRole('radio', { name: '입금' }));
    await user.click(
      screen.getAllByRole('button', { name: '연장' }).find((button) => dialog.contains(button))!
    );

    await waitFor(() =>
      expect(screen.getByRole('alert').textContent?.trim()).toBe('연장하지 못했어요')
    );
    expect(dialog.contains(screen.getByRole('alert'))).toBe(true);
    expect(screen.getByRole('radio', { name: '입금' }).getAttribute('aria-checked')).toBe('true');

    failing = false;
    await user.click(screen.getByRole('button', { name: '다시 시도' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(sent).toBe(2);
  });
});
