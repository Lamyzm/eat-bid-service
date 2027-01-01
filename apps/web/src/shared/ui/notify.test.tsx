import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { notifyFailure, notifyUndo, Toaster } from './notify';

afterEach(cleanup);

function shownToasts(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>('[data-slot="toast"]')];
}

describe('토스트 입구 notifyFailure', () => {
  test('실패는 우리말 알림 영역에 뜨고, 낭독기에는 제목과 할 일이 알림(alert)으로 바로 읽힌다', async () => {
    const screen = render(<Toaster />);

    act(() =>
      notifyFailure('로그인을 시작하지 못했어요', { description: '잠시 뒤 다시 시도해 주세요' })
    );

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('로그인을 시작하지 못했어요잠시 뒤 다시 시도해 주세요');
    expect(screen.getByRole('region', { name: '알림' })).toBeTruthy();
    const [toast] = shownToasts();
    expect(toast?.querySelector('[data-slot="toast-title"]')?.textContent).toBe(
      '로그인을 시작하지 못했어요'
    );
    expect(toast?.querySelector('[data-slot="toast-description"]')?.textContent).toBe(
      '잠시 뒤 다시 시도해 주세요'
    );
    // 닫기 단추는 두지 않는다(#608에서 되돌린 일). 행동을 넘기지 않은 토스트에는 누를 것이 없다.
    expect(toast?.querySelector('button')).toBeNull();
  });

  test('같은 id로 다시 부르면 한 장을 그 자리에서 고쳐 쓰고 겹쳐 쌓지 않는다', async () => {
    render(<Toaster />);

    act(() => notifyFailure('이름을 바꾸지 못했어요', { id: 'rename' }));
    act(() => notifyFailure('이름을 다시 바꾸지 못했어요', { id: 'rename' }));
    await waitFor(() => expect(shownToasts().length).toBe(1));
    expect(shownToasts()[0]?.textContent).toContain('이름을 다시 바꾸지 못했어요');

    act(() => notifyFailure('명단을 불러오지 못했어요'));
    await waitFor(() => expect(shownToasts().length).toBe(2));
  });

  test('실패 토스트는 4초 뒤에 닫히도록 시계를 건다', () => {
    // bun 1.2에는 가짜 시계를 앞으로 돌리는 함수가 없어, Base UI가 닫기 시계를 몇 ms로 거는지 본다.
    const timers = spyOn(globalThis, 'setTimeout');
    try {
      render(<Toaster />);
      act(() => notifyFailure('명단을 불러오지 못했어요'));
      expect(timers.mock.calls.map(([, delay]) => delay)).toContain(4_000);
    } finally {
      timers.mockRestore();
    }
  });
});

describe('토스트 입구 notifyUndo', () => {
  test('되돌리기를 누르면 한 번만 되돌리고 토스트가 닫힌다', async () => {
    const user = userEvent.setup();
    const undone: string[] = [];
    const screen = render(<Toaster />);
    const say = (name: string) =>
      act(() =>
        notifyUndo(`${name} 뺐어요`, {
          id: 'removed',
          label: '되돌리기',
          onUndo: () => undone.push(name)
        })
      );
    say('예시푸드');
    say('예시축산');
    await waitFor(() => expect(shownToasts()[0]?.textContent).toContain('예시축산 뺐어요'));
    expect(shownToasts()).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: '되돌리기' }));
    expect(undone).toEqual(['예시축산']);
    await waitFor(() => expect(shownToasts()).toHaveLength(0));
  });
});
