import { afterEach, describe, expect, test } from 'bun:test';
import { render, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';

import {
  AppDialog,
  AppDialogBody,
  AppDialogClose,
  AppDialogFooter,
  AppDialogHeader,
  AppDialogTitle,
  type AppDialogVariant
} from './app-dialog';
import { Button } from './button';

const originalMatchMedia = Object.getOwnPropertyDescriptor(window, 'matchMedia');

/** 창 폭을 정한다. 틀은 `(max-width: 399px)` 하나만 묻는다. */
function setViewportWidth(width: number) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (query: string) => {
      const max = /max-width:\s*(\d+)px/.exec(query);
      return {
        matches: max === null ? false : width <= Number(max[1]),
        media: query,
        onchange: null,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        addListener: () => undefined,
        removeListener: () => undefined,
        dispatchEvent: () => false
      };
    }
  });
}

afterEach(() => {
  if (originalMatchMedia === undefined) Reflect.deleteProperty(window, 'matchMedia');
  else Object.defineProperty(window, 'matchMedia', originalMatchMedia);
});

function Sample({ variant = 'form' }: { readonly variant?: AppDialogVariant }) {
  const [open, setOpen] = useState(false);
  return (
    <AppDialog
      variant={variant}
      open={open}
      onOpenChange={setOpen}
      trigger={<Button>메모 쓰기</Button>}
    >
      <AppDialogHeader>
        <AppDialogTitle>운영자 메모</AppDialogTitle>
      </AppDialogHeader>
      <AppDialogBody>
        <label>
          메모
          <input />
        </label>
      </AppDialogBody>
      <AppDialogFooter>
        <AppDialogClose />
        <Button>저장</Button>
      </AppDialogFooter>
    </AppDialog>
  );
}

async function openSample(variant?: AppDialogVariant) {
  const user = userEvent.setup();
  const screen = render(<Sample variant={variant} />);
  const trigger = screen.getByRole('button', { name: '메모 쓰기' });
  await user.click(trigger);
  return { user, screen, trigger };
}

function OpenedFromOutside() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>메뉴에서 열기</Button>
      <AppDialog variant='form' open={open} onOpenChange={setOpen}>
        <AppDialogHeader>
          <AppDialogTitle>운영자 메모</AppDialogTitle>
        </AppDialogHeader>
        <AppDialogFooter>
          <AppDialogClose />
        </AppDialogFooter>
      </AppDialog>
    </>
  );
}

describe('공용 대화창 틀', () => {
  test('여는 단추 없이 부르는 자리가 open을 올려도 폭으로 꼴을 고른다', async () => {
    setViewportWidth(375);
    const user = userEvent.setup();
    const screen = render(<OpenedFromOutside />);
    await user.click(screen.getByRole('button', { name: '메뉴에서 열기' }));

    const dialog = await screen.findByRole('dialog', { name: '운영자 메모' });
    expect(dialog.getAttribute('data-slot')).toBe('drawer-popup');
  });

  test('폭이 400 이상이면 가운데 판으로 연다', async () => {
    setViewportWidth(1366);
    const { screen } = await openSample();

    const dialog = await screen.findByRole('dialog', { name: '운영자 메모' });
    expect(dialog.getAttribute('data-slot')).toBe('app-dialog');
  });

  test('폭이 400 아래면 같은 머리·본문·바닥을 아래 시트로 연다', async () => {
    setViewportWidth(375);
    const { screen } = await openSample();

    const dialog = await screen.findByRole('dialog', { name: '운영자 메모' });
    expect(dialog.getAttribute('data-slot')).toBe('drawer-popup');
    expect(screen.getByRole('button', { name: '저장' })).toBeTruthy();
  });

  test('머리에 X 단추를 두지 않고 닫기는 바닥 단추 하나다', async () => {
    setViewportWidth(1366);
    const { screen } = await openSample();

    await screen.findByRole('dialog');
    const names = screen.getAllByRole('button').map((button) => button.textContent);
    expect(names.filter((name) => name === '닫기')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /close/i })).toBeNull();
  });

  test('열린 동안 Tab은 창 안을 돌고 창 밖으로 나가지 않는다', async () => {
    setViewportWidth(1366);
    const { user, screen } = await openSample();

    const dialog = await screen.findByRole('dialog');
    for (let step = 0; step < 6; step += 1) {
      await user.tab();
      expect(dialog.contains(document.activeElement)).toBe(true);
    }
  });

  test('닫으면 초점이 여는 단추로 돌아온다', async () => {
    setViewportWidth(1366);
    const { user, screen, trigger } = await openSample();

    await screen.findByRole('dialog');
    await user.click(screen.getByRole('button', { name: '닫기' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(trigger);
  });

  test('시트로 열었다 Esc로 닫아도 초점이 여는 단추로 돌아온다', async () => {
    setViewportWidth(375);
    const { user, screen, trigger } = await openSample();

    await screen.findByRole('dialog');
    await user.keyboard('{Escape}');

    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  test('확인 꼴은 alertdialog로 읽히고 여는 단추는 창이 열린 것을 알린다', async () => {
    setViewportWidth(1366);
    const { screen, trigger } = await openSample('confirm');

    expect(await screen.findByRole('alertdialog', { name: '운영자 메모' })).toBeTruthy();
    expect(trigger.getAttribute('aria-haspopup')).toBe('dialog');
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
  });
});
