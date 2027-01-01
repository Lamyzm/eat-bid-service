import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import { RouterContext } from 'next/dist/shared/lib/router-context.shared-runtime';
import { Activity, type ContextType, type ReactNode } from 'react';

import type {
  OperatorCustomerListRead,
  OperatorSeatAccount,
  OperatorSeatPlace,
  OperatorSeatsRead,
  OperatorSeatsV1Response
} from '@/api/operator';
import { customerRow } from '@/app/(admin)/admin/customers/__fixtures__/customers';

import { CHANGWON, GIMHAE, seatAccount, seatsResponse } from '../__fixtures__/seats';
import { doubleClickMs } from '../_seat/hooks/use-click-guard';
import { UNPLACED_QUERY } from '../_unplaced/utils/present-unplaced';
import type { PickedCustomer } from '../_utils/picked-customer';

type Added = OperatorSeatPlace & { readonly workspaceId: string };

/** 서버가 든 자리다. 넣기와 빼기가 이것을 바꾸고, 화면은 다시 읽어 안다. */
let occupied: OperatorSeatsV1Response['occupied'];
let added: Added[];
let removed: string[];
/** 켜면 서버가 저장한 뒤 답만 잃는다. */
let losesAnswer: boolean;
let refuses: boolean;
/** 켜면 맡은 지역이 없는 고객을 읽지 못한다. */
let losesUnplaced: boolean;
/** 그 답을 붙들어 두는 약속이다. 읽는 동안의 화면을 볼 때만 쓴다. */
let unplacedHeld: Promise<void>;
/** 이름을 눌러 옮겨 간 주소와, 새 고객이 올 때까지 옮기는 중으로 붙들어 두는 약속이다. */
let pushed: string[];
let moveHeld: Promise<void> | undefined;
const NAMES: Record<string, string> = { '12': '홍길동', '13': '김가람', '14': '이든' };

interface ListInput {
  readonly q?: string;
  readonly state?: string;
}

/** 서버의 고객 목록이다. `no-area`는 지금 어느 자리에도 없는 고객만 준다. */
function customerList({ q = '', state }: ListInput): OperatorCustomerListRead {
  const seated = new Set(
    occupied.flatMap((seat) => seat.accounts.map((account) => account.workspaceId))
  );
  const items = Object.entries(NAMES)
    .filter(
      ([workspaceId, text]) => text.includes(q) && !(state === 'no-area' && seated.has(workspaceId))
    )
    .map(([workspaceId, text]) => customerRow({ workspaceId, name: { kind: 'operator', text } }));
  return {
    kind: 'customers',
    response: {
      items,
      total: items.length,
      page: 1,
      pageSize: 50,
      counts: { all: 0, new: 0, active: 0, ending: 0, expired: 0, noValue: 0 },
      asOf: seatsResponse().asOf
    }
  };
}

const real = await import('@/api/operator');
mock.module('@/api/operator', () => ({
  ...real,
  operatorQueries: {
    ...real.operatorQueries,
    seatBoard: () => ({
      queryKey: real.operatorQueryKeys.seatBoard(),
      queryFn: async (): Promise<OperatorSeatsRead> => ({
        kind: 'seats',
        response: seatsResponse({ occupied })
      }),
      staleTime: Number.POSITIVE_INFINITY
    }),
    customerList: (input: ListInput) => ({
      queryKey: ['operator', 'customers', 'list', input],
      queryFn: async () => {
        if (input.state === 'no-area' && losesUnplaced) {
          await unplacedHeld;
          throw new Error('읽지 못함');
        }
        return customerList(input);
      }
    })
  },
  addOperatorAccountSeat: async (input: Added) => {
    added.push(input);
    if (refuses) throw new Error('거절');
    const { areaCodeValueId, item, workspaceId } = input;
    const here = occupied.find(
      (seat) => seat.areaCodeValueId === areaCodeValueId && seat.item === item
    );
    const accounts = [...(here?.accounts ?? []), seatAccount(workspaceId, NAMES[workspaceId]!)];
    occupied = [...occupied.filter((seat) => seat !== here), { areaCodeValueId, item, accounts }];
    if (losesAnswer) throw new Error('답을 잃음');
  },
  removeOperatorAccountSeat: async (input: OperatorSeatAccount) => {
    removed.push(input.accountSeatId);
    if (refuses) throw new Error('거절');
    occupied = occupied.flatMap((seat) => {
      const accounts = seat.accounts.filter((it) => it.accountSeatId !== input.accountSeatId);
      return accounts.length === 0 ? [] : [{ ...seat, accounts }];
    });
    if (losesAnswer) throw new Error('답을 잃음');
  }
}));

