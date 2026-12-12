import { describe, expect, test } from 'bun:test';
import { render, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { TablePagination } from './table-pagination';

function show(page: number, total = 45) {
  const moved: number[] = [];
  const screen = render(
    <TablePagination
      page={page}
      pageSize={20}
      total={total}
      unit='곳'
      onPage={(next) => moved.push(next)}
    />
  );
  return { screen, moved };
}

describe('표 페이지 이동 줄', () => {
  test('페이지 이동 목록 안에 처음·이전·다음·마지막 단추를 두고 보이는 범위와 지금 페이지를 말한다', () => {
    const { screen } = show(2);
    const nav = screen.getByRole('navigation', { name: '페이지 이동' });
    const items = within(nav).getAllByRole('listitem');
    expect(
      items.map((item) => within(item).getByRole('button').getAttribute('aria-label'))
    ).toEqual(['처음 페이지', '이전 페이지', '다음 페이지', '마지막 페이지']);
    expect(nav.textContent).toContain('전체 45곳 가운데 21–40');
    expect(nav.textContent).toContain('2페이지 / 전체 3페이지');
  });

  test('가운데 페이지에서는 단추마다 그 페이지로 가자고 부르는 쪽에 알린다', async () => {
    const { screen, moved } = show(2);
    for (const name of ['처음 페이지', '이전 페이지', '다음 페이지', '마지막 페이지']) {
      await userEvent.click(screen.getByRole('button', { name }));
    }
    expect(moved).toEqual([1, 1, 3, 3]);
  });

  test('첫 페이지에서는 처음·이전이 막혀 눌러도 가지 않지만 초점을 잃지 않게 disabled가 아니다', async () => {
    const { screen, moved } = show(1);
    const previous = screen.getByRole('button', { name: '이전 페이지' });
    expect(previous.getAttribute('aria-disabled')).toBe('true');
    expect(previous.hasAttribute('disabled')).toBe(false);
    await userEvent.click(previous);
    await userEvent.click(screen.getByRole('button', { name: '처음 페이지' }));
    expect(moved).toEqual([]);
    expect(
      screen.getByRole('button', { name: '다음 페이지' }).getAttribute('aria-disabled')
    ).toBeNull();
  });

  test('주소로 범위 밖 페이지가 들어와도 보이는 범위는 끝 페이지에 맞춰 거꾸로 그리지 않는다', () => {
    const { screen } = show(9);
    expect(screen.getByRole('navigation', { name: '페이지 이동' }).textContent).toContain(
      '전체 45곳 가운데 41–45'
    );
  });
});
