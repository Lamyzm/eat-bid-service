import { describe, expect, test } from 'bun:test';
import { fireEvent, render, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Route } from 'next';

import { TablePagination } from './table-pagination';

const hrefFor = (page: number) =>
  (page === 1 ? '/admin/customers' : `/admin/customers?page=${page}`) as Route;

function show(page: number, total = 45) {
  const moved: number[] = [];
  const screen = render(
    <TablePagination
      page={page}
      pageSize={20}
      total={total}
      unit='곳'
      hrefFor={hrefFor}
      onPage={(next) => moved.push(next)}
    />
  );
  return { screen, moved };
}

describe('표 페이지 이동 줄', () => {
  test('페이지 이동 목록 안에 처음·이전·다음·마지막 링크를 두고 칸마다 그 페이지 주소를 가리킨다', () => {
    const { screen } = show(2);
    const nav = screen.getByRole('navigation', { name: '페이지 이동' });
    const links = within(nav)
      .getAllByRole('listitem')
      .map((item) => within(item).getByRole('link'));
    expect(
      links.map((link) => [link.getAttribute('aria-label'), link.getAttribute('href')])
    ).toEqual([
      ['처음 페이지', '/admin/customers'],
      ['이전 페이지', '/admin/customers'],
      ['다음 페이지', '/admin/customers?page=3'],
      ['마지막 페이지', '/admin/customers?page=3']
    ]);
    expect(nav.textContent).toContain('전체 45곳 가운데 21–40');
    expect(nav.textContent).toContain('총 3페이지 중 2페이지');
  });

  test('수정키 없는 클릭은 화면 안에서 페이지를 바꾸고, 새 탭으로 여는 클릭은 링크에 맡긴다', async () => {
    const { screen, moved } = show(2);
    for (const name of ['처음 페이지', '이전 페이지', '다음 페이지', '마지막 페이지']) {
      await userEvent.click(screen.getByRole('link', { name }));
    }
    expect(moved).toEqual([1, 1, 3, 3]);
    const next = screen.getByRole('link', { name: '다음 페이지' });
    // 가로채지 않으면 기본 동작(새 탭)이 살아 있어야 한다.
    expect(fireEvent.click(next, { ctrlKey: true })).toBe(true);
    expect(moved).toEqual([1, 1, 3, 3]);
  });

  test('첫 페이지의 처음·이전은 막혀 눌러도 가지 않지만 주소를 남겨 초점을 받는다', async () => {
    const { screen, moved } = show(1);
    const previous = screen.getByRole('link', { name: '이전 페이지' });
    expect(previous.getAttribute('aria-disabled')).toBe('true');
    expect(previous.getAttribute('href')).toBe('/admin/customers');
    expect(fireEvent.click(previous)).toBe(false);
    await userEvent.click(screen.getByRole('link', { name: '처음 페이지' }));
    expect(moved).toEqual([]);
    expect(
      screen.getByRole('link', { name: '다음 페이지' }).getAttribute('aria-disabled')
    ).toBeNull();
  });

  test('주소로 범위 밖 페이지가 들어와도 보이는 범위와 지금 페이지는 끝 페이지에 맞춘다', () => {
    const { screen } = show(9);
    const nav = screen.getByRole('navigation', { name: '페이지 이동' });
    expect(nav.textContent).toContain('전체 45곳 가운데 41–45');
    expect(nav.textContent).toContain('총 3페이지 중 3페이지');
    expect(screen.getByRole('link', { name: '이전 페이지' }).getAttribute('href')).toBe(
      '/admin/customers?page=2'
    );
  });
});
