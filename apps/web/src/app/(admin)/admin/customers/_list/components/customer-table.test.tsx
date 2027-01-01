import { afterEach, describe, expect, mock, test } from 'bun:test';
import { Temporal } from '@eatbid/domain';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { customerRow } from '@/app/(admin)/admin/customers/__fixtures__/customers';
import type { CustomerSort } from '@/app/(admin)/admin/customers/_utils/customer-search';

// 줄의 연장 단추가 저장 뒤 화면을 다시 읽으려고 라우터를 부른다. 이 파일만 돌려도 서게 여기서 준다.
const navigation = await import('next/navigation');
mock.module('next/navigation', () => ({
  ...navigation,
  useRouter: () => ({ refresh: () => {} })
}));

const { CustomerTable } = await import('./customer-table');

afterEach(cleanup);

function renderTable(
  sort: CustomerSort,
  onSort: (sort: CustomerSort) => void = () => {},
  // 머리글만 볼 때는 비워 둔다. 줄이 없어도 머리글과 정렬 단추는 그려진다.
  items: ReturnType<typeof customerRow>[] = [],
  name = ''
) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <CustomerTable
        view={{
          items,
          nameOf: () => name,
          matchOf: () => null,
          selected: new Set(),
          onSelect: () => {},
          onSelectPage: () => {},
          openId: null,
          onToggle: () => {},
          onStart: () => {},
          onExtended: () => {},
          isSending: () => false,
          today: Temporal.PlainDate.from('2026-12-12'),
          now: Temporal.Instant.from('2026-12-12T00:00:00Z')
        }}
        sort={sort}
        onSort={onSort}
      />
    </QueryClientProvider>
  );
}

describe('고객 표의 맡은 지역', () => {
  test('이용 중인데 맡은 지역이 없으면 그 고객을 고른 자리 화면으로 보낸다', () => {
    const screen = renderTable('ends', undefined, [customerRow({ seatAreas: [] })], '보기유통');
    const link = screen.getByRole('link', { name: '지역 없음 보기유통 맡은 지역 정하기' });
    expect(link.getAttribute('href')).toBe('/admin/seats?customer=7');
  });
});

describe('고객 표 머리글 정렬', () => {
  test('고객·만료일만 정렬 단추이고 나머지 머리글은 누를 수 없다', () => {
    const screen = renderTable('ends');
    for (const name of ['고객', '만료일']) {
      expect(screen.getByRole('button', { name })).toBeTruthy();
    }
    for (const name of [
      '상태',
      '연장',
      '사업장',
      '맡은 지역',
      '이번 달 넣은 공고',
      '상호와 사업자번호'
    ]) {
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

describe('고객 고르기 칸', () => {
  test('고를 고객이 없으면 머리글에 누르는 칸을 두지 않고 열 이름만 남긴다', () => {
    const screen = renderTable('ends');
    expect(screen.getByRole('columnheader', { name: '고르기' })).toBeTruthy();
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  test('고를 고객이 있으면 머리글과 줄에 저마다 이름이 있는 칸을 둔다', () => {
    const screen = renderTable('ends', undefined, [customerRow()]);
    expect(screen.getByRole('checkbox', { name: '이 페이지의 고객 모두 고르기' })).toBeTruthy();
    expect(screen.getAllByRole('checkbox').length).toBe(2);
  });
});
