import { beforeEach, describe, expect, mock, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/** 서버 왕복은 여기서 증명하지 않는다. 무엇을 골라야 켤 수 있고 어떤 명령을 보내며 실패를 어디에 말하는지만 본다. */
let sent: unknown[] = [];
let answer: () => Promise<unknown>;
const saved = async () => ({ kind: 'saved', accountPass: {} });
const real = await import('@/api/operator');
mock.module('@/api/operator', () => ({
  ...real,
  grantAccountPass: async (workspaceId: string, command: unknown) => {
    sent.push([workspaceId, command]);
    return answer();
  }
}));
const navigation = await import('next/navigation');
mock.module('next/navigation', () => ({
  ...navigation,
  useRouter: () => ({ refresh: () => undefined })
}));

const { EnableForm } = await import('./enable-form');

beforeEach(() => {
  sent = [];
  answer = saved;
});

function renderForm(slots: number | null = null, used = 3) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <EnableForm
        workspaceId='42'
        used={used}
        slots={slots}
        headingId='customer-title'
        asOf='2026-12-30T01:00:00Z'
      />
    </QueryClientProvider>
  );
}

const slotsInput = (screen: ReturnType<typeof render>) =>
  screen.getByLabelText('사업장 칸') as HTMLInputElement;

describe('계정 켜기 폼', () => {
  test('기간은 3달, 칸 수는 등록한 사업장 수에서 시작하고 사유를 골라야 켤 수 있다', async () => {
    const user = userEvent.setup();
    const screen = renderForm();
    const submit = screen.getByRole('button', { name: '계정 켜기' }) as HTMLButtonElement;
    expect(screen.getByText('2027-03-29')).toBeTruthy();
    expect(slotsInput(screen).value).toBe('3');
    expect(submit.disabled).toBe(true);

    await user.click(screen.getByRole('radio', { name: '입금' }));
    expect(submit.disabled).toBe(false);
  });

  test('이용 기간과 사유, 칸 수, 다듬은 입금자를 한 번에 보낸다', async () => {
    const user = userEvent.setup();
    const screen = renderForm();
    await user.click(screen.getByRole('radio', { name: '1달' }));
    await user.click(screen.getByRole('radio', { name: '시범' }));
    await user.click(screen.getByRole('button', { name: '사업장 칸 늘리기' }));
    expect(screen.getByText('등록 3곳 · 빈 칸 1')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: '입금자, 메모 쓰기' }));
    await user.type(screen.getByLabelText('입금자'), '  홍길동 ');
    await user.click(screen.getByRole('button', { name: '계정 켜기' }));

    await waitFor(() =>
      expect(sent).toEqual([
        [
          '42',
          {
            length: { kind: 'months', months: 1 },
            reason: 'pilot',
            payerName: '홍길동',
            businessSlots: 4
          }
        ]
      ])
    );
  });

  test('계정 켜기를 더블클릭해도 한 번만 보낸다', async () => {
    const user = userEvent.setup();
    const screen = renderForm();
    await user.click(screen.getByRole('radio', { name: '입금' }));
    const submit = screen.getByRole('button', { name: '계정 켜기' });
    await act(async () => {
      submit.click();
      submit.click();
    });
    await waitFor(() => expect(sent.length).toBeGreaterThan(0));
    expect(sent.length).toBe(1);
  });

  test('전에 정한 칸 수가 있으면 그 수에서, 등록한 사업장이 없으면 한 칸에서 시작한다', () => {
    const before = renderForm(4);
    expect(slotsInput(before).value).toBe('4');
    before.unmount();
    expect(slotsInput(renderForm(null, 0)).value).toBe('1');
  });

  test('직접을 고르고 날을 고르기 전이거나 칸 수를 비우면 켤 수 없다', async () => {
    const user = userEvent.setup();
    const screen = renderForm();
    const submit = screen.getByRole('button', { name: '계정 켜기' }) as HTMLButtonElement;
    await user.click(screen.getByRole('radio', { name: '무료' }));
    await user.click(screen.getByRole('radio', { name: '직접' }));
    expect(submit.disabled).toBe(true);

    await user.click(screen.getByRole('radio', { name: '6달' }));
    expect(submit.disabled).toBe(false);
    await user.type(slotsInput(screen), '{Backspace}');
    expect(submit.disabled).toBe(true);
  });

  test('보내지 못하면 고른 것을 남긴 채 다시 시도를 준다', async () => {
    answer = () => Promise.reject(new Error('저장 실패'));
    const user = userEvent.setup();
    const screen = renderForm();
    await user.click(screen.getByRole('radio', { name: '입금' }));
    await user.click(screen.getByRole('button', { name: '계정 켜기' }));

    const retry = await screen.findByRole('button', { name: '다시 시도' });
    expect(screen.getByText('계정을 켜지 못했어요').getAttribute('role')).toBe('alert');
    answer = saved;
    await user.click(retry);
    await waitFor(() => expect(sent.length).toBe(2));
    expect(sent[1]).toEqual(sent[0]);
  });

  test('서버가 거절하면 그 까닭을 폼 안에서 말한다', async () => {
    answer = async () => ({ kind: 'rejected', rejection: { reason: 'expiry-before-start' } });
    const user = userEvent.setup();
    const screen = renderForm();
    await user.click(screen.getByRole('radio', { name: '입금' }));
    await user.click(screen.getByRole('button', { name: '계정 켜기' }));

    await waitFor(() =>
      expect(screen.getByText('만료일이 시작일보다 앞이에요').getAttribute('role')).toBe('alert')
    );
  });
});
