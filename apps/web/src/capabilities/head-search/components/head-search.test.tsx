import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/** 서버 왕복은 여기서 증명하지 않는다. 칸·판의 역할, 방향키·Enter·Esc, Ctrl K가 칸에 초점을 주는지만 본다. */
let pushed: string[] = [];
const navigation = await import('next/navigation');
mock.module('next/navigation', () => ({
  ...navigation,
  useRouter: () => ({ push: (href: string) => pushed.push(href) })
}));
const real = await import('@/api/search');
mock.module('@/api/search', () => ({
  ...real,
  searchQueries: {
    head: (q: string) => ({
      queryKey: ['search', 'head', q],
      queryFn: async () => ({
        areas: [
          {
            codeValueId: '7651',
            code: '15653',
            scheme: 'eat:eligibility-area',
            label: '경남/김해시'
          }
        ],
        organizations: [{ organizationId: '41', name: '김해삼계초등학교', area: null }],
        auctions: [],
        meta: { asOf: '2026-12-16T09:00:00Z' }
      })
    })
  }
}));

const { HeadSearch } = await import('./head-search');

const menus = [
  {
    label: '메뉴',
    items: [
      { title: '결과', url: '/results' as const },
      { title: '성적', url: '/review' as const }
    ]
  }
];

afterEach(cleanup);
beforeEach(() => {
  pushed = [];
});

function setup() {
  const user = userEvent.setup();
  const screen = render(
    <QueryClientProvider client={new QueryClient()}>
      <button type='button'>앞 자리</button>
      <HeadSearch menuGroups={menus} />
    </QueryClientProvider>
  );
  return { user, screen };
}

describe('머리 찾기 칸(#938)', () => {
  test('칸은 콤보박스이고 누르면 판(목록)이 열려 메뉴 묶음을 보인다', async () => {
    const { user, screen } = setup();
    const box = screen.getByRole('combobox', { name: '메뉴·학교·지역 찾기' });
    expect(box.getAttribute('aria-expanded')).toBe('false');
    await user.click(box);
    expect(box.getAttribute('aria-expanded')).toBe('true');
    expect(await screen.findByRole('option', { name: '결과' })).toBeTruthy();
    expect(screen.getByRole('option', { name: '성적' })).toBeTruthy();
  });

  test('두 글자를 치면 찾기 결과가 붙고 방향키와 Enter로 고른 곳의 숫자 id 주소로 간다', async () => {
    const { user, screen } = setup();
    await user.click(screen.getByRole('combobox'));
    await user.keyboard('김해');
    await waitFor(() =>
      expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
        '경남 김해시참가제한지역',
        '김해삼계초등학교'
      ])
    );
    // 결과가 늦게 붙으면 아직 아무 줄도 골라져 있지 않다. 지역 → 학교로 두 번 내린다.
    await user.keyboard('{ArrowDown}{ArrowDown}{Enter}');
    await waitFor(() => expect(pushed).toEqual(['/organizations/41']));
  });

  test('Esc는 판을 닫고 한 번 더 누르면 Ctrl K 전에 있던 자리로 초점을 돌려준다', async () => {
    const { user, screen } = setup();
    const before = screen.getByRole('button', { name: '앞 자리' });
    before.focus();
    await user.keyboard('{Control>}k{/Control}');
    const box = screen.getByRole('combobox');
    await waitFor(() => expect(document.activeElement).toBe(box));
    expect(box.getAttribute('aria-expanded')).toBe('true');
    await user.keyboard('{Escape}');
    expect(box.getAttribute('aria-expanded')).toBe('false');
    await user.keyboard('{Escape}');
    expect(document.activeElement).toBe(before);
  });
});
