import { describe, expect, mock, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { operatorQueryKeys, type OperatorFirmV1Response } from '@/api/operator';
import { callFirm, callListResponse } from '@/app/(admin)/admin/firms/__fixtures__/calls';
import { phoneServer } from '@/app/(admin)/admin/firms/__fixtures__/phone-server';
import { Toaster } from '@/shared/ui/notify';

import { presentCallList } from '../_call-list/utils/present-call-list';

const real = await import('@/api/operator');
const server = phoneServer();
mock.module('@/api/operator', () => ({ ...real, ...server.commands }));

const navigation = await import('next/navigation');
mock.module('next/navigation', () => ({ ...navigation, useRouter: () => ({}) }));

const { PickedFirmTiles } = await import('./picked-firm-tiles');

const finding = (screen: ReturnType<typeof render>) =>
  screen.queryAllByRole('region', { name: '전화번호 찾기' }).length > 0;

/** 번호 칸은 사업자번호, 상호, 지역만 읽는다. */
const ABOUT = {
  firm: { supplierPartyId: '1', supplierLabel: '예시푸드', businessNumber: '9000010023' },
  region: null
} as OperatorFirmV1Response;

function show() {
  server.reset([]);
  const found = mock(() => {});
  const client = new QueryClient();
  client.setQueryData(operatorQueryKeys.firmPhones('1'), { supplierPartyId: '1', phones: [] });
  client.setQueryData(operatorQueryKeys.firm('1'), { kind: 'firm', response: ABOUT });
  const tiles = (over: Parameters<typeof callFirm>[1]) => (
    <QueryClientProvider client={client}>
      <PickedFirmTiles
        picked={{
          kind: 'shown',
          firm: presentCallList(callListResponse({ firms: [callFirm('1', over)] }))[0]!,
          at: 1
        }}
        of={1}
        areas={[]}
        periodName={null}
        holding={false}
        onHold={mock()}
        onNext={mock()}
        onFound={found}
      />
      <Toaster />
    </QueryClientProvider>
  );
  const screen = render(tiles({ phone: null }));
  return {
    screen,
    found,
    user: userEvent.setup(),
    /** 번호가 정해진 통화 목록을 다시 읽은 것과 같다. */
    numberFound: () => screen.rerender(tiles({})),
    pickAnother: () =>
      screen.rerender(
        <QueryClientProvider client={client}>
          <Toaster />
        </QueryClientProvider>
      ),
    cell: (name: string) => within(screen.getByRole('listitem', { name }))
  };
}

describe('전화할 곳에서 고른 업체의 칸들', () => {
  test('한 칸을 저장해 번호가 정해져도 다른 칸에 적던 번호와 견줄 사업자번호가 남고, 그 번호까지 저장하면 낙찰 칸으로 돌아간다', async () => {
    const { screen, cell, user, found, numberFound } = show();
    await user.type(cell('네이버 지도').getByRole('textbox'), '0420000002');
    await user.type(cell('비즈노').getByRole('textbox'), '0420000001');
    await user.click(cell('비즈노').getByRole('button', { name: '저장' }));
    expect(await cell('비즈노').findByText('전화 걸 번호')).toBeTruthy();
    numberFound();
    expect(cell('네이버 지도').getByRole<HTMLInputElement>('textbox').value).toBe('0420000002');
    expect(screen.getByText('900-00-10023')).toBeTruthy();
    expect(found).not.toHaveBeenCalled();

    await waitFor(() =>
      expect(
        cell('네이버 지도').getByRole('button', { name: '저장' }).getAttribute('aria-disabled')
      ).not.toBe('true')
    );
    await user.click(cell('네이버 지도').getByRole('button', { name: '저장' }));
    await waitFor(() => expect(finding(screen)).toBe(false));
    expect(screen.queryAllByText('900-00-10023')).toHaveLength(0);
    expect(found).toHaveBeenCalledTimes(1);
  });

  test('적던 글을 모두 지우고 떠난 칸은 적던 번호로 세지 않는다', async () => {
    const { screen, cell, user, numberFound } = show();
    const naver = cell('네이버 지도').getByRole('textbox');
    await user.type(naver, '042');
    await user.clear(naver);
    await user.tab();
    numberFound();
    expect(finding(screen)).toBe(false);
  });

  test('저장하는 사이 다른 업체를 고르면 저장하지 못한 것을 업체 이름과 함께 알린다', async () => {
    const { screen, cell, user, pickAnother } = show();
    const { promise, reject } = Promise.withResolvers<void>();
    server.answerAfter(promise);
    await user.type(cell('비즈노').getByRole('textbox'), '0420000001');
    await user.click(cell('비즈노').getByRole('button', { name: '저장' }));
    pickAnother();
    reject(new Error('연결이 끊겼다'));
    expect((await screen.findByRole('alert')).textContent).toBe(
      '예시푸드 1 번호를 저장하지 못했어요'
    );
  });
});
