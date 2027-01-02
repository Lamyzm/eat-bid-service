import { beforeEach, describe, expect, mock, test } from 'bun:test';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { act, render, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { OperatorFirmPhoneWrite } from '@/api/operator';
import { operatorCallQueryKeys, type OperatorCallFirm } from '@/api/operator-calls';
import { doubleClickMs } from '@/shared/lib/use-click-guard';

type Phone = NonNullable<OperatorCallFirm['phone']>;
type Command = Pick<Phone, 'phoneNumber' | 'source'>;

/** 서버 왕복은 여기서 증명하지 않는다. 판이 저장·지우기 결과에 맞춰 무엇을 보이고 초점을 어디에 두는지만 본다. */
const real = await import('@/api/operator');
let stored: Phone | null = null;
let saved: Command[] = [];

/** 서버처럼 화면이 보던 번호가 지금 번호가 아니면 쓰지 않는다. */
function write(seenUpdatedAt: string | null, next: Phone | null): OperatorFirmPhoneWrite {
  const seen = seenUpdatedAt === (stored?.updatedAt ?? null);
  if (seen) stored = next;
  return {
    kind: seen ? 'written' : 'changed-meanwhile',
    response: {} as OperatorFirmPhoneWrite['response']
  };
}

mock.module('@/api/operator', () => ({
  ...real,
  setOperatorFirmPhone: async (_id: string, command: Command, seenUpdatedAt: string | null) => {
    saved.push(command);
    const next = { ...command, confirmedOn: '2027-01-05', updatedAt: '2027-01-05T01:00:00Z' };
    return write(seenUpdatedAt, next);
  },
  clearOperatorFirmPhone: async (_id: string, seenUpdatedAt: string | null) =>
    write(seenUpdatedAt, null)
}));

const { PhonePanel } = await import('./phone-panel');

const SEARCH = {
  name: '예시축산',
  businessNumber: '9000010023',
  place: '강원 춘천시 육류',
  maps: [
    { name: '네이버 지도', href: 'https://example.invalid/naver' },
    { name: '카카오맵', href: 'https://example.invalid/kakao' }
  ]
};

beforeEach(() => {
  saved = [];
  window.location.hash = '';
});

/** 실제 화면처럼 판의 번호는 쓰기 뒤에 다시 읽은 통화 재료에서 온다. */
function Harness() {
  const read = useQuery({
    queryKey: operatorCallQueryKeys.sheet('1'),
    queryFn: async () => stored,
    initialData: stored,
    staleTime: Number.POSITIVE_INFINITY
  });
  return <PhonePanel supplierPartyId='1' phone={read.data} search={SEARCH} />;
}

let client: QueryClient;

function show(phone: Phone | null) {
  stored = phone;
  client = new QueryClient();
  return render(
    <QueryClientProvider client={client}>
      <Harness />
    </QueryClientProvider>
  );
}

/** 다른 운영자가 번호를 바꾼 뒤 이 화면이 다시 읽은 것과 같다. */
async function changeElsewhere(phone: Phone | null) {
  stored = phone;
  await act(() => client.refetchQueries({ queryKey: operatorCallQueryKeys.sheet('1') }));
}

const PHONE: Phone = {
  phoneNumber: '055-123-4567',
  source: { kind: 'website' },
  confirmedOn: '2027-01-04',
  updatedAt: '2027-01-04T01:00:00Z'
};

describe('업체 전화번호 판', () => {
  test('번호가 없으면 견줄 업체 정보와 지도 두 곳을 먼저 보이고, 번호 출처는 비워 둔다', () => {
    const screen = show(null);
    const copy = screen.getByRole('button', { name: '사업자번호 복사 900-00-10023' });
    const shown = [...screen.container.querySelectorAll('dd')];
    expect(shown.map((value) => value.contains(copy) || value.textContent)).toEqual([
      '예시축산',
      true,
      '강원 춘천시 육류'
    ]);
    const maps = screen
      .getAllByRole('link')
      .map((link) => [link.textContent, link.getAttribute('href')]);
    expect(maps).toEqual([
      ['네이버 지도에서 찾기(새 창)', 'https://example.invalid/naver'],
      ['카카오맵에서 찾기(새 창)', 'https://example.invalid/kakao']
    ]);
    expect(screen.getByRole('combobox', { name: '번호 출처' }).textContent).toContain('고르기');
  });

  test('번호와 출처가 모두 있어야 저장하고, 빠진 칸마다 까닭을 적는다', async () => {
    const user = userEvent.setup();
    const screen = show(null);
    const input = screen.getByLabelText('업체 전화번호');

    await user.type(input, '12');
    await user.click(screen.getByRole('button', { name: '번호 저장' }));

    await waitFor(() => expect(document.activeElement).toBe(input));
    expect(screen.getByText('전화번호를 다시 확인해 주세요')).toBeTruthy();
    expect(screen.getByText('번호 출처를 골라 주세요')).toBeTruthy();
    expect(saved).toEqual([]);
  });

  test('번호와 기타 출처를 적어 저장하면 정본 꼴로 보내고, 번호를 보이며 초점이 고치기로 간다', async () => {
    const user = userEvent.setup();
    const screen = show(null);
    await user.type(screen.getByLabelText('업체 전화번호'), '0551234567');
    await user.click(screen.getByRole('combobox', { name: '번호 출처' }));
    await user.click(await screen.findByRole('option', { name: '기타' }));
    await user.click(screen.getByRole('button', { name: '번호 저장' }));
    expect(await screen.findByText('번호를 찾은 곳을 적어 주세요')).toBeTruthy();

    await user.type(screen.getByLabelText('번호를 찾은 곳'), '업체 간판');
    await user.click(screen.getByRole('button', { name: '번호 저장' }));

    const edit = await screen.findByRole('button', { name: '번호 고치기' });
    expect(saved).toEqual([
      { phoneNumber: '055-123-4567', source: { kind: 'other', text: '업체 간판' } }
    ]);
    expect(screen.getByText('055-123-4567')).toBeTruthy();
    expect(screen.getByText('업체 간판')).toBeTruthy();
    expect(screen.queryByRole('form')).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(edit));
  });

  test('고치다 그대로 두면 적던 것을 버리고 앞 번호를 보인다', async () => {
    const user = userEvent.setup();
    const screen = show(PHONE);
    await user.click(screen.getByRole('button', { name: '번호 고치기' }));
    const input = screen.getByLabelText('업체 전화번호') as HTMLInputElement;
    expect(input.value).toBe('055-123-4567');
    expect(document.activeElement).toBe(input);

    await user.type(input, '9');
    await user.click(screen.getByRole('button', { name: '그대로 두기' }));

    expect(screen.getByText('055-123-4567')).toBeTruthy();
    expect(saved).toEqual([]);
  });

  test('번호를 적는 사이 다른 운영자가 번호를 저장하거나 지워도 적던 것이 남는다', async () => {
    const user = userEvent.setup();
    const screen = show(null);
    const input = () => screen.getByLabelText('업체 전화번호') as HTMLInputElement;
    await user.type(input(), '0420000');
    await changeElsewhere(PHONE);
    const elsewhere = await screen.findByText(/^다른 곳에서 먼저 저장한 번호/u);
    expect(elsewhere.textContent).toContain(PHONE.phoneNumber);
    expect(input().value).toBe('0420000');

    // 적던 것을 버리면 그사이 저장된 번호를 보인다.
    await user.click(screen.getByRole('button', { name: '그대로 두기' }));
    expect(screen.getByText(PHONE.phoneNumber)).toBeTruthy();
    expect(screen.queryByText(/^다른 곳에서/u)).toBeNull();
    screen.unmount();

    const other = show(PHONE);
    await user.click(other.getByRole('button', { name: '번호 고치기' }));
    const editing = other.getByLabelText('업체 전화번호') as HTMLInputElement;
    await user.type(editing, '9');
    const typed = editing.value;
    await changeElsewhere(null);
    expect(await other.findByText('다른 곳에서 번호를 지웠어요')).toBeTruthy();
    expect((other.getByLabelText('업체 전화번호') as HTMLInputElement).value).toBe(typed);

    await user.click(other.getByRole('button', { name: '그대로 두기' }));
    expect((other.getByLabelText('업체 전화번호') as HTMLInputElement).value).toBe('');
  });

  test('화면이 다시 읽기 전에 다른 담당자가 저장한 번호는 덮지 않고, 알린 뒤 다시 누르면 저장한다', async () => {
    const user = userEvent.setup();
    const screen = show(null);
    const input = () => screen.getByLabelText('업체 전화번호') as HTMLInputElement;
    await user.type(input(), '0420000002');
    await user.click(screen.getByRole('combobox', { name: '번호 출처' }));
    await user.click(await screen.findByRole('option', { name: '카카오맵' }));
    stored = PHONE;
    await user.click(screen.getByRole('button', { name: '번호 저장' }));

    const elsewhere = await screen.findByText(/^다른 곳에서 먼저 저장한 번호/u);
    expect(elsewhere.textContent).toContain(PHONE.phoneNumber);
    expect(stored).toEqual(PHONE);
    expect(input().value).toBe('0420000002');

    // 알림이 뜨자마자 이어 누른 것은 그 번호를 보고 누른 것이 아니다.
    await user.click(screen.getByRole('button', { name: '번호 저장' }));
    expect(stored).toEqual(PHONE);
    await new Promise((resolve) => setTimeout(resolve, doubleClickMs));
    await user.click(screen.getByRole('button', { name: '번호 저장' }));
    await screen.findByRole('button', { name: '번호 고치기' });
    expect(stored?.phoneNumber).toBe('042-000-0002');
  });

  test('번호를 지우면 빈 칸이 서고 초점이 번호 칸으로 간다', async () => {
    const user = userEvent.setup();
    const screen = show(PHONE);
    await user.click(screen.getByRole('button', { name: '번호 고치기' }));
    await user.click(screen.getByRole('button', { name: '번호 지우기' }));
    const confirm = await screen.findByRole('alertdialog', { name: '번호 지우기' });
    expect(confirm.textContent).toContain(PHONE.phoneNumber);
    // 창을 연 두 번 누르기의 둘째 누름은 버린다.
    await user.click(within(confirm).getByRole('button', { name: '지우기' }));
    expect(stored).not.toBeNull();
    await new Promise((resolve) => setTimeout(resolve, doubleClickMs));
    await user.click(within(confirm).getByRole('button', { name: '지우기' }));

    await waitFor(() =>
      expect((screen.getByLabelText('업체 전화번호') as HTMLInputElement).value).toBe('')
    );
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByLabelText('업체 전화번호'))
    );
    expect(screen.queryByRole('button', { name: '번호 지우기' })).toBeNull();
  });

  test('출처를 적기 전의 번호는 적지 않았다고 말하고, 확인한 날이 없으면 쓰지 않는다', () => {
    const screen = show({ ...PHONE, source: null, confirmedOn: null });
    expect(screen.getByText('적지 않음')).toBeTruthy();
    expect(screen.queryByText(/확인$/u)).toBeNull();
  });

  test('번호 적기 링크로 들어오면 번호 칸에서 시작한다', () => {
    window.location.hash = '#firm-phone';
    const screen = show(null);
    expect(document.activeElement).toBe(screen.getByLabelText('업체 전화번호'));
  });
});
