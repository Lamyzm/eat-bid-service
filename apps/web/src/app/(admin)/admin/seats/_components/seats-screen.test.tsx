import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type {
  OperatorSeatAccount,
  OperatorSeatPlace,
  OperatorSeatsRead,
  OperatorSeatsV1Response
} from '@/api/operator';
import { customerRow } from '@/app/(admin)/admin/customers/__fixtures__/customers';

import { CHANGWON, GIMHAE, seatAccount, seatsResponse } from '../__fixtures__/seats';
import type { PickedCustomer } from '../_utils/picked-customer';

type Added = OperatorSeatPlace & { readonly workspaceId: string };

/** 서버가 든 자리다. 넣기와 빼기가 이것을 바꾸고, 화면은 다시 읽어 안다. */
let occupied: OperatorSeatsV1Response['occupied'];
let added: Added[];
let removed: string[];
/** 켜면 서버가 저장한 뒤 답만 잃는다. */
let losesAnswer: boolean;
let refuses: boolean;
const NAMES: Record<string, string> = { '12': '홍길동', '13': '김가람', '14': '이든' };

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
    customerList: (input: { readonly q?: string }) => ({
      queryKey: ['operator', 'customers', 'list', input],
      queryFn: async () => {
        const items = Object.entries(NAMES)
          .filter(([, text]) => text.includes(input.q ?? ''))
          .map(([workspaceId, text]) =>
            customerRow({ workspaceId, name: { kind: 'operator', text } })
          );
        return { kind: 'customers', response: { items, total: items.length } };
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
});

const KIM: PickedCustomer = {
  workspaceId: '13',
  name: { kind: 'operator', text: '김가람' },
  pastBidAreas: [{ areaCodeValueId: CHANGWON.codeValueId, businessCount: 2 }]
};

function open(customer: PickedCustomer | null = null, initialQuery = '') {
  const user = userEvent.setup();
  const screen = render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <SeatsScreen
        initial={{ kind: 'seats', response: seatsResponse({ occupied }) }}
        customer={customer}
        initialQuery={initialQuery}
      />
    </QueryClientProvider>
  );
  const cell = (name: string) => screen.getByRole('button', { name });
  return { user, screen, cell };
}

describe('자리 화면', () => {
  test('칸을 누르면 그 자리의 고객이 보이고, 고객을 찾아 넣으면 창과 표에 함께 나온다', async () => {
    const { user, screen, cell } = open();
    await user.click(cell('경남 김해시 육류, 홍길동'));
    const seat = screen.getByRole('dialog', { name: '경남 김해시 육류' });
    expect(within(seat).getByRole('list', { name: '들어 있는 고객' }).textContent).toContain(
      '홍길동'
    );

    await user.click(within(seat).getByRole('button', { name: '고객 넣기' }));
    const finder = within(seat).getByRole('searchbox', { name: '이름이나 업체명으로 찾기' });
    expect(document.activeElement).toBe(finder);
    await user.type(finder, '김가람');
    await user.dblClick(await within(seat).findByRole('button', { name: '김가람 넣기' }));

    await within(seat).findByRole('button', { name: '김가람 빼기' });
    expect(added).toEqual([
      { workspaceId: '13', areaCodeValueId: GIMHAE.codeValueId, item: '육류' }
    ]);
    expect(within(seat).queryByRole('button', { name: '김가람 넣기' })).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(finder));

    await user.click(within(seat).getByRole('button', { name: '닫기' }));
    await waitFor(() => expect(cell('경남 김해시 육류, 홍길동, 김가람')).toBeTruthy());
  });

  test('빈 자리는 찾는 칸부터 열리고 이미 든 고객은 다시 넣을 수 없다', async () => {
    const { user, screen, cell } = open(null, '김해');
    await user.click(cell('경남 김해시 가금류, 고객 없음'));
    const seat = screen.getByRole('dialog', { name: '경남 김해시 가금류' });
    expect(seat.textContent).toContain('아직 고객이 없어요');
    expect(within(seat).queryByRole('button', { name: '고객 넣기' })).toBeNull();
    await user.click(await within(seat).findByRole('button', { name: '홍길동 넣기' }));
    await within(seat).findByText('이미 넣음');
  });

  test('고객을 고르고 들어오면 이름을 다시 찾지 않고 그 고객을 넣고 창이 닫힌다', async () => {
    const { user, screen, cell } = open(KIM);
    expect(screen.getByText(/김가람 고객이 맡을 지역과 품목/u)).toBeTruthy();
    await user.click(cell('경남 창원시 육류, 고객 없음'));
    expect(screen.queryByRole('searchbox', { name: '이름이나 업체명으로 찾기' })).toBeNull();
    await user.click(screen.getByRole('button', { name: '김가람 고객 넣기' }));
    await waitFor(() => expect(cell('경남 창원시 육류, 김가람')).toBeTruthy());
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(added).toEqual([
      { workspaceId: '13', areaCodeValueId: CHANGWON.codeValueId, item: '육류' }
    ]);
  });

  test('빼기는 어느 자리에서 누구를 빼는지 한 번 더 확인한 뒤에만 보낸다', async () => {
    const { user, screen, cell } = open(null, '김해');
    await user.click(cell('경남 김해시 육류, 홍길동'));
    await user.click(screen.getByRole('button', { name: '홍길동 빼기' }));
    const confirm = screen.getByRole('alertdialog', {
      name: '경남 김해시 육류에서 홍길동 고객 빼기'
    });
    await user.click(within(confirm).getByRole('button', { name: '닫기' }));
    expect(removed).toEqual([]);

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    await user.click(screen.getByRole('button', { name: '홍길동 빼기' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: '빼기' }));
    await screen.findByText('아직 고객이 없어요');
    expect(removed).toEqual(['712']);
    await waitFor(() => expect(document.activeElement?.textContent).toBe('경남 김해시 육류'));
  });

  test('저장하지 못하면 창에서 말하고, 창을 닫았다 열면 그 말이 남지 않는다', async () => {
    refuses = true;
    const { user, screen, cell } = open(KIM);
    await user.click(cell('경남 창원시 육류, 고객 없음'));
    await user.click(screen.getByRole('button', { name: '김가람 고객 넣기' }));
    expect((await screen.findByRole('alert')).textContent).toBe('저장하지 못했어요');
    await user.click(screen.getByRole('button', { name: '닫기' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await user.click(cell('경남 창원시 육류, 고객 없음'));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('답만 잃고 저장된 고객은 실패라고 하지 않는다', async () => {
    losesAnswer = true;
    const { user, screen, cell } = open(null, '김해');
    await user.click(cell('경남 김해시 가금류, 고객 없음'));
    await user.click(await screen.findByRole('button', { name: '김가람 넣기' }));
    await screen.findByRole('button', { name: '김가람 빼기' });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('빈 지역도 보면 공고 없는 지역은 접혀 있고 펼치면 나온다', async () => {
    const { user, screen } = open();
    await user.click(screen.getByRole('switch', { name: '빈 지역도 보기' }));
    const quiet = await screen.findByRole('button', { name: '최근 1년 공고가 없는 지역 1곳' });
    expect(screen.queryByText('의령군')).toBeNull();
    await user.click(quiet);
    expect(screen.getByText('의령군')).toBeTruthy();
  });

  test('볼 권한이 없으면 표 대신 그 말을 한다', () => {
    const screen = render(
      <QueryClientProvider client={new QueryClient()}>
        <SeatsScreen initial={{ kind: 'forbidden' }} customer={null} initialQuery='' />
      </QueryClientProvider>
    );
    expect(screen.getByText('이 화면을 볼 권한이 없어요')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
  });
});