const { SeatsScreen } = await import('./seats-screen');
const { operatorQueries } = await import('@/api/operator');

afterEach(cleanup);
beforeEach(() => {
  occupied = seatsResponse().occupied;
  added = [];
  removed = [];
  losesAnswer = false;
  refuses = false;
  losesUnplaced = false;
  unplacedHeld = Promise.resolve();
  pushed = [];
  moveHeld = undefined;
});

const router = {
  push: (href: string) => {
    pushed.push(href);
    return moveHeld;
  },
  prefetch: async () => {}
};

/** 링크는 route 안에 있을 때만 이동을 알린다. 시험 실행기는 `next/link`를 pages 링크로 읽어 그쪽 route도 함께 둔다. */
function Route({ children }: { readonly children: ReactNode }) {
  return (
    <AppRouterContext.Provider value={router as unknown as ContextType<typeof AppRouterContext>}>
      <RouterContext.Provider value={router as unknown as ContextType<typeof RouterContext>}>
        {children}
      </RouterContext.Provider>
    </AppRouterContext.Provider>
  );
}

const KIM: PickedCustomer = {
  workspaceId: '13',
  name: { kind: 'operator', text: '김가람' },
  pastBidAreas: [{ areaCodeValueId: CHANGWON.codeValueId, businessCount: 2 }]
};

const LEE: PickedCustomer = { ...KIM, workspaceId: '14', name: { kind: 'operator', text: '이든' } };

function open(customer: PickedCustomer | null = null, initialQuery = '') {
  const user = userEvent.setup();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  // route가 서버에서 읽은 답을 캐시에 넣어 둔다. 읽지 못했으면 비어 있다.
  if (!losesUnplaced) {
    client.setQueryData(
      operatorQueries.customerList(UNPLACED_QUERY).queryKey,
      customerList({ state: 'no-area' })
    );
  }
  const view = (picked: PickedCustomer | null, query: string, shown = true) => (
    <Route>
      <QueryClientProvider client={client}>
        <Activity mode={shown ? 'visible' : 'hidden'}>
          <SeatsScreen
            initial={{ kind: 'seats', response: seatsResponse({ occupied }) }}
            customer={picked}
            initialQuery={query}
          />
        </Activity>
      </QueryClientProvider>
    </Route>
  );
  const screen = render(view(customer, initialQuery));
  /** 주소의 고객이 바뀌면 route가 같은 화면에 다른 고객을 준다. */
  const pick = (picked: PickedCustomer, query = '') => screen.rerender(view(picked, query));
  /** 다른 화면으로 나갔다가 같은 주소로 돌아온다. 나간 화면은 지워지지 않고 숨는다. */
  const leaveAndReturn = async () => {
    await act(async () => screen.rerender(view(customer, initialQuery, false)));
    await act(async () => screen.rerender(view(customer, initialQuery)));
  };
  const cell = (name: string) => screen.getByRole('button', { name });
  /** 창이 막 바뀐 뒤의 누름은 두 번 누르기로 보고 버린다. 사람처럼 그 시간이 지난 뒤에 누른다. */
  const press = async (button: HTMLElement) => {
    await Bun.sleep(doubleClickMs);
    await user.click(button);
  };
  return { user, screen, cell, press, pick, leaveAndReturn };
}

