import { afterEach, describe, expect, test } from 'bun:test';
import { cleanup, render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';

import { firstInvalid } from '@/shared/lib/form-wiring';

import { ChoiceChips } from './choice-chips';

afterEach(cleanup);

type Way = 'phone' | 'visit' | 'mail';

const CHOICES = [
  { value: 'phone', label: '전화' },
  { value: 'visit', label: '방문', hint: '2곳' },
  { value: 'mail', label: '메일' }
] as const;

function Chips({ initial = null, invalid }: { initial?: Way | null; invalid?: boolean }) {
  const [value, setValue] = useState<Way | null>(initial);
  return (
    <form>
      <span id='way-label'>연락 방법</span>
      <p id='way-error'>연락 방법을 골라 주세요</p>
      <ChoiceChips
        labelledBy='way-label'
        choices={CHOICES}
        value={value}
        onValueChange={setValue}
        describedBy='way-error'
        invalid={invalid}
      />
    </form>
  );
}

describe('칩 줄 ChoiceChips', () => {
  test('공식 Radio Group 위의 라디오 줄로 읽히고, 칩을 누르면 그 칩 하나만 고른다', async () => {
    const user = userEvent.setup();
    const screen = render(<Chips />);
    const group = screen.getByRole('radiogroup', { name: '연락 방법' });
    expect(group.getAttribute('data-slot')).toBe('radio-group');
    // 공식 RadioGroup의 세로 격자(grid w-full)가 남으면 칩이 한 줄에 흐르지 않고 줄마다 쌓인다.
    expect(group.className.split(' ')).toEqual(
      expect.arrayContaining(['flex', 'flex-wrap', 'w-auto'])
    );
    expect(group.className.split(' ')).not.toContain('grid');
    expect(group.className.split(' ')).not.toContain('w-full');
    const radios = screen.getAllByRole('radio');
    expect(radios.map((radio) => radio.getAttribute('data-slot'))).toEqual([
      'radio-group-chip',
      'radio-group-chip',
      'radio-group-chip'
    ]);
    // 기본 선택은 두지 않는다.
    expect(radios.every((radio) => radio.getAttribute('aria-checked') === 'false')).toBe(true);
    expect(radios[1]?.textContent).toBe('방문2곳');

    await user.click(screen.getByRole('radio', { name: /방문/ }));

    expect(radios.map((radio) => radio.getAttribute('aria-checked'))).toEqual([
      'false',
      'true',
      'false'
    ]);
  });

  test('화살표 키는 초점과 고름을 다음 칩으로 옮기고, 고른 칩을 다시 눌러도 고름이 풀리지 않는다', async () => {
    const user = userEvent.setup();
    const screen = render(<Chips initial='phone' />);
    const phone = screen.getByRole('radio', { name: '전화' });

    await user.click(phone);
    expect(phone.getAttribute('aria-checked')).toBe('true');
    await user.keyboard('{ArrowRight}');

    const visit = screen.getByRole('radio', { name: /방문/ });
    expect(document.activeElement).toBe(visit);
    expect(visit.getAttribute('aria-checked')).toBe('true');

    await user.click(visit);
    expect(visit.getAttribute('aria-checked')).toBe('true');
  });

  test('틀림은 줄에, 오류 글 연결은 칩마다 잇는다', () => {
    const screen = render(<Chips invalid />);
    expect(screen.getByRole('radiogroup').getAttribute('aria-invalid')).toBe('true');
    for (const radio of screen.getAllByRole('radio')) {
      expect(radio.getAttribute('aria-describedby')).toBe('way-error');
    }
    cleanup();

    const fine = render(<Chips />);
    expect(fine.getByRole('radiogroup').hasAttribute('aria-invalid')).toBe(false);
  });

  test('폼이 첫 틀린 칸을 찾으면 고른 칩이, 고른 것이 없으면 첫 칩이 초점을 받는다', () => {
    const none = render(<Chips invalid />);
    const form = none.container.querySelector('form');
    if (form === null) throw new Error('폼이 없다');
    expect(firstInvalid(form)).toBe(none.getByRole('radio', { name: '전화' }));
    cleanup();

    const picked = render(<Chips invalid initial='mail' />);
    const pickedForm = picked.container.querySelector('form');
    if (pickedForm === null) throw new Error('폼이 없다');
    expect(firstInvalid(pickedForm)).toBe(picked.getByRole('radio', { name: '메일' }));
  });
});
