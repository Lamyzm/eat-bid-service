import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';

import type {
  AccountPassCommandResult,
  bulkExtendAccountPasses,
  BulkAccountPassExtensionResult,
  OperatorCustomerListRead,
  OperatorCustomerSummary
} from '@/api/operator';
import {
  accountPassAfter,
  customerRow
} from '@/app/(admin)/admin/customers/__fixtures__/customers';

type Command = Parameters<typeof bulkExtendAccountPasses>[0];

/** 목록 답과 명령의 답을 시험이 정한 때에 준다. 늦게 온 답이 지금 화면을 건드리지 않는지 보려면 둘의 차례를 쥐고 있어야 한다. */
const real = await import('@/api/operator');
let lists: Record<string, (read: OperatorCustomerListRead) => void> = {};
let sent: Command[] = [];
let settle: { resolve: (result: BulkAccountPassExtensionResult) => void; reject: () => void };
/** 줄 연장의 답이다. 보통은 바로 저장된다. */
const savedRow = async (): Promise<AccountPassCommandResult> => ({
  kind: 'saved',
  accountPass: accountPassAfter()
});
let answerRow = savedRow;
/** 서버가 그린 화면을 다시 받은 횟수다. */
let serverReads = 0;
mock.module('@/api/operator', () => ({
  ...real,
  operatorQueries: {
    ...real.operatorQueries,
    customerList: (input: { readonly state: string }) => ({
      queryKey: ['operator', 'customers', 'list', input],
      queryFn: () =>
        new Promise((resolve) => {
          lists[input.state] = resolve;
        }),
      staleTime: Number.POSITIVE_INFINITY
    })
  },
  extendAccountPass: () => answerRow(),
  bulkExtendAccountPasses: (command: Command) => {
    sent.push(command);
    return new Promise((resolve, reject) => {
      settle = { resolve, reject: () => reject(new Error('보내지 못함')) };
    });
  }
}));
const navigation = await import('next/navigation');
mock.module('next/navigation', () => ({
  ...navigation,
  useRouter: () => ({ refresh: () => (serverReads += 1) })
}));

const { CustomersScreen } = await import('./customers-screen');

afterEach(cleanup);
beforeEach(() => {
  lists = {};
  sent = [];
  answerRow = savedRow;
  serverReads = 0;
});

const named = (workspaceId: string, text: string) =>
  customerRow({ workspaceId, name: { kind: 'operator', text } });

const read = (items: OperatorCustomerSummary[]): OperatorCustomerListRead => ({
  kind: 'customers',
  response: {
    items,
    total: items.length,
    page: 1,
    pageSize: 50,
    counts: {
      all: 3,
      new: 0,
      active: 3,
      ending: 1,
      expired: 0,
      noValue: 0,
      over: 0,
      noArea: 0,
      unobserved: 0
    },
    asOf: '2026-12-30T01:00:00Z'
  }
});

const customers = [named('7', '이나래'), named('8', '김가온')];

function show(trialWorkspaceId: string | null = null) {
  const user = userEvent.setup();
  const screen = render(
    <NuqsTestingAdapter hasMemory>
      <QueryClientProvider client={new QueryClient()}>
        <CustomersScreen
          initial={read(customers)}
          initialSearch={{ state: 'all', changed: 'all', sort: 'ends', page: 1 }}
          trialWorkspaceId={trialWorkspaceId}
        />
      </QueryClientProvider>
    </NuqsTestingAdapter>
  );
  // 넓은 표와 좁은 카드가 함께 있어 같은 고객의 고르기 칸이 둘이다. 어느 쪽을 눌러도 같다.
  const pick = (name: string) =>
    user.click(screen.getAllByRole('checkbox', { name: new RegExp(name, 'u') })[0]!);
  const send = async () => {
    await user.click(screen.getByRole('combobox', { name: '사유' }));
    await user.click(await screen.findByRole('option', { name: '입금' }));
    await user.click(screen.getByRole('button', { name: /^연장 선택한/u }));
    await waitFor(() => expect(sent.length).toBeGreaterThan(0));
  };
  const showEnding = () => user.click(screen.getByRole('button', { name: /만료 7일 전/u }));
  const reread = async (items = customers) => {
    await waitFor(() => expect(Object.keys(lists).length).toBeGreaterThan(0));
    await act(async () => {
      for (const answer of Object.values(lists)) answer(read(items));
    });
  };
  // 저장한 뒤에는 목록을 다시 읽고 나서 결과를 보인다. 다시 읽은 목록은 같은 두 고객이다.
  const finish = async (items: BulkAccountPassExtensionResult['items']) => {
    await act(async () => settle.resolve({ requestId: sent.at(-1)!.requestId, items }));
    await reread();
  };
  const fail = async () => {
    await act(async () => settle.reject());
    await screen.findByRole('button', { name: /^다시 시도 선택한/u });
  };
  const rowExtend = (name: string) =>
    screen.getAllByRole('button', { name: new RegExp(`^3달 연장.*${name}`, 'u') })[0]!;
  const bar = () => screen.getByRole('region', { name: '일괄 연장' }).textContent;
  return { user, screen, pick, send, showEnding, reread, finish, fail, rowExtend, bar };
}