describe('맡은 지역이 없는 고객', () => {
  const list = (screen: ReturnType<typeof open>['screen']) =>
    screen.queryByRole('list', { name: '맡은 지역이 없는 고객' });
  const link = (screen: ReturnType<typeof open>['screen'], name: string) =>
    screen.queryByRole('link', { name: `${name}, 맡은 지역 정하기` });

  test('이름을 누르면 그 고객이 올 때까지 표를 막아 앞 고객을 넣는 창이 열리지 않는다', async () => {
    const { user, screen, cell, pick } = open(LEE);
    let arrive = () => {};
    moveHeld = new Promise((resolve) => (arrive = resolve));
    const picked = link(screen, '김가람')!;
    await act(() => user.dblClick(picked));
    expect(pushed).toEqual(['/admin/seats?customer=13']);
    expect(picked.getAttribute('aria-current')).toBe('true');
    expect(link(screen, '이든')?.getAttribute('aria-current')).toBeNull();
    const blocked = () => screen.getByRole('table', { hidden: true }).closest('[inert]');
    expect(blocked()).not.toBeNull();
    expect(list(screen)!.closest('[inert]')).toBeNull();
    pick(KIM);
    await act(async () => arrive());
    expect(blocked()).toBeNull();
    await user.click(cell('경남 창원시 가금류, 고객 없음'));
    expect(screen.getByRole('button', { name: '김가람 고객 넣기' })).toBeTruthy();
  });

  test('이름을 눌러 고객을 고르면 찾던 글은 비고, 누른 이름은 초점을 지킨다', async () => {
    const { user, screen, pick } = open();
    await user.type(screen.getByRole('searchbox', { name: '지역 이름 찾기' }), '김해');
    const picked = link(screen, '김가람')!;
    await user.click(picked);
    pick(KIM);
    expect(screen.getByText('김가람 고객을 넣을 지역과 품목을 고르세요')).toBeTruthy();
    const search = screen.getByRole('searchbox', { name: '지역 이름 찾기' });
    expect((search as HTMLInputElement).value).toBe('');
    expect(document.activeElement).toBe(picked);
    expect(picked.getAttribute('aria-current')).toBe('true');
  });

  test('다음 고객을 고르면 시도는 풀려 투찰한 지역이 모두 보이고, 켜 둔 빈 지역 보기는 남는다', async () => {
    const { user, screen, cell, pick } = open();
    await user.click(screen.getByRole('switch', { name: '빈 지역도 보기' }));
    await user.click(screen.getByRole('button', { name: '부산' }));
    await user.click(link(screen, '김가람')!);
    pick(KIM);
    expect(screen.getByRole('button', { name: '전체' }).getAttribute('aria-pressed')).toBe('true');
    expect(cell('경남 창원시 가금류, 고객 없음')).toBeTruthy();
    expect(
      screen.getByRole('switch', { name: '빈 지역도 보기' }).getAttribute('aria-checked')
    ).toBe('true');
  });

  test('시도를 고른 채 나갔다가 다른 시도의 지역을 눌러 들어와도 그 지역이 보인다', async () => {
    const { user, screen, cell, pick } = open(KIM);
    await user.click(screen.getByRole('button', { name: '부산' }));
    pick(KIM, '경남 창원시');
    expect(cell('경남 창원시 가금류, 고객 없음')).toBeTruthy();
    expect(screen.getByRole('button', { name: '전체' }).getAttribute('aria-pressed')).toBe('true');
  });

  test('지역을 눌러 들어와 다른 시도를 보다 나가도, 같은 지역을 다시 누르면 그 지역이 보인다', async () => {
    const { user, screen, cell, leaveAndReturn } = open(KIM, '경남 창원시');
    await user.click(screen.getByRole('button', { name: '부산' }));
    // 시도를 고르면 적혀 있던 지역 이름을 비운다. 남기면 그 시도에 없는 이름을 찾아 표가 빈다.
    const search = screen.getByRole('searchbox', { name: '지역 이름 찾기' }) as HTMLInputElement;
    expect(search.value).toBe('');
    expect(screen.queryByText('맞는 지역이 없어요')).toBeNull();
    await leaveAndReturn();
    expect(search.value).toBe('경남 창원시');
    expect(cell('경남 창원시 가금류, 고객 없음')).toBeTruthy();
  });

  test('넣지 못한 창을 연 채 뒤로 가 고객이 바뀌면 창이 닫히고, 다시 열면 앞 고객의 실패가 남지 않는다', async () => {
    refuses = true;
    const { user, screen, cell, press, pick } = open(KIM);
    await user.click(cell('경남 창원시 가금류, 고객 없음'));
    await press(screen.getByRole('button', { name: '김가람 고객 넣기' }));
    await screen.findByRole('alert');
    pick(LEE);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await user.click(cell('경남 창원시 가금류, 고객 없음'));
    expect(screen.getByRole('button', { name: '이든 고객 넣기' })).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('맨 위에 이름과 수가 나오고, 이름마다 그 고객을 고른 자리 화면으로 간다', () => {
    const { screen } = open(KIM);
    expect(screen.getByText('이용 중인데 맡은 지역이 없는 고객 2명')).toBeTruthy();
    expect(link(screen, '이든')?.getAttribute('href')).toBe('/admin/seats?customer=14');
    expect(link(screen, '김가람')?.getAttribute('aria-current')).toBe('true');
    expect(link(screen, '이든')?.getAttribute('aria-current')).toBeNull();
    // 이미 자리가 있는 고객은 없다.
    expect(link(screen, '홍길동')).toBeNull();
    const tools = screen.getByRole('searchbox', { name: '지역 이름 찾기' });
    expect(
      list(screen)!.compareDocumentPosition(tools) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  test('자리에 넣으면 이름이 빠지고, 모두 넣으면 다 있다고 말한다', async () => {
    occupied = [
      ...occupied,
      { areaCodeValueId: CHANGWON.codeValueId, item: '육류', accounts: [seatAccount('14', '이든')] }
    ];
    const { user, screen, cell, press } = open(KIM);
    expect(screen.getByText('이용 중인데 맡은 지역이 없는 고객 1명')).toBeTruthy();
    await user.click(cell('경남 창원시 가금류, 고객 없음'));
    await press(screen.getByRole('button', { name: '김가람 고객 넣기' }));
    await screen.findByText('이용 중인 고객은 모두 맡은 지역이 있어요');
    expect(list(screen)).toBeNull();
  });

  test('서버가 읽지 못했으면 다시 읽고, 그래도 못 읽으면 없다고 하지 않고 다시 시도하게 한다', async () => {
    losesUnplaced = true;
    const { user, screen } = open();
    await screen.findByText(/맡은 지역이 없는 고객.*못했/u);
    expect(screen.queryByText('이용 중인 고객은 모두 맡은 지역이 있어요')).toBeNull();
    expect(screen.getByRole('table')).toBeTruthy();
    // 다시 읽는 동안에도, 또 못 읽어도 누른 단추는 그 자리에 있다.
    const retry = screen.getByRole('button', { name: '다시 시도' });
    let release = () => {};
    unplacedHeld = new Promise((resolve) => (release = resolve));
    await user.click(retry);
    await waitFor(() => expect(retry.getAttribute('aria-busy')).toBe('true'));
    release();
    await waitFor(() => expect(retry.getAttribute('aria-busy')).toBeNull());
    expect(document.activeElement).toBe(retry);
    losesUnplaced = false;
    await user.click(retry);
    await waitFor(() => expect(link(screen, '김가람')).toBeTruthy());
    // 단추가 사라진 자리에서 초점을 잃지 않고 화면 제목으로 간다. 다음 Tab이 첫 이름이다.
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('heading', { name: '자리' }))
    );
  });
});

describe('자리 화면', () => {
  test('칸을 누르면 그 자리의 고객이 보이고, 고객을 찾아 넣으면 창과 표에 함께 나온다', async () => {
    const { user, screen, cell, press } = open();
    await user.click(cell('경남 김해시 육류, 홍길동'));
    const seat = screen.getByRole('dialog', { name: '경남 김해시 육류' });
    expect(within(seat).getByRole('list', { name: '들어 있는 고객' }).textContent).toContain(
      '홍길동'
    );

    await press(within(seat).getByRole('button', { name: '고객 넣기' }));
    const finder = within(seat).getByRole('searchbox', { name: '이름, 상호, 사업자번호로 찾기' });
    expect(document.activeElement).toBe(finder);
    await user.type(finder, '김가람');
    await Bun.sleep(doubleClickMs);
    await user.dblClick(await within(seat).findByRole('button', { name: '김가람, 고객 13 넣기' }));

    await within(seat).findByRole('button', { name: '김가람, 고객 13 빼기' });
    expect(within(seat).getByText('김가람 고객을 넣었어요').getAttribute('role')).toBe('status');
    expect(added).toEqual([
      { workspaceId: '13', areaCodeValueId: GIMHAE.codeValueId, item: '육류' }
    ]);
    expect(within(seat).queryByRole('button', { name: '김가람, 고객 13 넣기' })).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(finder));

    await press(within(seat).getByRole('button', { name: '닫기' }));
    await waitFor(() => expect(cell('경남 김해시 육류, 홍길동, 김가람')).toBeTruthy());
  });

  test('칸이나 빼기를 두 번 눌러도 둘째 누름이 막 열린 창의 단추에 닿지 않는다', async () => {
    const { user, screen, cell, press } = open(null, '김해');
    await user.click(cell('경남 김해시 가금류, 고객 없음'));
    await user.click(await screen.findByRole('button', { name: '김가람, 고객 13 넣기' }));
    expect(added).toEqual([]);
    await press(screen.getByRole('button', { name: '김가람, 고객 13 넣기' }));
    await screen.findByRole('button', { name: '김가람, 고객 13 빼기' });

    // 넣은 고객이 위 목록에 붙으면 아래 고객들이 한 줄씩 밀린다.
    await user.click(screen.getByRole('button', { name: '이든, 고객 14 넣기' }));
    expect(added).toHaveLength(1);

    await press(screen.getByRole('button', { name: '김가람, 고객 13 빼기' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: '빼기' }));
    expect(removed).toEqual([]);
  });

  test('시도를 고른 채 이름을 적으면 모든 시도에서 찾는다', async () => {
    const { user, screen } = open();
    await user.click(screen.getByRole('button', { name: '부산' }));
    await user.type(screen.getByRole('searchbox', { name: '지역 이름 찾기' }), '김해');
    await waitFor(() => expect(screen.getByRole('rowheader', { name: /김해시/u })).toBeTruthy());
    expect(screen.getByRole('button', { name: '전체' }).getAttribute('aria-pressed')).toBe('true');
  });

  test('좁은 폭에서 고른 품목은 표가 비었다가 다시 나와도 그대로다', async () => {
    const { user, screen } = open();
    const item = () => screen.getByRole('button', { name: '수산물' });
    await user.click(item());
    const search = screen.getByRole('searchbox', { name: '지역 이름 찾기' });
    await user.type(search, '없는 곳');
    await waitFor(() => expect(screen.queryByRole('rowheader')).toBeNull());
    await user.type(search, '{Backspace>4/}');
    await waitFor(() => expect(screen.getAllByRole('rowheader').length).toBeGreaterThan(0));
    expect(item().getAttribute('aria-pressed')).toBe('true');
  });

  test('빈 자리는 찾는 칸부터 열리고 이미 든 고객은 다시 넣을 수 없다', async () => {
    const { user, screen, cell, press } = open(null, '김해');
    await user.click(cell('경남 김해시 가금류, 고객 없음'));
    const seat = screen.getByRole('dialog', { name: '경남 김해시 가금류' });
    expect(seat.textContent).toContain('아직 고객이 없어요');
    expect(within(seat).queryByRole('button', { name: '고객 넣기' })).toBeNull();
    await press(await within(seat).findByRole('button', { name: '홍길동, 고객 12 넣기' }));
    await within(seat).findByText('이미 넣음');
  });

  test('고객을 고르고 들어오면 이름을 다시 찾지 않고 그 고객을 넣고 창이 닫힌다', async () => {
    const { user, screen, cell, press } = open(KIM);
    expect(screen.getByText(/김가람 고객을 넣을 지역과 품목/u)).toBeTruthy();
    await user.click(cell('경남 창원시 육류, 고객 없음'));
    expect(screen.queryByRole('searchbox', { name: '이름, 상호, 사업자번호로 찾기' })).toBeNull();
    await press(screen.getByRole('button', { name: '김가람 고객 넣기' }));
    await waitFor(() => expect(cell('경남 창원시 육류, 김가람')).toBeTruthy());
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(added).toEqual([
      { workspaceId: '13', areaCodeValueId: CHANGWON.codeValueId, item: '육류' }
    ]);
  });

  test('빼기는 어느 자리에서 누구를 빼는지 한 번 더 확인한 뒤에만 보낸다', async () => {
    const { user, screen, cell, press } = open(null, '김해');
    await user.click(cell('경남 김해시 육류, 홍길동'));
    await press(screen.getByRole('button', { name: '홍길동, 고객 12 빼기' }));
    const confirm = screen.getByRole('alertdialog', {
      name: '경남 김해시 육류 자리에서 홍길동 고객 빼기'
    });
    await press(within(confirm).getByRole('button', { name: '닫기' }));
    expect(removed).toEqual([]);

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    await press(screen.getByRole('button', { name: '홍길동, 고객 12 빼기' }));
    await press(within(screen.getByRole('alertdialog')).getByRole('button', { name: '빼기' }));
    await screen.findByText('아직 고객이 없어요');
    expect(removed).toEqual(['712']);
    await waitFor(() => expect(document.activeElement?.textContent).toBe('경남 김해시 육류'));
  });

  test('저장하지 못하면 창에서 말하고, 창을 닫았다 열면 그 말이 남지 않는다', async () => {
    refuses = true;
    const { user, screen, cell, press } = open(KIM);
    await user.click(cell('경남 창원시 육류, 고객 없음'));
    await press(screen.getByRole('button', { name: '김가람 고객 넣기' }));
    expect((await screen.findByRole('alert')).textContent).toBe('저장하지 못했어요');
    await press(screen.getByRole('button', { name: '닫기' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await user.click(cell('경남 창원시 육류, 고객 없음'));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('넣거나 뺀 뒤 답만 잃었으면 실패라고 하지 않는다', async () => {
    losesAnswer = true;
    const { user, screen, cell, press } = open(null, '김해');
    await user.click(cell('경남 김해시 가금류, 고객 없음'));
    await press(await screen.findByRole('button', { name: '김가람, 고객 13 넣기' }));
    await screen.findByRole('button', { name: '김가람, 고객 13 빼기' });
    expect(screen.queryByRole('alert')).toBeNull();

    await press(screen.getByRole('button', { name: '김가람, 고객 13 빼기' }));
    await press(within(screen.getByRole('alertdialog')).getByRole('button', { name: '빼기' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(removed).toHaveLength(1);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('빈 지역도 보면 공고 없는 지역은 접혀 있고 펼치면 나온다', async () => {
    const { user, screen } = open();
    await user.click(screen.getByRole('switch', { name: '빈 지역도 보기' }));
    const quiet = await screen.findByRole('button', {
      name: '최근 1년간 지역 전용 공고가 없는 지역 1곳'
    });
    expect(screen.queryByText('의령군')).toBeNull();
    await user.click(quiet);
    expect(screen.getByText('의령군')).toBeTruthy();
  });

  test('볼 권한이 없으면 표 대신 그 말을 한다', () => {
    const screen = render(
      <Route>
        <QueryClientProvider client={new QueryClient()}>
          <SeatsScreen initial={{ kind: 'forbidden' }} customer={null} initialQuery='' />
        </QueryClientProvider>
      </Route>
    );
    expect(screen.getByText('이 화면을 볼 권한이 없어요')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
  });
});
