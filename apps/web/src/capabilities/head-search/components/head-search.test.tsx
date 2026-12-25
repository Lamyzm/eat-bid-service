import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { cleanup, render, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/** 서버 왕복은 여기서 증명하지 않는다. 판의 여닫기와 초점, 방향키·Enter·Esc, 계정별 최근 찾은 것만 본다. */
let pushed: string[] = [];
const navigation = await import('next/navigation');
mock.module('next/navigation', () => ({
  ...navigation,
  useRouter: () => ({ push: (href: string) => pushed.push(href) })
}));
let subject: string | null = 'subject-1';
const real = await import('@/api/search');
mock.module('@/api/search', () => ({
  ...real,
  searchQueries: {
    head: (q: string) => ({
      queryKey: ['search', 'head', q],
      queryFn: async () => ({
        areas:
          q === '김해'
            ? [
                {
                  codeValueId: '7651',
                  code: '15653',
                  scheme: 'eat:eligibility-area',
                  label: '경남/김해시'
                }
              ]
            : [],
        organizations:
          q === '김해' ? [{ organizationId: '41', name: '김해가온초등학교', area: null }] : [],
        auctions: [],
        meta: { asOf: '2026-12-16T09:00:00Z' }
      })
    })
  }
}));

const { accountQueries } = await import('@/api/account');
const { HeadSearch } = await import('./head-search');

/** 계정 자리(`use-account-session`)처럼 지금 주체의 세션 조회를 보고 있는 화면이다. */
function AccountSeat() {
  useQuery({
    ...accountQueries.session(subject),
    queryFn: () => new Promise<never>(() => {}),
    staleTime: Number.POSITIVE_INFINITY
  });
  return null;
}

const menus = [
  {
    label: '메뉴',
    items: [
      { title: '결과', url: '/results' as const },
      { title: '넣을 공고', url: '/work' as const }
    ]
  }
];
const NAME = '학교·지역·공고번호 찾기';

afterEach(cleanup);
beforeEach(() => {
  pushed = [];
  subject = 'subject-1';
  window.localStorage.clear();
});

function setup(principalId = '11') {
  const client = new QueryClient();
  client.setQueryData(accountQueries.session('subject-1').queryKey, {
    state: 'active',
    principalId
  } as never);
  const user = userEvent.setup();
  const tree = () => (
    <QueryClientProvider client={client}>
      <AccountSeat />
      <HeadSearch menuGroups={menus} />
    </QueryClientProvider>
  );
  const screen = render(tree());
  return { user, screen, redraw: () => screen.rerender(tree()) };
}

type Screen = ReturnType<typeof setup>['screen'];
const field = (screen: Screen) => screen.getByRole('button', { name: '학교·지역·공고번호 찾기' });
/** 초점은 판이 그려진 다음에 옮겨 간다. 옮겨 간 뒤에 쳐야 글이 칸에 든다. */
async function openPanel({ user, screen }: Pick<ReturnType<typeof setup>, 'user' | 'screen'>) {
  await user.click(field(screen));
  const box = await screen.findByRole('combobox', { name: NAME });
  await waitFor(() => expect(document.activeElement).toBe(box));
}
/** 맞은 글자를 칠하는 조각을 시험 DOM이 띄어 읽어 이름을 `김해 시`로 읽는다. 이름은 e2e가 크롬에서 보고 여기서는 글로 찾는다. */
const optionWith = (screen: Screen, text: string) =>
  waitFor(() => {
    const found = screen
      .getAllByRole('option')
      .find((option) => option.textContent?.includes(text));
    if (!found) throw new Error(`${text} 줄이 아직 없다`);
    return found;
  });
const optionNames = (screen: Screen) =>
  screen.getAllByRole('option').map((option) => option.textContent);

describe('머리 찾기(#938, #1326)', () => {
  test('머리 칸을 누르면 판이 열려 판 안 칸에 초점이 가고 Esc로 닫으면 머리 칸으로 돌아온다', async () => {
    const { user, screen } = setup();
    expect(field(screen).getAttribute('aria-expanded')).toBe('false');
    await user.click(field(screen));
    const box = await screen.findByRole('combobox', { name: NAME });
    await waitFor(() => expect(document.activeElement).toBe(box));
    expect(screen.getByRole('dialog', { name: '찾기' })).toBeTruthy();
    expect(screen.getByRole('option', { name: /결과/u })).toBeTruthy();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement?.getAttribute('aria-haspopup')).toBe('dialog');
  });

  test('찾은 결과를 방향키와 Enter로 골라 숫자 id 주소로 간다', async () => {
    const { user, screen } = setup();
    await user.keyboard('{Control>}k{/Control}');
    const box = await screen.findByRole('combobox', { name: NAME });
    await waitFor(() => expect(document.activeElement).toBe(box));
    await user.keyboard('김해');
    const school = await optionWith(screen, '김해가온초등학교');
    // 첫 줄을 미리 고르는 일은 시험 DOM이 하지 않아 e2e가 본다. 여기서는 그 학교가 골라질 때까지 내린다.
    for (let step = 0; step < 3 && !school.hasAttribute('data-highlighted'); step += 1) {
      await user.keyboard('{ArrowDown}');
    }
    await user.keyboard('{Enter}');
    await waitFor(() => expect(pushed).toEqual(['/organizations/41']));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  test('결과가 없으면 앞 두 글자로 다시 찾게 하고 판을 닫지 않는다', async () => {
    const { user, screen } = setup();
    await openPanel({ user, screen });
    await user.keyboard('김해없는곳');
    await user.click(await screen.findByRole('option', { name: '‘김해’로 다시 찾기' }));
    expect(await optionWith(screen, '김해가온초등학교')).toBeTruthy();
    expect(pushed).toEqual([]);
  });

  test('좁혀 둔 종류는 전부 지우고 첫 낱자를 칠 때 풀린다', async () => {
    const { user, screen } = setup();
    await openPanel({ user, screen });
    const box = screen.getByRole('combobox', { name: NAME }) as HTMLInputElement;
    await user.keyboard('김해');
    await optionWith(screen, '김해가온초등학교');
    await user.click(screen.getByRole('tab', { name: /학교/u }));
    box.select();
    await user.keyboard('ㄱ');
    box.select();
    await user.keyboard('김해');
    await optionWith(screen, '김해가온초등학교');
    expect(screen.getByRole('tab', { name: /전체/u }).getAttribute('aria-selected')).toBe('true');
  });

  test('고른 곳은 그 계정의 최근 찾은 것에 남고 모두 지우기로 없어진다', async () => {
    const { user, screen } = setup();
    await openPanel({ user, screen });
    await user.keyboard('김해');
    await user.click(await optionWith(screen, '김해가온초등학교'));
    await openPanel({ user, screen });
    expect((await screen.findAllByRole('option'))[0]?.textContent).toContain('김해가온초등학교');
    await user.click(screen.getByRole('button', { name: '최근 찾은 것 모두 지우기' }));
    expect(optionNames(screen).some((name) => name?.includes('김해가온초등학교'))).toBe(false);
    expect(window.localStorage.length).toBe(0);
  });

  test('다른 계정과 로그아웃한 화면에는 앞 사람이 찾은 것이 보이지 않고 그 계정으로 돌아오면 보인다', async () => {
    const seen = async (seat: ReturnType<typeof setup>) => {
      await openPanel(seat);
      const found = optionNames(seat.screen).some((name) => name?.includes('김해가온초등학교'));
      seat.screen.unmount();
      return found;
    };
    const first = setup('11');
    await openPanel(first);
    await first.user.keyboard('김해');
    await first.user.click(await optionWith(first.screen, '김해가온초등학교'));
    first.screen.unmount();

    expect(await seen(setup('22'))).toBe(false);
    subject = null;
    expect(await seen(setup('11'))).toBe(false);
    subject = 'subject-1';
    expect(await seen(setup('11'))).toBe(true);
  });

  test('판을 연 채 계정이 바뀌면 앞 계정이 찾은 것이 사라진다', async () => {
    const seat = setup('11');
    await openPanel(seat);
    await seat.user.keyboard('김해');
    await seat.user.click(await optionWith(seat.screen, '김해가온초등학교'));
    await openPanel(seat);
    await optionWith(seat.screen, '김해가온초등학교');
    subject = 'subject-2';
    seat.redraw();
    await waitFor(() =>
      expect(optionNames(seat.screen).some((name) => name?.includes('김해가온초등학교'))).toBe(
        false
      )
    );
  });
});