const extended = (workspaceId: string) => ({
  kind: 'extended' as const,
  workspaceId,
  previousEndsAt: '2027-01-31T15:00:00Z',
  endsAt: '2027-04-30T15:00:00Z'
});

describe('체험 계정으로 가는 길', () => {
  test('체험 계정이 있으면 목록 아래 링크가 그 계정의 화면을 열고, 없으면 링크가 없다', () => {
    const { screen } = show('99');
    const link = screen.getByRole('link', { name: '체험 계정' });
    expect(link.getAttribute('href')).toBe('/admin/customers/99');
    const list = screen.getByRole('list', { name: '고객' });
    expect(list.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    cleanup();
    expect(show().screen.queryByRole('link', { name: '체험 계정' })).toBeNull();
  });
});

describe('좁은 화면의 고객 카드', () => {
  test('머리글이 없으므로 카드마다 수 앞에 사업장이라고 적는다', () => {
    const { screen } = show();
    const cards = within(screen.getByRole('list', { name: '고객' }));
    expect(cards.getAllByText('사업장').length).toBe(customers.length);
  });
});

describe('고객 목록의 일괄 연장', () => {
  test('조건을 바꾸고 새 목록을 기다리는 동안 고른 앞 목록의 고객은 새 목록에 없으면 고른 것이 아니다', async () => {
    const { screen, pick, showEnding } = show();
    await showEnding();
    await pick('이나래');
    await waitFor(() => expect(lists.ending).toBeDefined());
    await act(async () => lists.ending!(read([named('9', '강찬솔')])));
    await waitFor(() => expect(screen.getAllByText('강찬솔').length).toBeGreaterThan(0));
    expect(screen.queryByRole('region', { name: '일괄 연장' })).toBeNull();
  });

  test('보내는 동안 조건을 바꿔도 연장하지 못한 고객을 이름으로 말한다', async () => {
    const { screen, pick, send, showEnding, finish } = show();
    await pick('이나래');
    await send();
    await showEnding();
    expect(screen.getByRole('region', { name: '일괄 연장' }).textContent).toContain(
      '고객 1명 선택'
    );
    await finish([{ kind: 'not-found', workspaceId: '7' }]);
    await waitFor(() => expect(screen.getByText(/연장하지 못했/u)).toBeTruthy());
    expect(screen.getByText('이나래', { selector: '[data-slot=bulk-result] *' })).toBeTruthy();
  });

  test('결과를 닫으면 그사이 고른 고객으로 이어서 연장하고, 성공한 뒤의 연장은 새 요청이다', async () => {
    const { user, screen, pick, send, finish } = show();
    await pick('이나래');
    await send();
    await finish([extended('7')]);
    await screen.findByRole('button', { name: '닫기' });
    await pick('김가온');
    await user.click(screen.getByRole('button', { name: '닫기' }));
    expect(screen.getByRole('region', { name: '일괄 연장' }).textContent).toContain(
      '고객 1명 선택'
    );
    await send();
    await waitFor(() => expect(sent.length).toBe(2));
    expect(sent[1]?.workspaceIds).toEqual(['8']);
    expect(sent[1]?.requestId).not.toBe(sent[0]?.requestId);
  });

  test('보내지 못한 묶음은 조건을 바꿔도 이름과 함께 남아 있고, 다시 보내면 같은 요청 id를 쓴다', async () => {
    const { user, screen, pick, send, showEnding, fail } = show();
    await pick('이나래');
    await send();
    await fail();
    await showEnding();
    expect(screen.getByRole('alert').textContent).toBe('연장하지 못했어요 · 이나래');
    await user.click(screen.getByRole('button', { name: /^다시 시도 선택한 고객 1명/u }));
    await waitFor(() => expect(sent.length).toBe(2));
    expect(sent[1]?.workspaceIds).toEqual(['7']);
    expect(sent[1]?.requestId).toBe(sent[0]?.requestId);
  });

  test('연장을 더블클릭해도 한 번만 보내고, 보내지 못했으면 그 요청 id로 다시 보낸다', async () => {
    const { user, screen, pick, fail } = show();
    await pick('이나래');
    await user.click(screen.getByRole('combobox', { name: '사유' }));
    await user.click(await screen.findByRole('option', { name: '입금' }));
    const submit = screen.getByRole('button', { name: /^연장 선택한/u });
    await act(async () => {
      submit.click();
      submit.click();
    });
    await waitFor(() => expect(sent.length).toBeGreaterThan(0));
    expect(sent.length).toBe(1);
    await fail();
    await user.click(screen.getByRole('button', { name: /^다시 시도 선택한/u }));
    await waitFor(() => expect(sent.length).toBe(2));
    expect(sent[1]?.requestId).toBe(sent[0]?.requestId);
  });

  test('보내지 못한 뒤 고객을 더 골라도 답을 받을 때까지는 같은 요청 id라 이미 연장된 고객이 두 번 연장되지 않는다', async () => {
    const { screen, pick, send, fail, bar } = show();
    await pick('이나래');
    await send();
    await fail();
    await pick('김가온');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(bar()).toContain('고객 2명 선택');
    await send();
    await waitFor(() => expect(sent.length).toBe(2));
    expect(sent[1]?.workspaceIds.toSorted()).toEqual(['7', '8']);
    expect(sent[1]?.requestId).toBe(sent[0]?.requestId);
  });

  test('보내지 못한 뒤 줄에서 연장한 고객은 다시 시도에서 빠지고, 모두 빠지면 도구 줄로 돌아온다', async () => {
    const { user, screen, pick, send, fail, rowExtend, bar } = show();
    await pick('이나래');
    await pick('김가온');
    await send();
    await fail();
    await user.click(rowExtend('이나래'));
    await waitFor(() => expect(bar()).toContain('고객 1명 선택'));
    await user.click(screen.getByRole('button', { name: /^다시 시도 선택한 고객 1명/u }));
    await waitFor(() => expect(sent.length).toBe(2));
    expect(sent[1]?.workspaceIds).toEqual(['8']);
    await fail();
    await user.click(rowExtend('김가온'));
    await screen.findAllByRole('searchbox', { name: '고객 찾기' });
  });

  test('보내는 동안 그 고객의 줄에서는 연장할 수 없고 다른 고객은 연장할 수 있다', async () => {
    const { pick, send, rowExtend } = show();
    await pick('이나래');
    await send();
    expect(rowExtend('이나래').getAttribute('aria-disabled')).toBe('true');
    expect(rowExtend('김가온').getAttribute('aria-disabled')).not.toBe('true');
  });

  test('보내지 못하면 목록 자료만 다시 읽어, 답만 잃고 연장된 고객은 새 만료일로 보이고 다시 보낼 줄은 남는다', async () => {
    const { pick, send, fail, reread, bar } = show();
    await pick('이나래');
    await send();
    await fail();
    await reread();
    expect(serverReads).toBe(0);
    expect(bar()).toContain('다시 시도');
  });

  test('결과를 닫은 뒤 다른 조건을 눌러도 초점이 찾기 칸으로 옮겨 가지 않는다', async () => {
    const { user, screen, pick, send, finish, showEnding } = show();
    await pick('이나래');
    await send();
    await finish([extended('7')]);
    await screen.findByRole('button', { name: '닫기' });
    await pick('김가온');
    await user.click(screen.getByRole('button', { name: '닫기' }));
    await showEnding();
    expect(document.activeElement?.textContent).toContain('만료 7일 전');
  });

  test('조건을 바꾸고 새 목록보다 연장 답이 먼저 와도 새 목록은 서버 차례 그대로다', async () => {
    const { screen, pick, send, showEnding, reread } = show();
    await pick('이나래');
    await send();
    await showEnding();
    await act(async () =>
      settle.resolve({ requestId: sent[0]!.requestId, items: [extended('7')] })
    );
    await reread([named('9', '강찬솔'), named('10', '도하준'), named('7', '이나래')]);
    await waitFor(() => expect(screen.getAllByText('강찬솔').length).toBeGreaterThan(0));
    const cards = screen.getByRole('list', { name: '고객' });
    const order = [...cards.children].map((card) => card.querySelector('a')?.textContent);
    expect(order).toEqual(['강찬솔', '도하준', '이나래']);
  });

  test('줄에서 연장을 누른 고객은 그 답을 기다리는 동안에도 일괄 연장에 들어가지 않는다', async () => {
    const { user, pick, send, rowExtend } = show();
    answerRow = () => new Promise(() => {});
    await pick('이나래');
    await pick('김가온');
    await user.click(rowExtend('이나래'));
    await send();
    expect(sent[0]?.workspaceIds).toEqual(['8']);
  });

  test('줄의 연장이 실패하면 목록을 다시 읽어, 답만 잃고 연장된 고객이 새 만료일로 보이게 한다', async () => {
    const { user, rowExtend } = show();
    answerRow = async () => {
      throw new Error('답을 받지 못함');
    };
    await user.click(rowExtend('이나래'));
    await waitFor(() => expect(lists.all).toBeDefined());
    expect(serverReads).toBe(0);
  });

  test('결과를 닫은 뒤 마지막으로 고른 고객을 줄에서 연장해도 초점은 누른 단추에 남는다', async () => {
    const { user, screen, pick, send, finish, rowExtend } = show();
    await pick('이나래');
    await send();
    await finish([extended('7')]);
    await screen.findByRole('button', { name: '닫기' });
    await pick('김가온');
    await user.click(screen.getByRole('button', { name: '닫기' }));
    await user.click(rowExtend('김가온'));
    await screen.findAllByRole('searchbox', { name: '고객 찾기' });
    expect(document.activeElement?.getAttribute('aria-label')).toContain('김가온');
  });

  test('줄에서 연장한 고객은 고른 것에서 빠져 일괄 연장이 한 번 더 연장하지 않는다', async () => {
    const { user, pick, rowExtend, bar } = show();
    await pick('이나래');
    await pick('김가온');
    await user.click(rowExtend('이나래'));
    await waitFor(() => expect(bar()).toContain('고객 1명 선택'));
  });
});
