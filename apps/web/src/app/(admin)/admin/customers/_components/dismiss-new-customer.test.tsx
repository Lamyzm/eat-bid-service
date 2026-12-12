import { beforeEach, describe, expect, mock, test } from 'bun:test';
import { Temporal } from '@eatbid/domain';
import { render, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/** 서버 왕복은 여기서 증명하지 않는다. 명령의 상태에 따라 이 자리가 무엇을 보이고 초점을 어디로 보내는지만 본다. */
let mutation: { isPending: boolean; data: unknown; mutate: () => void };
let sent = 0;
let dismissedCallback: ((at: string) => void) | undefined;
mock.module('../_hooks/use-dismiss-new-customer', () => ({
  useDismissNewCustomer: (_id: string, options: { onDismissed?: (at: string) => void }) => {
    dismissedCallback = options.onDismissed;
    return mutation;
  }
}));

const { DismissNewCustomer } = await import('./dismiss-new-customer');

const today = Temporal.PlainDate.from('2026-12-12');

beforeEach(() => {
  sent = 0;
  dismissedCallback = undefined;
  mutation = {
    isPending: false,
    data: undefined,
    mutate: () => {
      sent += 1;
    }
  };
});

function renderDismiss(overrides: Partial<Parameters<typeof DismissNewCustomer>[0]> = {}) {
  return render(
    <DismissNewCustomer
      workspaceId='42'
      customerName='청솔푸드'
      dismissedAt={null}
      today={today}
      align='end'
      {...overrides}
    />
  );
}

describe('새 고객에서 빼기 자리', () => {
  test('이미 뺀 고객은 단추 대신 확인한 날을 보인다', () => {
    const screen = renderDismiss({ dismissedAt: '2026-12-10T03:00:00Z' });

    expect(screen.getByText('확인함 · 12-10')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  test('처음 단추를 누르면 그대로 두기에 초점이 가고 물러서면 처음 단추로 돌아온다', async () => {
    const user = userEvent.setup();
    const screen = renderDismiss();

    await user.click(screen.getByRole('button', { name: '청솔푸드 새 고객에서 빼기' }));
    const keep = screen.getByRole('button', { name: '그대로 두기' });
    expect(document.activeElement).toBe(keep);
    expect(screen.getByRole('group', { name: '청솔푸드' })).toBeTruthy();

    await user.click(keep);
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: '청솔푸드 새 고객에서 빼기' })
    );
    expect(sent).toBe(0);
  });

  test('확인 단계에서 Escape를 누르면 처음 단추로 물러선다', async () => {
    const user = userEvent.setup();
    const screen = renderDismiss();

    await user.click(screen.getByRole('button', { name: '청솔푸드 새 고객에서 빼기' }));
    await user.keyboard('{Escape}');
    expect(screen.getByRole('button', { name: '청솔푸드 새 고객에서 빼기' })).toBeTruthy();
  });

  test('빼기 확인을 누르면 명령을 보내고 답이 오면 결과 글로 초점을 옮긴다', async () => {
    const user = userEvent.setup();
    const screen = renderDismiss();

    await user.click(screen.getByRole('button', { name: '청솔푸드 새 고객에서 빼기' }));
    await user.click(screen.getByRole('button', { name: '빼기 확인 — 청솔푸드' }));
    expect(sent).toBe(1);

    mutation = {
      ...mutation,
      data: {
        kind: 'dismissed',
        response: { newCustomer: { state: 'dismissed', dismissedAt: '2026-12-12T01:00:00Z' } }
      }
    };
    screen.rerender(
      <DismissNewCustomer
        workspaceId='42'
        customerName='청솔푸드'
        dismissedAt={null}
        today={today}
        align='end'
      />
    );
    const told = screen.getByText('확인함 · 12-12');
    await waitFor(() => expect(document.activeElement).toBe(told));
  });

  test('그 사이 새 고객이 아니게 되었으면 이미 빠졌다고 말한다', () => {
    mutation = { ...mutation, data: { kind: 'not-new' } };
    const screen = renderDismiss();

    expect(screen.getByText('이미 새 고객에서 빠졌어요')).toBeTruthy();
  });

  test('뺀 뒤 이 자리가 사라져 초점을 잃으면 남는 제목으로 초점을 보낸다', async () => {
    const heading = document.createElement('h2');
    heading.id = 'customers-heading';
    document.body.append(heading);
    const screen = renderDismiss({ fallbackFocusId: 'customers-heading' });

    dismissedCallback?.('2026-12-12T01:00:00Z');
    screen.unmount();

    await waitFor(() => expect(document.activeElement).toBe(heading));
    expect(heading.getAttribute('tabindex')).toBe('-1');
    heading.remove();
  });

  test('빼지 않고 사라지면 제목으로 초점을 끌어가지 않는다', async () => {
    const heading = document.createElement('h2');
    heading.id = 'customers-heading';
    document.body.append(heading);
    const screen = renderDismiss({ fallbackFocusId: 'customers-heading' });

    screen.unmount();
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(document.activeElement).not.toBe(heading);
    heading.remove();
  });
});
