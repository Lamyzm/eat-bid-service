import { describe, expect, mock, test } from 'bun:test';
import { customerStateCopy } from '@eatbid/state-words';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { operatorQueryKeys, type OperatorFirmPhoneEntry } from '@/api/operator';
import { phoneServer } from '@/app/(admin)/admin/firms/__fixtures__/phone-server';
import { savedPhone } from '@/app/(admin)/admin/firms/__fixtures__/phones';
import { doubleClickMs } from '@/shared/lib/use-click-guard';

/** 서버 왕복은 여기서 증명하지 않는다. 칸이 저장, 지우기, 고르기의 결과에 맞춰 무엇을 보이고 초점을 어디에 두는지만 본다. */
const real = await import('@/api/operator');
const server = phoneServer();
mock.module('@/api/operator', () => ({ ...real, ...server.commands }));

const { PhonePanel } = await import('./phone-panel');

const LINKS = { bizno: 'https://example.invalid/bizno' };
const REGISTRY = savedPhone(
  { kind: 'procurement-registry' },
  { phoneNumber: '042-000-0007', chosen: true }
);

const NOT_SENT = customerStateCopy('cell.save-failed').title;

let client: QueryClient;

function show(phones: readonly OperatorFirmPhoneEntry[]) {
  server.reset(phones);
  client = new QueryClient();
  const screen = render(
    <QueryClientProvider client={client}>
      <PhonePanel
        supplierPartyId='1'
        name='예시푸드'
        initialPhones={{ supplierPartyId: '1', phones: [...phones] }}
        links={LINKS}
      />
    </QueryClientProvider>
  );
  return {
    screen,
    user: userEvent.setup(),
    cell: (name: string) => within(screen.getByRole('listitem', { name }))
  };
}

/** 다른 담당자가 번호를 바꾼 뒤 이 화면이 다시 읽은 것과 같다. */
function readAgain(phones: readonly OperatorFirmPhoneEntry[]) {
  server.reset(phones);
  act(() => {
    client.setQueryData(operatorQueryKeys.firmPhones('1'), {
      supplierPartyId: '1',
      phones: [...phones]
    });
  });
}

/** 견준 요소가 다르면 화면 전체를 적느라 오래 걸려, 같은지만 본다. */
const isFocused = (element: HTMLElement) => document.activeElement === element;

const inputOf = (cell: ReturnType<ReturnType<typeof show>['cell']>) =>
  cell.getByRole<HTMLInputElement>('textbox');

