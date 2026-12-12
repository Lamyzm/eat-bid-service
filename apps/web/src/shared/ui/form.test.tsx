import { afterEach, describe, expect, test } from 'bun:test';
import { cleanup, render, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { useAppForm } from './form';

afterEach(cleanup);

const NEED_NAME = '이름을 적어 주세요';

/** 칸 하나와 이웃 단추 하나를 둔 폼이다. 칸이 비면 제출 때 오류가 난다. */
function NameForm() {
  const form = useAppForm({ defaultValues: { name: '' }, onSubmit: () => {} });
  return (
    <form.AppForm>
      <form.FormFrame aria-label='이름'>
        <form.AppField
          name='name'
          validators={{ onSubmit: ({ value }) => (value.trim() === '' ? NEED_NAME : undefined) }}
        >
          {(field) => <field.TextField label='이름' />}
        </form.AppField>
        <form.SubmitButton>저장</form.SubmitButton>
      </form.FormFrame>
    </form.AppForm>
  );
}

/** 초점이 이미 그 칸에 있을 때 틀린 제출을 내 알림 줄이 오류 글을 읽게 한다. */
async function announceInField() {
  const user = userEvent.setup();
  const screen = render(<NameForm />);
  const input = screen.getByRole('textbox', { name: '이름' });
  await user.click(input);
  await user.keyboard('{Enter}');
  await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(NEED_NAME));
  return { user, screen, input };
}

describe('폼 틀의 알림 줄', () => {
  test('이미 초점이 있던 칸에서 틀린 제출을 내면 오류 글을 알림 줄로 읽히고, 그대로 있으면 남는다', async () => {
    const { screen, input } = await announceInField();
    expect(document.activeElement).toBe(input);
    // 시간으로 지우지 않는다 — 낭독이 끝나기 전에 사라지면 읽기가 잘린다.
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(screen.getByRole('alert').textContent).toBe(NEED_NAME);
  });

  test('칸을 고치면 옛 오류 글을 알림 줄에서 지운다', async () => {
    const { user, screen } = await announceInField();
    await user.keyboard('김');
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  });

  test('그 칸에서 초점이 떠나면 알림 줄을 지운다(오류 글은 칸 설명에 남는다)', async () => {
    const { user, screen, input } = await announceInField();
    await user.tab();
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    const described = input.getAttribute('aria-describedby') ?? '';
    expect(described).not.toBe('');
    expect(
      described
        .split(' ')
        .map((id) => document.getElementById(id)?.textContent)
        .join(' ')
    ).toContain(NEED_NAME);
  });

  test('같은 칸에서 다시 틀린 제출을 내면 같은 글을 다시 읽힌다', async () => {
    const { user, screen } = await announceInField();
    const first = screen.getByRole('alert');
    await user.keyboard('{Enter}');
    // 같은 노드에 같은 글이면 낭독기가 다시 읽지 않는다. 알림 줄이 새로 붙어야 한다.
    await waitFor(() => expect(screen.getByRole('alert')).not.toBe(first));
    expect(screen.getByRole('alert').textContent).toBe(NEED_NAME);
  });

  test('알림을 채우기 전에 초점이 떠났다면 알리지 않는다', async () => {
    const user = userEvent.setup();
    const screen = render(<NameForm />);
    const input = screen.getByRole('textbox', { name: '이름' });
    await user.click(input);
    // 오류 칸을 찾는 frame과 알림을 채우는 frame 사이에 초점이 저장 단추로 옮겨 간다.
    const frames: FrameRequestCallback[] = [];
    const real = window.requestAnimationFrame;
    window.requestAnimationFrame = (callback) => frames.push(callback);
    try {
      await user.keyboard('{Enter}');
      await waitFor(() => expect(frames.length).toBe(1));
      frames.shift()?.(0);
      screen.getByRole('button', { name: '저장' }).focus();
      expect(frames.length).toBe(1);
      frames.shift()?.(0);
    } finally {
      window.requestAnimationFrame = real;
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
