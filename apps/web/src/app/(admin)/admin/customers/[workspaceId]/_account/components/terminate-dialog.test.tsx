import { beforeEach, describe, expect, mock, test } from 'bun:test';
import { Temporal } from '@eatbid/domain';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/** 서버 왕복은 여기서 증명하지 않는다. 창이 어떤 값일 때 단추를 켜고 무엇을 보내는지만 본다. */
let sent: unknown[] = [];
let outcome: unknown;
const real = await import('@/api/operator');
mock.module('@/api/operator', () => ({
  ...real,
  terminateAccountPass: async (_workspaceId: string, command: unknown) => {
    sent.push(command);
    if (outcome === null) throw new Error('저장 실패');
    return outcome;
  }
}));
const navigation = await import('next/navigation');
mock.module('next/navigation', () => ({
  ...navigation,
  useRouter: () => ({ refresh: () => undefined })
}));

const { TerminateDialog } = await import('./terminate-dialog');

const today = Temporal.PlainDate.from('2026-12-12');

beforeEach(() => {
  sent = [];
  outcome = { kind: 'saved' };
});

async function openDialog(businessCount = 3) {
  const user = userEvent.setup();
  const screen = render(
    <QueryClientProvider client={new QueryClient()}>
      <TerminateDialog
        workspaceId='42'
        name='해들푸드'
        businessCount={businessCount}
        headingId='customer-title'
        today={today}
      />
    </QueryClientProvider>
  );
  await user.click(screen.getByRole('button', { name: '계정 끄기' }));
  await waitFor(() => screen.getByRole('dialog'));
  return { user, screen, confirm: screen.getByLabelText('고객 번호 42 입력') };
}

/** 창을 열면 바깥 단추는 가려지므로 `계정 끄기`는 창 안의 하나뿐이다. */
function submitButton(screen: ReturnType<typeof render>) {
  return screen.getByRole('button', { name: '계정 끄기' }) as HTMLButtonElement;
}

describe('계정 끄기 창', () => {
  test('사유를 고르지 않으면 단추가 꺼져 있고 고객 번호 칸에서 Enter를 눌러도 보내지 않는다', async () => {
    const { user, screen, confirm } = await openDialog();

    await user.type(confirm, '42{Enter}');
    expect(submitButton(screen).disabled).toBe(true);
    expect(sent).toEqual([]);
  });

  test('기타 사유는 메모를 적어야 단추가 켜진다', async () => {
    const { user, screen, confirm } = await openDialog();

    await user.click(screen.getByRole('radio', { name: '기타' }));
    await user.type(confirm, '42');
    expect(submitButton(screen).disabled).toBe(true);

    await user.type(screen.getByLabelText('메모 (필수)'), '고객 요청');
    expect(submitButton(screen).disabled).toBe(false);
  });

  test('고객 번호가 다르거나 날짜 고르기에서 날을 고르지 않았으면 단추가 꺼진 채다', async () => {
    const { user, screen, confirm } = await openDialog();

    await user.click(screen.getByRole('radio', { name: '환불' }));
    await user.type(confirm, '43');
    expect(submitButton(screen).disabled).toBe(true);

    await user.type(confirm, '{Backspace}2');
    expect(submitButton(screen).disabled).toBe(false);
    await user.click(screen.getByRole('radio', { name: '날짜 고르기' }));
    expect(submitButton(screen).disabled).toBe(true);
  });

  test('조건을 다 채워도 고객 번호 칸의 Enter로는 나가지 않고, 누르면 끄는 날·사유·메모와 고객 번호를 보내고 창을 닫는다', async () => {
    const { user, screen, confirm } = await openDialog();

    await user.click(screen.getByRole('radio', { name: '정정' }));
    await user.type(screen.getByLabelText('메모 (선택)'), '  잘못 켬  ');
    await user.type(confirm, ' 42 {Enter}');
    expect(submitButton(screen).disabled).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(sent).toEqual([]);

    await user.click(submitButton(screen));
    await waitFor(() => expect(sent.length).toBe(1));
    expect(sent[0]).toEqual({
      confirmWorkspaceId: '42',
      point: { kind: 'now' },
      reason: 'correction',
      memo: '잘못 켬'
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  test('서버가 거절하면 창을 닫지 않는다', async () => {
    outcome = { kind: 'rejected', rejection: { reason: 'no-active-pass' } };
    const { user, screen, confirm } = await openDialog();

    await user.click(screen.getByRole('radio', { name: '환불' }));
    await user.type(confirm, '42');
    await user.click(submitButton(screen));

    await waitFor(() => expect(sent.length).toBe(1));
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  test('저장하지 못하면 창을 닫지 않고 창 안에서 말한다', async () => {
    outcome = null;
    const { user, screen, confirm } = await openDialog();

    await user.click(screen.getByRole('radio', { name: '환불' }));
    await user.type(confirm, '42');
    await user.click(submitButton(screen));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('계정을 끄지 못했어요. 다시 눌러 주세요.');
    expect(screen.getByRole('dialog').contains(alert)).toBe(true);
    expect(submitButton(screen).disabled).toBe(false);
  });

  test('값이 끊기는 사업장 수를 보이고, 날을 고르면 그다음 날부터라고 말한다', async () => {
    const { user, screen } = await openDialog();
    expect(screen.getByText('3곳에서 0곳으로')).toBeTruthy();
    expect(screen.getByText('값을 받는 사업장')).toBeTruthy();

    await user.click(screen.getByRole('radio', { name: '날짜 고르기' }));
    await user.click(screen.getByRole('button', { name: /20일/u }));
    expect(screen.getByText('값을 받는 사업장 · 12-21부터')).toBeTruthy();
  });

  test('등록한 사업장이 없으면 값을 받는 사업장 줄을 두지 않는다', async () => {
    const { screen } = await openDialog(0);

    expect(screen.queryByText('값을 받는 사업장')).toBeNull();
  });
});