describe('업체 전화번호 판', () => {
  test('번호를 붙여넣어 저장하면 출처를 따로 고르지 않아도 그 칸의 출처로 가고, 첫 번호는 전화에 쓴다', async () => {
    const { cell, user } = show([]);
    const bizno = cell('비즈노');
    expect(bizno.getByRole('link', { name: /이 업체 열기/u }).getAttribute('href')).toBe(
      LINKS.bizno
    );
    expect(cell('조달청 등록 정보').queryByRole('textbox')).toBeNull();

    await user.type(inputOf(bizno), '042)000-0001');
    await user.click(bizno.getByRole('button', { name: '저장' }));

    expect(await bizno.findByText('전화 걸 번호')).toBeTruthy();
    expect(server.sent()).toEqual([{ phoneNumber: '042-000-0001', source: { kind: 'bizno' } }]);
    await waitFor(() =>
      expect(isFocused(bizno.getByRole('button', { name: '비즈노 번호 고치기' }))).toBe(true)
    );
  });

  test('뒷자리를 가린 번호는 저장하지 않고 그 칸에 까닭을 적는다', async () => {
    const { cell, user } = show([]);
    const bizno = cell('비즈노');
    await user.type(inputOf(bizno), '042-000-****');
    await user.click(bizno.getByRole('button', { name: '저장' }));
    expect(await bizno.findByText('뒷자리가 가려진 번호예요')).toBeTruthy();
    expect(isFocused(inputOf(bizno))).toBe(true);
    expect(server.sent()).toEqual([]);
  });

  test('다른 칸의 번호를 고르면 앞에 쓰던 번호는 칸에 남고 전화 걸 번호는 하나다', async () => {
    const { screen, cell, user } = show([REGISTRY, savedPhone({ kind: 'kakao-map' })]);
    await user.click(cell('카카오맵').getByRole('button', { name: '이 번호 쓰기' }));
    expect(await cell('카카오맵').findByText('전화 걸 번호')).toBeTruthy();
    expect(screen.getAllByText('전화 걸 번호')).toHaveLength(1);
    expect(cell('조달청 등록 정보').getByText('042-000-0007')).toBeTruthy();
    expect(cell('조달청 등록 정보').getByRole('button', { name: '이 번호 쓰기' })).toBeTruthy();
  });

  test('고치다 그대로 두면 적던 글을 버리고 앞 번호를 보인다', async () => {
    const { cell, user } = show([savedPhone({ kind: 'naver-map' }, { chosen: true })]);
    const naver = cell('네이버 지도');
    await user.click(naver.getByRole('button', { name: '네이버 지도 번호 고치기' }));
    expect(inputOf(naver).value).toBe('042-000-0001');
    expect(isFocused(inputOf(naver))).toBe(true);
    await user.type(inputOf(naver), '9');
    await user.click(naver.getByRole('button', { name: '네이버 지도 번호 그대로 두기' }));
    expect(naver.getByText('042-000-0001')).toBeTruthy();
    expect(server.sent()).toEqual([]);
  });

  test('적는 사이 다른 담당자가 그 칸에 먼저 저장하면 덮어쓰지 않고, 그 번호를 보고 다시 누르면 저장한다', async () => {
    const { cell, user } = show([]);
    const naver = cell('네이버 지도');
    await user.type(inputOf(naver), '0420000002');
    const theirs = savedPhone({ kind: 'naver-map' }, { chosen: true });
    readAgain([theirs]);
    await user.click(naver.getByRole('button', { name: '저장' }));
    expect(await naver.findByText('다른 담당자가 저장한 번호 042-000-0001')).toBeTruthy();
    expect(inputOf(naver).value).toBe('0420000002');
    expect(server.stored()).toEqual([theirs]);

    await user.click(naver.getByRole('button', { name: '저장' }));
    expect(await naver.findByText('042-000-0002')).toBeTruthy();
    expect(naver.queryByRole('textbox')).toBeNull();
  });

  test('저장하지 못하면 적던 번호를 남기고 그 칸에서만 알린다', async () => {
    const { screen, cell, user } = show([]);
    await user.click(screen.getByRole('button', { name: '다른 곳에서 찾은 번호 적기' }));
    const bizno = cell('비즈노');
    const { promise, reject } = Promise.withResolvers<void>();
    server.answerAfter(promise);
    await user.type(inputOf(bizno), '0420000001');
    await user.click(bizno.getByRole('button', { name: '저장' }));
    const form = within(screen.getByRole('form', { name: '다른 곳에서 찾은 번호 저장' }));
    expect(form.getByLabelText<HTMLInputElement>('전화번호').readOnly).toBe(false);
    reject(new Error('연결이 끊겼다'));
    expect((await bizno.findByRole('alert')).textContent).toBe(NOT_SENT);
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(inputOf(bizno).value).toBe('0420000001');
  });

  test('먼저 저장된 번호를 쓰려면 그대로 두기를 누른다', async () => {
    const { cell, user } = show([]);
    const naver = cell('네이버 지도');
    await user.type(inputOf(naver), '0420000002');
    readAgain([savedPhone({ kind: 'naver-map' }, { chosen: true })]);
    await user.click(await naver.findByRole('button', { name: '네이버 지도 번호 그대로 두기' }));
    expect(naver.getByText('042-000-0001')).toBeTruthy();
    expect(server.sent()).toEqual([]);
  });

  test('지울지 묻는 사이 번호가 바뀌면 창을 닫아 보지 못한 번호를 지우지 않는다', async () => {
    const { screen, cell, user } = show([REGISTRY]);
    await user.click(
      cell('조달청 등록 정보').getByRole('button', { name: '조달청 등록 정보 번호 지우기' })
    );
    await screen.findByRole('alertdialog', { name: '번호 지우기' });
    readAgain([
      savedPhone(REGISTRY.source, {
        phoneNumber: '042-000-0008',
        chosen: true,
        updatedAt: '2027-01-05T02:00:00Z'
      })
    ]);
    await waitFor(() => expect(screen.queryAllByRole('alertdialog')).toHaveLength(0));
    expect(cell('조달청 등록 정보').getByText('042-000-0008')).toBeTruthy();
  });

  test('조달청 번호를 지우면 지운 까닭이 남고 초점이 그 칸에 머문다', async () => {
    const { screen, cell, user } = show([REGISTRY]);
    const registry = cell('조달청 등록 정보');
    await user.click(registry.getByRole('button', { name: '조달청 등록 정보 번호 지우기' }));
    const confirm = await screen.findByRole('alertdialog', { name: '번호 지우기' });
    expect(confirm.textContent).toContain(REGISTRY.phoneNumber);
    expect(confirm.textContent).toContain('전화 걸 번호예요');
    // 창을 연 두 번 누르기의 둘째 누름은 버린다.
    await user.click(within(confirm).getByRole('button', { name: '지우기' }));
    expect(server.stored()).toEqual([REGISTRY]);
    await new Promise((resolve) => setTimeout(resolve, doubleClickMs));
    await user.click(within(confirm).getByRole('button', { name: '지우기' }));

    expect(await registry.findByText('지운 번호예요')).toBeTruthy();
    await waitFor(() =>
      expect(isFocused(screen.getByRole('listitem', { name: '조달청 등록 정보' }))).toBe(true)
    );
  });

  test('네 곳에 없는 번호는 찾은 곳을 적어야 저장하고, 저장하면 그 이름의 칸이 선다', async () => {
    const { screen, cell, user } = show([REGISTRY]);
    await user.click(screen.getByRole('button', { name: '다른 곳에서 찾은 번호 적기' }));
    const form = within(screen.getByRole('form', { name: '다른 곳에서 찾은 번호 저장' }));
    expect(isFocused(form.getByLabelText('전화번호'))).toBe(true);
    await user.type(form.getByLabelText('전화번호'), '0420000003');
    await user.click(form.getByRole('button', { name: '저장' }));
    expect(await form.findByText('번호 출처를 골라 주세요')).toBeTruthy();

    await user.click(form.getByRole('combobox', { name: '번호 출처' }));
    await user.click(await screen.findByRole('option', { name: '기타' }));
    await user.click(form.getByRole('button', { name: '저장' }));
    expect(await form.findByText('번호를 찾은 곳을 적어 주세요')).toBeTruthy();
    await user.type(form.getByLabelText('번호를 찾은 곳'), '업체 간판');
    await user.click(form.getByRole('button', { name: '저장' }));

    await waitFor(() => expect(cell('업체 간판').getByText('042-000-0003')).toBeTruthy());
    expect(server.sent()).toEqual([
      { phoneNumber: '042-000-0003', source: { kind: 'other', text: '업체 간판' } }
    ]);
    expect(screen.queryByRole('form', { name: '다른 곳에서 찾은 번호 저장' })).toBeNull();
    await waitFor(() =>
      expect(isFocused(screen.getByRole('button', { name: '다른 곳에서 찾은 번호 적기' }))).toBe(
        true
      )
    );
  });

  test('번호가 있을 때만 서는 칸은 지우면 사라지고 초점이 남은 칸들로 간다', async () => {
    const permit = savedPhone({ kind: 'food-sales-permit' }, { phoneNumber: '042-000-0009' });
    const { screen, cell, user } = show([REGISTRY, permit]);
    const open = cell('인허가 공개 자료');
    expect(open.queryByRole('link')).toBeNull();
    expect(open.queryByRole('textbox')).toBeNull();
    await user.click(open.getByRole('button', { name: '인허가 공개 자료 번호 지우기' }));
    const confirm = await screen.findByRole('alertdialog', { name: '번호 지우기' });
    await new Promise((resolve) => setTimeout(resolve, doubleClickMs));
    await user.click(within(confirm).getByRole('button', { name: '지우기' }));
    await waitFor(() =>
      expect(screen.queryAllByRole('listitem', { name: '인허가 공개 자료' })).toHaveLength(0)
    );
    await waitFor(() =>
      expect(isFocused(screen.getByRole('list', { name: '번호 칸' }))).toBe(true)
    );
  });

  test('폼을 연 사이 다른 담당자가 같은 곳의 번호를 저장하면 덮어쓰지 않고 적던 글을 남긴다', async () => {
    const { screen, cell, user } = show([REGISTRY]);
    await user.click(screen.getByRole('button', { name: '다른 곳에서 찾은 번호 적기' }));
    const form = within(screen.getByRole('form', { name: '다른 곳에서 찾은 번호 저장' }));
    await user.click(form.getByRole('combobox', { name: '번호 출처' }));
    await user.click(await screen.findByRole('option', { name: '업체 홈페이지' }));
    const theirs = savedPhone({ kind: 'website' });
    readAgain([REGISTRY, theirs]);
    await user.type(form.getByLabelText('전화번호'), '0420000004');
    await user.click(form.getByRole('button', { name: '저장' }));
    await waitFor(() => expect(server.sent()).toHaveLength(1));
    expect(server.stored()).toEqual([REGISTRY, theirs]);
    expect(cell('업체 홈페이지').getByText('042-000-0001')).toBeTruthy();
    expect(form.getByLabelText<HTMLInputElement>('전화번호').value).toBe('0420000004');

    await waitFor(() =>
      expect(form.getByRole('button', { name: '저장' }).getAttribute('aria-disabled')).not.toBe(
        'true'
      )
    );
    await user.click(form.getByRole('button', { name: '저장' }));
    await waitFor(() => expect(cell('업체 홈페이지').getByText('042-000-0004')).toBeTruthy());
  });
});
