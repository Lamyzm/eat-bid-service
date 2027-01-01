import { afterEach, describe, expect, test } from 'bun:test';
import { cleanup, render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { BusinessOptionView } from '../utils/business-options';
import { BusinessPicker } from './business-picker';

afterEach(cleanup);

const options: readonly BusinessOptionView[] = [
  { businessId: '1', name: '해들푸드' },
  { businessId: '7', name: '도란축산' }
];

function renderPicker(changes: string[] = []) {
  return render(
    <BusinessPicker
      options={options}
      value='1'
      onChange={(businessId) => changes.push(businessId)}
      trailing={(businessId) => (businessId === '7' ? <span>전국 값</span> : <span>90.111%</span>)}
    />
  );
}

describe('사업장 고르기(business-picker)', () => {
  test('고르기 칸은 고른 사업장 이름과 그 줄 오른쪽 자리를 보인다', () => {
    const screen = renderPicker();
    const trigger = screen.getByRole('button', { name: /해들푸드/ });
    expect(trigger.textContent).toContain('90.111%');
    expect(trigger.className).toContain('h-row');
    expect(trigger.className).toContain('rounded-row');
  });

  test('펼친 목록은 사업장마다 라디오 하나이고 오른쪽 자리를 함께 보인다', async () => {
    const screen = renderPicker();
    await userEvent.click(screen.getByRole('button', { name: /해들푸드/ }));
    const radios = screen.getAllByRole('radio');
    expect(radios.map((radio) => radio.textContent)).toEqual([
      '해들푸드90.111%',
      '도란축산전국 값'
    ]);
  });

  test('사업장을 고르면 알리고 목록을 닫는다', async () => {
    const changes: string[] = [];
    const screen = renderPicker(changes);
    await userEvent.click(screen.getByRole('button', { name: /해들푸드/ }));
    await userEvent.click(screen.getByRole('radio', { name: /도란축산/ }));
    expect(changes).toEqual(['7']);
    expect(screen.getByRole('button', { name: /해들푸드/ }).getAttribute('aria-expanded')).toBe(
      'false'
    );
  });

  test('방향키로 옮기면 값은 바로 알리되 목록은 닫지 않고, Enter로 닫는다', async () => {
    const changes: string[] = [];
    const screen = renderPicker(changes);
    await userEvent.click(screen.getByRole('button', { name: /해들푸드/ }));
    screen.getByRole('radio', { name: /해들푸드/ }).focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(changes).toEqual(['7']);
    const trigger = screen.getByRole('button', { name: /해들푸드/ });
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    await userEvent.keyboard('{Enter}');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });
});
