import { afterEach, describe, expect, test } from 'bun:test';
import { cleanup, render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';

import { CountStepper } from './count-stepper';

afterEach(cleanup);

function Stepper({ initial }: { readonly initial: number | null }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <CountStepper label='칸 수' value={value} min={1} max={5} onChange={setValue} />
      <output>{value === null ? '고르지 않음' : value}</output>
    </>
  );
}

describe('정수 고르기 칸', () => {
  test('단추로 한 칸씩 바꾸고 끝에 닿은 단추는 초점을 지킨 채 꺼진다', async () => {
    const screen = render(<Stepper initial={4} />);
    const more = screen.getByRole('button', { name: '칸 수 늘리기' });
    await userEvent.click(more);
    expect(screen.getByRole('status').textContent).toBe('5');
    expect(more.getAttribute('aria-disabled')).toBe('true');
    expect(document.activeElement).toBe(more);
    await userEvent.click(more);
    expect(screen.getByRole('status').textContent).toBe('5');
  });

  test('입력한 수를 위끝으로 맞추고, 비우면 고르지 않은 것이다', async () => {
    const screen = render(<Stepper initial={3} />);
    const input = screen.getByRole('textbox', { name: '칸 수' });
    await userEvent.type(input, '{Backspace}');
    expect(screen.getByRole('status').textContent).toBe('고르지 않음');
    await userEvent.type(input, '9');
    expect(screen.getByRole('status').textContent).toBe('5');
  });

  test('비운 칸에서 늘리면 아래끝부터 센다', async () => {
    const screen = render(<Stepper initial={null} />);
    await userEvent.click(screen.getByRole('button', { name: '칸 수 늘리기' }));
    expect(screen.getByRole('status').textContent).toBe('1');
  });
});
