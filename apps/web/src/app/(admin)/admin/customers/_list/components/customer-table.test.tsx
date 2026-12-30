import { afterEach, describe, expect, test } from 'bun:test';
import { Temporal } from '@eatbid/domain';
import { cleanup, render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { CustomerSort } from '@/app/(admin)/admin/customers/_utils/customer-search';
import { CustomerTable } from './customer-table';

afterEach(cleanup);

function renderTable(sort: CustomerSort, onSort: (sort: CustomerSort) => void = () => {}) {
  // 머리글만 본다. 줄이 없어도 머리글과 정렬 단추는 그려진다.
  return render(
    <CustomerTable
      view={{
        items: [],
        nameOf: () => '',
        nameOfWorkspace: () => null,
        matchOf: () => null,
        selected: new Set(),
        onSelect: () => {},
        onSelectPage: () => {},
        openId: null,
        onToggle: () => {},
        onExtended: () => {},
        today: Temporal.PlainDate.from('2026-12-12'),
        now: Temporal.Instant.from('2026-12-12T00:00:00Z')
      }}
      sort={sort}
      onSort={onSort}
    />
  );
}

describe('고객 표 머리글 정렬', () => {
  test('고객·만료일만 정렬 단추이고 나머지 머리글은 누를 수 없다', () => {
    const screen = renderTable('ends');
    for (const name of ['고객', '만료일']) {
      expect(screen.getByRole('button', { name })).toBeTruthy();
    }
    for (const name of ['상태', '연장', '사업장', '이번 달 넣은 공고', '상호와 사업자번호']) {
      expect(screen.queryByRole('button', { name })).toBeNull();
    }
  });

  test('주소의 정렬이 그 머리글 칸의 aria-sort로 보인다', () => {
    const screen = renderTable('name');
    const sorted = screen
      .getAllByRole('columnheader')
      .filter((header) => header.hasAttribute('aria-sort'));
    expect(sorted.map((header) => [header.textContent, header.getAttribute('aria-sort')])).toEqual([
      ['고객', 'ascending']
    ]);
  });

  test('가입 최근 순이면 어느 머리글도 정렬로 보이지 않는다', () => {
    const screen = renderTable('joined');
    expect(screen.getAllByRole('columnheader').some((h) => h.hasAttribute('aria-sort'))).toBe(
      false
    );
  });

  test('다른 머리글을 누르면 그 정렬을 알리고 지금 정렬을 다시 누르면 알리지 않는다', async () => {
    const asked: CustomerSort[] = [];
    const screen = renderTable('ends', (sort) => asked.push(sort));
    await userEvent.click(screen.getByRole('button', { name: '고객' }));
    await userEvent.click(screen.getByRole('button', { name: '만료일' }));
    expect(asked).toEqual(['name']);
  });
});
