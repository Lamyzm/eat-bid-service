import { describe, expect, mock, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { operatorQueryKeys, type OperatorFirmV1Response } from '@/api/operator';
import { callFirm } from '@/app/(admin)/admin/firms/__fixtures__/calls';
import { phoneServer } from '@/app/(admin)/admin/firms/__fixtures__/phone-server';
import { Toaster } from '@/shared/ui/notify';

const real = await import('@/api/operator');
const server = phoneServer();
mock.module('@/api/operator', () => ({ ...real, ...server.commands }));

const { PhoneFinderTile } = await import('./phone-finder-tile');

/** 이 판은 사업자번호, 상호, 지역만 읽는다. */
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
  const tile = (missing: boolean) => (
    <QueryClientProvider client={client}>
      <PhoneFinderTile
        firm={callFirm('1', { phone: null })}
        name='예시푸드'
        missing={missing}
        areas={[]}
        onFound={found}
      >
        <p>낙찰 칸</p>
      </PhoneFinderTile>
      <Toaster />
    </QueryClientProvider>
  );
  const screen = render(tile(true));
  return {
    screen,
    found,
    user: userEvent.setup(),
    /** 번호가 정해진 통화 목록을 다시 읽은 것과 같다. */
    numberFound: () => screen.rerender(tile(false)),
    pickAnother: () =>
      screen.rerender(
        <QueryClientProvider client={client}>
          <Toaster />
        </QueryClientProvider>
      ),
    cell: (name: string) => within(screen.getByRole('listitem', { name }))
  };
}

describe('전화할 곳의 번호 칸', () => {
  test('한 칸을 저장해 번호가 정해져도 다른 칸에 적던 번호가 남고, 그 번호까지 저장하면 낙찰 칸으로 돌아간다', async () => {
    const { screen, cell, user, found, numberFound } = show();
    await user.type(cell('네이버 지도').getByRole('textbox'), '0420000002');
    await user.type(cell('비즈노').getByRole('textbox'), '0420000001');
    await user.click(cell('비즈노').getByRole('button', { name: '저장' }));
    expect(await cell('비즈노').findByText('전화 걸 번호')).toBeTruthy();
    numberFound();
    expect(cell('네이버 지도').getByRole<HTMLInputElement>('textbox').value).toBe('0420000002');
    expect(found).not.toHaveBeenCalled();

    await waitFor(() =>
      expect(
        cell('네이버 지도').getByRole('button', { name: '저장' }).getAttribute('aria-disabled')
      ).not.toBe('true')
    );
    await user.click(cell('네이버 지도').getByRole('button', { name: '저장' }));
    expect(await screen.findByText('낙찰 칸')).toBeTruthy();
    expect(found).toHaveBeenCalledTimes(1);
  });

  test('적던 글을 모두 지우고 떠난 칸은 적던 번호로 세지 않는다', async () => {
    const { screen, cell, user, numberFound } = show();
    const naver = cell('네이버 지도').getByRole('textbox');
    await user.type(naver, '042');
    await user.clear(naver);
    await user.tab();
    numberFound();
    expect(screen.getByText('낙찰 칸')).toBeTruthy();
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
      '예시푸드 번호를 저장하지 못했어요'
    );
  });
});
