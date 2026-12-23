import { afterEach, describe, expect, test } from 'bun:test';
import { cleanup, render, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { ChipSelect, type ChipOption } from './chip-select';

afterEach(cleanup);

const REGIONS: readonly ChipOption[] = [
  { value: 'gn', label: '경남', group: '도' },
  { value: 'gb', label: '경북', group: '도' },
  { value: 'bs', label: '부산', group: '시' },
  { value: 'us', label: '울산', group: '시' }
];

const TWELVE: readonly ChipOption[] = [
  '해들푸드',
  '도란축산',
  '여우비축산',
  '부경축산',
  '한빛푸드',
  '대동유통',
  '가람식품',
  '새벽푸드',
  '동해수산',
  '우리농산',
  '명가식품',
  '다온식자재'
].map((label, index) => ({ value: String(101 + index), label }));

function renderSingle(value = 'gn', changed = false) {
  const changes: string[] = [];
  const screen = render(
    <ChipSelect
      label='비교 지역'
      noun='지역'
      triggerText={`비교 ${REGIONS.find((option) => option.value === value)?.label ?? ''}`}
      options={REGIONS}
      value={value}
      changed={changed}
      onChange={(next) => changes.push(next)}
    />
  );
  return { screen, changes };
}

function renderMulti(value: readonly string[] = ['101'], options = TWELVE) {
  const changes: (readonly string[])[] = [];
  const screen = render(
    <ChipSelect
      multiple
      label='업체'
      noun='업체'
      triggerText={`업체 ${value.length}곳`}
      options={options}
      value={value}
      resetValue={['101']}
      searchPlaceholder='업체 찾기'
      countText={(pending) => `${pending.length}곳 선택`}
      onChange={(next) => changes.push(next)}
    />
  );
  return { screen, changes };
}

function rows(dialog: HTMLElement) {
  return within(dialog).getAllByRole('option');
}

describe('칩 펼침(하나 고르기)', () => {
  test('칩은 지금 값을 보이고, 펼치면 제목 줄과 묶음 머리 아래 줄이 서며 고른 줄에만 체크가 보인다', async () => {
    const { screen } = renderSingle();
    const chip = screen.getByRole('button', { name: '비교 지역: 비교 경남' });
    expect(chip.className).toContain('h-10');
    expect(chip.className).toContain('cursor-pointer');
    await userEvent.click(chip);
    const dialog = screen.getByRole('dialog', { name: '비교 지역' });
    expect(within(dialog).getByText('도')).toBeTruthy();
    expect(within(dialog).getByText('시')).toBeTruthy();
    const [first, second] = rows(dialog);
    expect(first?.getAttribute('aria-checked')).toBe('true');
    expect(first?.className).toContain('font-bold');
    expect(first?.querySelector('[data-state="on"]')).toBeTruthy();
    expect(second?.querySelector('[data-state="off"]')?.className).toContain('invisible');
  });

  test('줄을 누르면 바로 알리고 닫힌다', async () => {
    const { screen, changes } = renderSingle();
    await userEvent.click(screen.getByRole('button', { name: /비교 지역/ }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('option', { name: /부산/ }));
    expect(changes).toEqual(['bs']);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  test('방향키로 옮기고 Enter로 고르며, Esc는 아무것도 바꾸지 않고 닫는다', async () => {
    const { screen, changes } = renderSingle();
    await userEvent.click(screen.getByRole('button', { name: /비교 지역/ }));
    await userEvent.keyboard('{ArrowDown}{Enter}');
    expect(changes).toEqual(['gb']);
    await userEvent.click(screen.getByRole('button', { name: /비교 지역/ }));
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(changes).toEqual(['gb']);
  });

  test('기본값에서 바뀐 칩은 주 색으로 칠한다', () => {
    const { screen } = renderSingle('bs', true);
    const chip = screen.getByRole('button', { name: /비교 지역/ });
    expect(chip.className).toContain('border-brand');
    expect(chip.className).toContain('text-brand-strong');
  });
});

describe('칩 펼침(여러 개 고르기)', () => {
  test('업체 10곳 넘음: 모든 줄에 체크 자리가 있고 제목 줄에 고른 수가 서며 찾기 칸이 있다', async () => {
    const { screen } = renderMulti();
    await userEvent.click(screen.getByRole('button', { name: /업체/ }));
    const dialog = screen.getByRole('dialog', { name: '업체' });
    expect(rows(dialog)).toHaveLength(12);
    expect(within(dialog).getByText('1곳 선택')).toBeTruthy();
    // 고름은 줄의 aria-checked가 말한다. cmdk의 aria-selected(가리킨 줄)와 부딪히지 않게 목록에 aria-multiselectable을 두지 않는다.
    const listbox = within(dialog).getByRole('listbox');
    expect(listbox.getAttribute('aria-multiselectable')).toBeNull();
    expect(listbox.getAttribute('aria-label')).toBe('업체');
    expect(rows(dialog)[0]?.getAttribute('aria-checked')).toBe('true');
    expect(rows(dialog)[1]?.getAttribute('aria-checked')).toBe('false');
    for (const row of rows(dialog)) {
      expect(row.querySelector('.invisible')).toBeNull();
    }
    expect(document.activeElement?.getAttribute('placeholder')).toBe('업체 찾기');
  });

  test('고른 차례대로 적용하고, 바깥을 눌러 닫아도 적용한다', async () => {
    const { screen, changes } = renderMulti();
    await userEvent.click(screen.getByRole('button', { name: /업체/ }));
    const dialog = screen.getByRole('dialog');
    await userEvent.click(within(dialog).getByRole('option', { name: /명가식품/ }));
    await userEvent.click(within(dialog).getByRole('option', { name: /도란축산/ }));
    await userEvent.click(within(dialog).getByRole('button', { name: '적용' }));
    expect(changes).toEqual([['101', '111', '102']]);
    await userEvent.click(screen.getByRole('button', { name: /업체/ }));
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('option', { name: /우리농산/ })
    );
    await userEvent.click(document.body);
    expect(changes.at(-1)).toEqual(['101', '110']);
  });

  test('Esc는 펼친 동안 바꾼 체크를 버리고, 다 풀면 적용을 막고, 초기화는 처음 값으로 돌린다', async () => {
    const { screen, changes } = renderMulti(['101', '102']);
    await userEvent.click(screen.getByRole('button', { name: /업체/ }));
    let dialog = screen.getByRole('dialog');
    await userEvent.click(within(dialog).getByRole('option', { name: /가람식품/ }));
    await userEvent.keyboard('{Escape}');
    expect(changes).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: /업체/ }));
    dialog = screen.getByRole('dialog');
    await userEvent.click(within(dialog).getByRole('option', { name: /해들푸드/ }));
    await userEvent.click(within(dialog).getByRole('option', { name: /도란축산/ }));
    expect(within(dialog).getByRole('button', { name: '적용' }).hasAttribute('disabled')).toBe(
      true
    );
    await userEvent.click(within(dialog).getByRole('button', { name: '초기화' }));
    expect(within(dialog).getByText('1곳 선택')).toBeTruthy();
  });

  test('찾기 칸에 글을 넣으면 그 글이 든 줄만 남고, 없으면 알림 자리에 알린다', async () => {
    const { screen } = renderMulti();
    await userEvent.click(screen.getByRole('button', { name: /업체/ }));
    await userEvent.keyboard('축산');
    const dialog = screen.getByRole('dialog');
    expect(rows(dialog).map((row) => row.textContent)).toEqual([
      '도란축산',
      '여우비축산',
      '부경축산'
    ]);
    await userEvent.keyboard('{Backspace}{Backspace}없는이름');
    expect(within(dialog).getByRole('status').textContent).toBe('맞는 업체가 없어요');
  });

  test('업체 1곳: 줄 하나로 열리고, 고를 것이 없으면 칩을 그리지 않는다', async () => {
    const one = renderMulti(['101'], TWELVE.slice(0, 1));
    await userEvent.click(one.screen.getByRole('button', { name: /업체/ }));
    expect(rows(one.screen.getByRole('dialog'))).toHaveLength(1);
    one.screen.unmount();
    const none = renderMulti([], []);
    expect(none.screen.container.innerHTML).toBe('');
  });
});

