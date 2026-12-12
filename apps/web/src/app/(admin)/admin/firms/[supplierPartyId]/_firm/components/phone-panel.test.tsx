import { beforeEach, describe, expect, mock, test } from 'bun:test';
import { Temporal } from '@eatbid/domain';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { render, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { OperatorFirmPhone, OperatorFirmRead, OperatorFirmV1Response } from '@/api/operator';

/** 서버 왕복은 여기서 증명하지 않는다. 판이 칸 값·오류·초점을 저장·비우기 결과에 어떻게 맞추는지만 본다. */
const real = await import('@/api/operator');
let saved: string[] = [];
let cleared = 0;
const firmWith = (phone: OperatorFirmPhone | null) =>
  ({ phone }) as unknown as OperatorFirmV1Response;
mock.module('@/api/operator', () => ({
  ...real,
  setOperatorFirmPhone: async (_id: string, phoneNumber: string) => {
    saved.push(phoneNumber);
    return firmWith({ phoneNumber, updatedAt: '2026-12-12T01:00:00Z' } as OperatorFirmPhone);
  },
  clearOperatorFirmPhone: async () => {
    cleared += 1;
    return firmWith(null);
  }
}));

const { PhonePanel } = await import('./phone-panel');

beforeEach(() => {
  saved = [];
  cleared = 0;
});

/** 실제 화면처럼 판의 번호는 쓰기가 고쳐 쓴 캐시에서 온다. 저장·비운 뒤 칸이 맞는지는 그 새 판까지 받아야 볼 수 있다. */
function Harness({ phone }: { readonly phone: OperatorFirmPhone | null }) {
  const read = useQuery<OperatorFirmRead>({
    queryKey: real.operatorQueryKeys.firm('1'),
    queryFn: () => new Promise(() => undefined),
    initialData: { kind: 'firm', response: firmWith(phone) },
    staleTime: Number.POSITIVE_INFINITY
  });
  const current = read.data.kind === 'firm' ? read.data.response.phone : null;
  return (
    <PhonePanel
      supplierPartyId='1'
      phone={current}
      mapSearch={null}
      today={Temporal.PlainDate.from('2026-12-12')}
    />
  );
}

function show(phone: OperatorFirmPhone | null) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <Harness phone={phone} />
    </QueryClientProvider>
  );
}

describe('업체 전화번호 판', () => {
  test('틀린 번호로 저장하면 번호 칸으로 초점이 가고, 고치기 시작하면 오류 글이 걷힌다', async () => {
    const user = userEvent.setup();
    const screen = show(null);
    const input = screen.getByLabelText('업체 전화번호');

    await user.type(input, '12');
    await user.click(screen.getByRole('button', { name: '저장' }));

    await waitFor(() => expect(document.activeElement).toBe(input));
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText('전화번호를 다시 확인해 주세요')).toBeTruthy();
    expect(saved).toEqual([]);

    await user.type(input, '3');
    await waitFor(() => expect(screen.queryByText('전화번호를 다시 확인해 주세요')).toBeNull());
  });

  test('비우면 칸이 비고 초점이 번호 칸으로 간다', async () => {
    const user = userEvent.setup();
    const screen = show({
      phoneNumber: '055-123-4567',
      updatedAt: '2026-12-11T01:00:00Z'
    } as OperatorFirmPhone);
    const input = screen.getByLabelText('업체 전화번호') as HTMLInputElement;
    expect(input.value).toBe('055-123-4567');
    // 저장 시각 줄은 칸 설명으로 함께 읽힌다.
    const description = input.getAttribute('aria-describedby') ?? '';
    expect(description).not.toBe('');

    await user.click(screen.getByRole('button', { name: '비우기' }));

    await waitFor(() => expect(input.value).toBe(''));
    expect(cleared).toBe(1);
    expect(document.activeElement).toBe(input);
  });

  test('저장하면 정본 꼴로 보내고, 칸은 저장된 번호로 맞춘다', async () => {
    const user = userEvent.setup();
    const screen = show(null);
    const input = screen.getByLabelText('업체 전화번호') as HTMLInputElement;

    await user.type(input, '0551234567');
    await user.click(screen.getByRole('button', { name: '저장' }));

    await waitFor(() => expect(saved).toEqual(['055-123-4567']));
    await waitFor(() => expect(input.value).toBe('055-123-4567'));
    expect(screen.getByRole('button', { name: '비우기' })).toBeTruthy();
  });
});
