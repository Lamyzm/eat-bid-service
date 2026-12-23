import { afterEach, describe, expect, test } from 'bun:test';
import { cleanup, render, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { PickerBusiness } from '../utils/present-business-picker';
import { MultiBusinessPicker, MultiBusinessPickerSkeleton } from './multi-business-picker';

afterEach(cleanup);

const TWELVE: readonly PickerBusiness[] = [
  { businessId: '101', name: '해들푸드', hasRecord: true, placed: true },
  { businessId: '102', name: '도란축산', hasRecord: true },
  { businessId: '103', name: '여우비축산', hasRecord: true, placed: true },
  ...[
    '부경축산',
    '한빛푸드',
    '대동유통',
    '가람식품',
    '새벽푸드',
    '동해수산',
    '우리농산',
    '명가식품',
    '다온식자재'
  ].map((name, index) => ({ businessId: String(104 + index), name, hasRecord: false }))
];

function renderAccount(value: readonly string[] = [], businesses = TWELVE) {
  const changes: (readonly string[])[] = [];
  const screen = render(
    <MultiBusinessPicker
      mode='account'
      businesses={businesses}
      value={value}
      onChange={(next) => changes.push(next)}
    />
  );
  return { screen, changes };
}

function options(dialog: HTMLElement) {
  return within(dialog).getAllByRole('option');
}

describe('여러 곳 사업장 고르기(홈·결과)', () => {
  test('업체 10곳 넘는 계정: 단추는 전체 사업장 12곳이고 펼치면 맨 위 전체 줄만 체크돼 있다', async () => {
    const { screen } = renderAccount();
    const trigger = screen.getByRole('button', { name: /전체 사업장 12곳/ });
    await userEvent.click(trigger);
    const dialog = screen.getByRole('dialog', { name: '사업장 고르기' });
    const rows = options(dialog);
    expect(rows).toHaveLength(13);
    expect(rows[0]?.textContent).toBe('전체 사업장, 12곳');
    expect(rows.map((row) => row.getAttribute('aria-checked'))).toEqual([
      'true',
      ...TWELVE.map(() => 'false')
    ]);
    // 세 화면 모두 펼침 한 꼴이다 — 줄 끝 동그라미 체크, 제목 줄, `초기화 · 적용`.
    expect(rows.map((row) => row.lastElementChild?.getAttribute('data-state'))).toEqual([
      'on',
      ...TWELVE.map(() => 'off')
    ]);
    expect(within(dialog).getByRole('button', { name: '초기화' })).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: '적용' })).toBeTruthy();
    expect(within(within(dialog).getByRole('listbox')).getAllByText('기록 없음')).toHaveLength(9);
    expect(within(dialog).getByText('전체')).toBeTruthy();
  });

  test('찾기 칸에 글을 넣으면 이름에 그 글이 든 줄만 남고 전체 줄은 숨는다', async () => {
    const { screen } = renderAccount();
    await userEvent.click(screen.getByRole('button', { name: /전체 사업장/ }));
    await userEvent.keyboard('축산');
    const dialog = screen.getByRole('dialog');
    expect(options(dialog).map((row) => row.textContent?.replace(', 기록 없음', ''))).toEqual([
      '도란축산',
      '여우비축산',
      '부경축산'
    ]);
    await userEvent.keyboard('{Backspace}{Backspace}없는이름');
    // 보이는 안내는 목록 안에, 화면 읽기에 알리는 같은 글은 목록 밖 알림 자리에 선다.
    expect(within(dialog).getByRole('status').textContent).toBe('맞는 사업장이 없어요');
  });

  test('전체에서 업체를 누르면 바로 그 업체만 고르고, 적용하면 고른 차례대로 알린다', async () => {
    const { screen, changes } = renderAccount();
    await userEvent.click(screen.getByRole('button', { name: /전체 사업장/ }));
    const dialog = screen.getByRole('dialog');
    await userEvent.click(within(dialog).getByRole('option', { name: /여우비축산/ }));
    expect(within(dialog).getByText('1곳 선택')).toBeTruthy();
    await userEvent.click(within(dialog).getByRole('option', { name: /해들푸드/ }));
    expect(
      within(dialog)
        .getByRole('option', { name: /전체 사업장/ })
        .getAttribute('aria-checked')
    ).toBe('false');
    await userEvent.click(within(dialog).getByRole('button', { name: '적용' }));
    expect(changes).toEqual([['103', '101']]);
  });

  test('고른 뒤 전체 사업장 줄을 누르면 모두 풀리고, 적용하면 전체로 돌아간다', async () => {
    const { screen, changes } = renderAccount(['103', '101']);
    await userEvent.click(screen.getByRole('button', { name: /여우비축산 외 1곳/ }));
    const dialog = screen.getByRole('dialog');
    await userEvent.click(within(dialog).getByRole('option', { name: /전체 사업장/ }));
    expect(options(dialog).filter((row) => row.getAttribute('aria-checked') === 'true')).toEqual([
      options(dialog)[0]!
    ]);
    await userEvent.click(within(dialog).getByRole('button', { name: '적용' }));
    expect(changes).toEqual([[]]);
  });

  test('방향키로 옮기고 Enter로 체크를 바꾸며, Esc는 바꾼 체크를 버리고 닫는다', async () => {
    const { screen, changes } = renderAccount();
    const trigger = screen.getByRole('button', { name: /전체 사업장/ });
    await userEvent.click(trigger);
    await userEvent.keyboard('{ArrowDown}{Enter}');
    const dialog = screen.getByRole('dialog');
    expect(
      within(dialog)
        .getByRole('option', { name: /해들푸드/ })
        .getAttribute('aria-checked')
    ).toBe('true');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(changes).toEqual([]);
  });

  test('하나도 고르지 않고 바깥을 누르면 전체 사업장으로 돌아간다', async () => {
    const { screen, changes } = renderAccount(['103']);
    await userEvent.click(screen.getByRole('button', { name: /여우비축산/ }));
    const dialog = screen.getByRole('dialog');
    await userEvent.click(within(dialog).getByRole('option', { name: /여우비축산/ }));
    await userEvent.click(document.body);
    expect(changes).toEqual([[]]);
  });

  test('여럿을 고른 단추 글은 처음 고른 곳 외 N곳이고, 폭이 모자라면 이름만 줄고 외 N곳은 남는다', () => {
    const { screen } = renderAccount(['112', '101', '102']);
    const trigger = screen.getByRole('button', { name: /다온식자재 외 2곳/ });
    expect(trigger.className).toContain('max-w-70');
    expect(trigger.querySelector('.truncate')?.textContent).toBe('다온식자재');
    expect(trigger.querySelector('.shrink-0.whitespace-pre')?.textContent).toBe(' 외 2곳');
  });

  test('홈·결과 초기화는 전체 사업장으로 되돌린다', async () => {
    const { screen } = renderAccount(['101', '102']);
    await userEvent.click(screen.getByRole('button', { name: /사업장 고르기, / }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('2곳 선택')).toBeTruthy();
    await userEvent.click(within(dialog).getByRole('button', { name: '초기화' }));
    expect(within(dialog).getByText('전체')).toBeTruthy();
    expect(options(dialog)[0]?.getAttribute('aria-checked')).toBe('true');
  });

  test('업체 1곳 계정과 사업장을 읽지 못한 계정에는 고르기를 그리지 않는다', () => {
    const one = renderAccount([], TWELVE.slice(0, 1));
    expect(one.screen.container.innerHTML).toBe('');
    one.screen.unmount();
    const none = renderAccount([], []);
    expect(none.screen.container.innerHTML).toBe('');
  });

  test('읽는 중에는 같은 크기의 뼈대가 단추 자리를 잡는다', () => {
    const screen = render(<MultiBusinessPickerSkeleton mode='account' />);
    const skeleton = screen.container.querySelector('[data-slot="business-picker-skeleton"]');
    expect(skeleton?.className).toContain('h-10');
    expect(skeleton?.className).toContain('w-49');
  });
});

