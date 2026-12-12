import { describe, expect, test } from 'bun:test';
import { Temporal } from '@eatbid/domain';
import { render, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { AccountPassCommandResult } from '@/api/operator';

import type { PassFormCommand } from '../utils/present-pass';
import { PassForm } from './pass-form';

/** 서버 왕복은 판(pass-board)이 맡는다. 폼이 어떤 값일 때 단추를 켜고 무엇을 넘기는지만 본다. */
const now = Temporal.Instant.from('2026-12-12T03:00:00Z');
const today = Temporal.PlainDate.from('2026-12-12');

function renderForm(overrides: Partial<Parameters<typeof PassForm>[0]> = {}): {
  sent: PassFormCommand[];
  screen: ReturnType<typeof render>;
} {
  const sent: PassFormCommand[] = [];
  const screen = render(
    <PassForm
      mode='grant'
      now={now}
      today={today}
      liveEndsAt={null}
      initial={{ months: null, reason: null, payerName: null }}
      pending={false}
      result={undefined}
      onSubmit={(command) => sent.push(command)}
      {...overrides}
    />
  );
  return { sent, screen };
}

function submitButton(screen: ReturnType<typeof render>) {
  return screen.getByRole('button', { name: /이용권 발급|연장/ }) as HTMLButtonElement;
}

describe('이용권 발급·연장 폼', () => {
  test('기간과 사유를 고르기 전에는 단추가 동사만 말하고 꺼져 있다', () => {
    const { screen } = renderForm();

    expect(submitButton(screen).textContent).toBe('이용권 발급');
    expect(submitButton(screen).disabled).toBe(true);
  });

  test('발급은 오늘부터 센 기간과 새 만료일을 단추가 말하고 입금자·메모는 다듬어 넘긴다', async () => {
    const user = userEvent.setup();
    const { screen, sent } = renderForm();

    await user.click(screen.getByRole('radio', { name: /^1달/ }));
    expect(submitButton(screen).disabled).toBe(true);
    await user.click(screen.getByRole('radio', { name: '입금' }));
    expect(submitButton(screen).textContent).toBe('1달 이용권 발급 · 만료일 2027-01-11');
    await user.type(screen.getByLabelText('입금자 (선택)'), '  김청솔 ');
    await user.click(submitButton(screen));

    await waitFor(() => expect(sent.length).toBe(1));
    expect(sent[0]).toEqual({
      length: { kind: 'months', months: 1 },
      reason: 'payment',
      payerName: '김청솔'
    });
  });

  test('연장은 지난번 기간·사유가 골라진 채 살아 있는 끝부터 잇는다', () => {
    const { screen } = renderForm({
      mode: 'extend',
      liveEndsAt: '2027-01-31T15:00:00Z',
      initial: { months: 3, reason: 'pilot', payerName: '김청솔' }
    });

    expect(submitButton(screen).textContent).toBe('3달 연장 · 만료일 2027-04-30');
    expect(submitButton(screen).disabled).toBe(false);
    expect((screen.getByLabelText('입금자 (선택)') as HTMLInputElement).value).toBe('김청솔');
  });

  test('직접을 고르고 날을 고르기 전에는 단추가 꺼져 있다', async () => {
    const user = userEvent.setup();
    const { screen } = renderForm({ initial: { months: null, reason: 'free', payerName: null } });

    await user.click(screen.getByRole('radio', { name: '직접' }));
    expect(submitButton(screen).textContent).toBe('이용권 발급');
    expect(submitButton(screen).disabled).toBe(true);
  });

  test('막힌 폼은 다 골라져 있어도 단추가 꺼져 있다', () => {
    const { screen } = renderForm({
      disabled: true,
      initial: { months: 1, reason: 'payment', payerName: null }
    });

    expect(submitButton(screen).disabled).toBe(true);
  });

  test('거절되면 그 이유를 단추 옆 알림으로 말한다', () => {
    const result = {
      kind: 'rejected',
      rejection: { reason: 'expiry-before-start' }
    } as unknown as AccountPassCommandResult;
    const { screen } = renderForm({ result });

    expect(screen.getByRole('alert').textContent).toBe('만료일이 시작일보다 앞이에요');
  });

  test('사유를 고르지 않았거나 막힌 폼이면 입금자 칸에서 Enter를 눌러도 넘기지 않는다', async () => {
    const user = userEvent.setup();
    const unchosen = renderForm({ initial: { months: 1, reason: null, payerName: null } });
    await user.type(unchosen.screen.getByLabelText('입금자 (선택)'), '김청솔{Enter}');
    unchosen.screen.unmount();

    const blocked = renderForm({
      disabled: true,
      initial: { months: 1, reason: 'payment', payerName: null }
    });
    blocked.screen.getByLabelText('입금자 (선택)').focus();
    await user.keyboard('{Enter}');

    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(unchosen.sent).toEqual([]);
    expect(blocked.sent).toEqual([]);
  });
});