describe('칩 펼침(칩 둘)', () => {
  function renderPair() {
    return render(
      <div>
        <ChipSelect
          label='품목'
          noun='품목'
          triggerText='품목 육류'
          options={REGIONS}
          value='gn'
          onChange={() => {}}
        />
        <ChipSelect
          multiple
          label='업체'
          noun='업체'
          triggerText='전체 업체'
          options={TWELVE}
          value={['101']}
          onChange={() => {}}
        />
      </div>
    );
  }

  test('한 칩을 Esc로 닫은 직후 다른 칩을 한 번 누르면 바로 열린다', async () => {
    const screen = renderPair();
    await userEvent.click(screen.getByRole('button', { name: /^품목:/ }));
    expect(screen.getByRole('dialog', { name: '품목' })).toBeTruthy();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('button', { name: /^업체:/ }));
    expect(screen.getByRole('dialog', { name: '업체' })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: '품목' })).toBeNull();
  });

  test('한 칩이 열린 채로 다른 칩을 한 번 누르면 앞 펼침은 닫히고 새 펼침이 열린다', async () => {
    const screen = renderPair();
    await userEvent.click(screen.getByRole('button', { name: /^품목:/ }));
    await userEvent.click(screen.getByRole('button', { name: /^업체:/ }));
    expect(screen.getByRole('dialog', { name: '업체' })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: '품목' })).toBeNull();
  });
});
