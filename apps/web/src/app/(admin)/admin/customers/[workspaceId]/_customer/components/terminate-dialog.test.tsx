import { beforeEach, describe, expect, mock, test } from 'bun:test';
import { Temporal } from '@eatbid/domain';
import { render, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { AccountPass } from '@/api/operator';

/** 서버 왕복은 여기서 증명하지 않는다. 창이 어떤 값일 때 단추를 켜고 무엇을 보내는지만 본다. */
let sent: unknown[] = [];
mock.module('@/app/(admin)/admin/customers/_hooks/use-pass-command', () => ({
  usePassCommand: () => ({
    isPending: false,
    data: undefined,
    reset: () => undefined,
    mutate: (input: unknown) => {
      sent.push(input);
    }
  })
}));

const { TerminateDialog } = await import('./terminate-dialog');

const now = Temporal.Instant.from('2026-12-12T03:00:00Z');
const today = Temporal.PlainDate.from('2026-12-12');
const live = [
  {
    accountPassId: '1',
    startsAt: '2026-11-30T15:00:00Z',
    endsAt: '2027-06-30T15:00:00Z',
    reason: 'payment',
    canceledAt: null,
    cancelableUntil: null
  }
] as unknown as AccountPass[];

beforeEach(() => {
  sent = [];
});

async function openDialog() {
  const user = userEvent.setup();
  const screen = render(
    <TerminateDialog
      workspaceId='42'
      name='청솔푸드'
      loginEmails={[]}
      live={live}
      now={now}
      today={today}
    />
  );
  await user.click(screen.getByRole('button', { name: '해지' }));
  await waitFor(() => screen.getByRole('dialog'));
  return { user, screen };
}

function submitButton(screen: ReturnType<typeof render>) {
  return screen.getByRole('button', { name: /해지$/ }) as HTMLButtonElement;
}

describe('이용권 해지 확인 창', () => {
  test('아무것도 고르지 않으면 단추가 꺼져 있고 고객 번호 칸에서 Enter를 눌러도 보내지 않는다', async () => {
    const { user, screen } = await openDialog();

    expect(submitButton(screen).disabled).toBe(true);
    await user.type(screen.getByLabelText('확인하려면 고객 번호를 적어 주세요'), '42{Enter}');
    expect(sent).toEqual([]);
  });

  test('기타 사유는 메모를 적어야 단추가 켜진다', async () => {
    const { user, screen } = await openDialog();

    await user.click(screen.getByRole('radio', { name: '즉시 해지' }));
    await user.click(screen.getByRole('radio', { name: '기타' }));
    await user.type(screen.getByLabelText('확인하려면 고객 번호를 적어 주세요'), '42');
    expect(screen.getByLabelText('메모 (필수)')).toBeTruthy();
    expect(submitButton(screen).disabled).toBe(true);

    await user.type(screen.getByLabelText('메모 (필수)'), '고객 요청');
    expect(submitButton(screen).disabled).toBe(false);
  });

  test('고객 번호가 다르면 단추가 꺼진 채다', async () => {
    const { user, screen } = await openDialog();

    await user.click(screen.getByRole('radio', { name: '즉시 해지' }));
    await user.click(screen.getByRole('radio', { name: '환불' }));
    await user.type(screen.getByLabelText('확인하려면 고객 번호를 적어 주세요'), '43');
    expect(submitButton(screen).disabled).toBe(true);
  });

  test('조건을 다 채워도 고객 번호 칸의 Enter로는 해지가 나가지 않고 단추를 눌러야 한다', async () => {
    const { user, screen } = await openDialog();

    await user.click(screen.getByRole('radio', { name: /1달 뒤/ }));
    await user.click(screen.getByRole('radio', { name: '정정' }));
    await user.type(screen.getByLabelText('확인하려면 고객 번호를 적어 주세요'), '42{Enter}');
    expect(submitButton(screen).hasAttribute('disabled')).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(sent).toEqual([]);
  });

  test('조건을 다 채우면 고른 해지일·사유·메모와 적은 고객 번호를 보낸다', async () => {
    const { user, screen } = await openDialog();

    await user.click(screen.getByRole('radio', { name: /1달 뒤/ }));
    await user.click(screen.getByRole('radio', { name: '정정' }));
    await user.type(screen.getByLabelText('메모 (선택)'), '  잘못 연장  ');
    await user.type(screen.getByLabelText('확인하려면 고객 번호를 적어 주세요'), ' 42 ');
    const button = submitButton(screen);
    expect(button.textContent).toContain('만료일');
    await user.click(button);

    await waitFor(() => expect(sent.length).toBe(1));
    expect(sent[0]).toEqual({
      confirmWorkspaceId: '42',
      point: { kind: 'months', months: 1 },
      reason: 'correction',
      memo: '잘못 연장'
    });
  });
});