function renderAuction(value: readonly string[], businesses = TWELVE) {
  const changes: (readonly string[])[] = [];
  const screen = render(
    <MultiBusinessPicker
      mode='auction'
      businesses={businesses}
      value={value}
      onChange={(next) => changes.push(next)}
      resetValue={['101']}
      marker={(order) => <i data-order={order ?? ''} />}
    />
  );
  return { screen, changes };
}

describe('여러 곳 사업장 고르기(공고 상세)', () => {
  test('한 곳이면 기준 사업장 이름표와 이름이고, 펼치면 이 공고에 넣은 곳이 앞에 서며 전체 줄이 없다', async () => {
    const { screen } = renderAuction(['101']);
    const trigger = screen.getByRole('button', { name: /기준 사업장\s*해들푸드/ });
    await userEvent.click(trigger);
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('결론은 처음 고른 사업장 기준이에요')).toBeTruthy();
    expect(within(dialog).getByText('1곳 선택')).toBeTruthy();
    const names = options(dialog).map((row) => row.textContent);
    expect(names.slice(0, 3)).toEqual([
      '해들푸드, 이 공고에 넣음',
      '여우비축산, 이 공고에 넣음',
      '도란축산'
    ]);
    expect(names.some((name) => name?.includes('전체 사업장'))).toBe(false);
  });

  test('고른 차례가 줄 앞 표지의 차례가 되고, 적용하면 그 차례대로 알린다', async () => {
    const { screen, changes } = renderAuction(['101']);
    await userEvent.click(screen.getByRole('button', { name: /해들푸드/ }));
    const dialog = screen.getByRole('dialog');
    await userEvent.click(within(dialog).getByRole('option', { name: /도란축산/ }));
    expect(
      within(dialog)
        .getByRole('option', { name: /도란축산/ })
        .querySelector('i')?.dataset.order
    ).toBe('1');
    await userEvent.click(within(dialog).getByRole('button', { name: '적용' }));
    expect(changes).toEqual([['101', '102']]);
  });

  test('여럿을 고른 단추 글은 사업장 N곳이고, 초기화는 처음 사업장으로 되돌린다', async () => {
    const { screen } = renderAuction(['101', '103', '105']);
    await userEvent.click(screen.getByRole('button', { name: /사업장 3곳/ }));
    const dialog = screen.getByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: '초기화' }));
    expect(within(dialog).getByText('1곳 선택')).toBeTruthy();
  });

  test('하나도 고르지 않고 바깥을 누르면 적용하지 않는다', async () => {
    const { screen, changes } = renderAuction(['101']);
    await userEvent.click(screen.getByRole('button', { name: /해들푸드/ }));
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('option', { name: /해들푸드/ })
    );
    await userEvent.click(document.body);
    expect(changes).toEqual([]);
  });

  test('업체 1곳 계정은 고르기 대신 기준 사업장 이름만 둔다', () => {
    const { screen } = renderAuction(['101'], TWELVE.slice(0, 1));
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.container.textContent).toBe('기준 사업장해들푸드');
  });
});
