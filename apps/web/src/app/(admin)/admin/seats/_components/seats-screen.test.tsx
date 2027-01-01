import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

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
          // 답이 한 박자 늦어야 읽는 동안의 화면이 그려진다.
          await Bun.sleep(30);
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

afterEach(cleanup);
beforeEach(() => {
  occupied = seatsResponse().occupied;
  added = [];
  removed = [];
  losesAnswer = false;
  refuses = false;
  losesUnplaced = false;
});

const KIM: PickedCustomer = {
  workspaceId: '13',
  name: { kind: 'operator', text: '김가람' },
  pastBidAreas: [{ areaCodeValueId: CHANGWON.codeValueId, businessCount: 2 }]
};

function open(customer: PickedCustomer | null = null, initialQuery = '') {
  const user = userEvent.setup();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = (picked: PickedCustomer | null) => (
    <QueryClientProvider client={client}>
      <SeatsScreen
        initial={{ kind: 'seats', response: seatsResponse({ occupied }) }}
        unplaced={losesUnplaced ? null : customerList({ state: 'no-area' })}
        customer={picked}
        initialQuery={initialQuery}
      />
    </QueryClientProvider>
  );
  const screen = render(view(customer));
  /** 주소의 고객이 바뀌면 route가 같은 화면에 다른 고객을 준다. */
  const pick = (picked: PickedCustomer) => screen.rerender(view(picked));
  const cell = (name: string) => screen.getByRole('button', { name });
  /** 창이 막 바뀐 뒤의 누름은 두 번 누르기로 보고 버린다. 사람처럼 그 시간이 지난 뒤에 누른다. */
  const press = async (button: HTMLElement) => {
    await Bun.sleep(doubleClickMs);
    await user.click(button);
  };
  return { user, screen, cell, press, pick };
}

describe('맡은 지역이 없는 고객', () => {
  const list = (screen: ReturnType<typeof open>['screen']) =>
    screen.queryByRole('list', { name: '맡은 지역이 없는 고객' });
  const link = (screen: ReturnType<typeof open>['screen'], name: string) =>
    screen.queryByRole('link', { name: `${name}, 맡은 지역 정하기` });

  test('이름을 눌러 고객을 고르면 찾던 글은 비고, 누른 이름은 초점을 지킨다', async () => {
    const { user, screen, pick } = open();
    await user.type(screen.getByRole('searchbox', { name: '지역 이름 찾기' }), '김해');
    const picked = link(screen, '김가람')!;
    picked.focus();
    pick(KIM);
    expect(screen.getByText('김가람 고객을 넣을 지역과 품목을 고르세요')).toBeTruthy();
    const search = screen.getByRole('searchbox', { name: '지역 이름 찾기' });
    expect((search as HTMLInputElement).value).toBe('');
    expect(document.activeElement).toBe(picked);
    expect(picked.getAttribute('aria-current')).toBe('true');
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
    await user.click(retry);
    await waitFor(() => expect(retry.getAttribute('aria-busy')).toBe('true'));
    await waitFor(() => expect(retry.getAttribute('aria-busy')).toBeNull());
    expect(document.activeElement).toBe(retry);
    losesUnplaced = false;
    await user.click(retry);
    await waitFor(() => expect(link(screen, '김가람')).toBeTruthy());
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
      <QueryClientProvider client={new QueryClient()}>
        <SeatsScreen
          initial={{ kind: 'forbidden' }}
          unplaced={{ kind: 'forbidden' }}
          customer={null}
          initialQuery=''
        />
      </QueryClientProvider>
    );
    expect(screen.getByText('이 화면을 볼 권한이 없어요')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
  });
});
