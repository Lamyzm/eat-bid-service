import { afterEach, describe, expect, mock, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NuqsTestingAdapter, type UrlUpdateEvent } from 'nuqs/adapters/testing';

import type { OperatorValueOrderBoardRead, OperatorValueOrderNotice } from '@/api/operator';
import {
  assignment,
  board,
  emptySummary,
  notice,
  rate,
  won
} from '@/app/(admin)/admin/value-orders/__fixtures__/value-orders';
import type { ValueOrderSearch } from '@/app/(admin)/admin/value-orders/_utils/value-order-search';

/** 실패 자리의 `다시 시도`가 라우터를 찾는다. 이 시험은 화면을 옮기지 않으므로 라우터만 세운다. */
const navigation = await import('next/navigation');
mock.module('next/navigation', () => ({ ...navigation, useRouter: () => ({ refresh: () => {} }) }));

/**
 * 처음 읽은 답은 `initial*`로 넣는다. 그 뒤의 읽기는 모두 실패하는 서버로 둔다. `fetch`를 바꾸지 않고 조회 자체를 바꾸는 까닭은, 다른 시험 파일이
 * `browserRequest`를 끝나지 않는 대역으로 바꿔 두면 bun이 같은 실행의 뒤 파일에도 남겨 `fetch`까지 닿지 않기 때문이다.
 */
const operator = await import('@/api/operator');
const { createOperatorQueries } = await import('@/api/operator/queries');
const unreachable = (async () => {
  throw new TypeError('연결하지 못함');
}) as unknown as Parameters<typeof createOperatorQueries>[0];
mock.module('@/api/operator', () => ({
  ...operator,
  operatorQueries: createOperatorQueries(unreachable)
}));

const { ValueOrdersScreen } = await import('./value-orders-screen');

afterEach(cleanup);

const search: ValueOrderSearch = {
  tab: 'business',
  month: null,
  area: null,
  business: null,
  multiple: false
};

function show(input: {
  readonly read: OperatorValueOrderBoardRead;
  readonly search?: Partial<ValueOrderSearch>;
  readonly notices?: readonly OperatorValueOrderNotice[];
}) {
  const onUrlUpdate = mock((_event: UrlUpdateEvent) => {});
  const initial = { ...search, ...input.search };
  const { notices } = input;
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Number.POSITIVE_INFINITY } }
  });
  const screen = render(
    <NuqsTestingAdapter
      hasMemory
      searchParams={initial.tab === 'business' ? {} : { tab: initial.tab }}
      onUrlUpdate={onUrlUpdate}
    >
      <QueryClientProvider client={client}>
        <ValueOrdersScreen
          initialSearch={initial}
          initialBoard={input.read}
          initialNotices={
            notices === undefined
              ? null
              : {
                  kind: 'notices',
                  response: {
                    asOf: '2026-12-25T03:00:00Z',
                    month: '2026-12',
                    total: notices.length,
                    notices: [...notices]
                  }
                }
          }
        />
      </QueryClientProvider>
    </NuqsTestingAdapter>
  );
  return { onUrlUpdate, screen };
}

describe('값 배정 화면 상태', () => {
  test('배정이 한 건도 없으면 표 대신 언제 나오는지 말한다', () => {
    const { screen } = show({
      read: {
        kind: 'board',
        response: board({ firstMonth: null, summary: emptySummary, businesses: [], areas: [] })
      }
    });
    expect(screen.getByText('아직 값이 나간 공고가 없어요')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByRole('tab')).toBeNull();
  });

  test('이 달에만 배정이 없으면 다른 달을 고를 자리를 남긴다', () => {
    const { screen } = show({
      read: {
        kind: 'board',
        response: board({ summary: emptySummary, businesses: [], areas: [] })
      }
    });
    expect(screen.getByText('이달에는 값이 나간 공고가 없어요')).toBeTruthy();
    expect(screen.getByRole('combobox', { name: '기간' })).toBeTruthy();
  });

  test('운영자 권한이 없으면 배정 숫자를 하나도 그리지 않는다', () => {
    const { screen } = show({ read: { kind: 'forbidden' } });
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByText('값이 나간 공고')).toBeNull();
  });
});

describe('값 배정 화면 조작', () => {
  test('사업장 줄을 누르면 그 사업장의 공고 탭으로 간다', async () => {
    const { onUrlUpdate, screen } = show({ read: { kind: 'board', response: board() } });
    const table = screen.getByRole('table', { name: '사업장마다 받은 값' });
    await userEvent.setup().click(within(table).getByRole('button', { name: '가나푸드' }));
    await waitFor(() =>
      expect(onUrlUpdate.mock.calls.at(-1)?.[0].queryString).toBe('?tab=notice&business=11')
    );
    // 누른 줄이 사라지므로 초점은 새로 고른 탭에 있다.
    expect(screen.getByRole('tab', { name: '공고' })).toBe(document.activeElement as HTMLElement);
  });

  test('공고를 읽지 못하면 빈 표 대신 실패를 알리고 다시 시도하게 한다', async () => {
    const { screen } = show({ read: { kind: 'board', response: board() } });
    await userEvent.setup().click(screen.getByRole('tab', { name: '공고' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('공고를 불러오지 못했어요');
    expect(within(alert).getByRole('button')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByText(/줄을 누르면/)).toBeNull();
  });

  test('공고를 펼치면 넣은 금액이 배정한 값과 다를 때만 함께 보인다', async () => {
    const { screen } = show({
      read: { kind: 'board', response: board() },
      search: { tab: 'notice' },
      notices: [
        notice({
          result: { state: 'other-won' },
          assignments: [
            assignment({
              result: 'below-floor',
              bid: { rate: rate('87.0000'), amount: won('870000.00'), sameAsAssigned: false }
            }),
            assignment({
              registeredBusinessId: '12',
              label: '다라식품',
              sequence: 2,
              result: 'other-won',
              bid: { rate: rate('89.5000'), amount: won('895000.00'), sameAsAssigned: true }
            })
          ]
        })
      ]
    });
    const row = screen.getByRole('button', { name: '시험학교 김치류' });
    expect(row.getAttribute('aria-expanded')).toBe('false');
    await userEvent.setup().click(row);
    expect(row.getAttribute('aria-expanded')).toBe('true');
    const detail = screen.getByRole('table', { name: '사업장마다 받은 값과 결과' });
    expect(within(detail).getByText('하한미달')).toBeTruthy();
    expect(
      within(detail)
        .getAllByText(/넣은 금액/)
        .map((node) => node.textContent)
    ).toEqual(['넣은 금액 870,000원 (87.000%)']);
  });
});
