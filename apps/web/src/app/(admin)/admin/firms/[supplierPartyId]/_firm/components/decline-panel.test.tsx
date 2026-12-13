import { beforeEach, describe, expect, mock, test } from 'bun:test';
import { Temporal } from '@eatbid/domain';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { render, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type {
  OperatorFirmDeclineChange,
  OperatorFirmRead,
  OperatorFirmV1Response,
  SetOperatorFirmDeclineCommand
} from '@/api/operator';

/** 서버 왕복은 보지 않는다. 지금 값과 사유 칸 열림에 따라 머리 단추·사유 줄·폼·초점이 어떻게 갈리는지만 본다. */
const real = await import('@/api/operator');
type DeclineOn = Extract<OperatorFirmDeclineChange, { declined: true }>;
const ON = {
  declined: true,
  reason: '거래처가 정해져 있다고 하심',
  changedAt: '2026-12-10T05:20:00Z'
} as unknown as DeclineOn;
const OFF = { declined: false, changedAt: '2026-12-01T00:00:00Z' } as OperatorFirmDeclineChange;
const firmWith = (changes: readonly OperatorFirmDeclineChange[]) =>
  ({ decline: { changes } }) as unknown as OperatorFirmV1Response;
let sent: SetOperatorFirmDeclineCommand[] = [];
mock.module('@/api/operator', () => ({
  ...real,
  setOperatorFirmDecline: async (_id: string, command: SetOperatorFirmDeclineCommand) => {
    sent.push(command);
    return firmWith([command.declined ? { ...ON, reason: command.reason } : OFF, ON]);
  }
}));

const { DeclinePanel } = await import('./decline-panel');

const today = Temporal.PlainDate.from('2026-12-12');

beforeEach(() => {
  sent = [];
});

/** 실제 화면처럼 판의 기록은 쓰기가 고쳐 쓴 캐시에서 온다. */
function Harness({ changes }: { readonly changes: readonly OperatorFirmDeclineChange[] }) {
  const read = useQuery<OperatorFirmRead>({
    queryKey: real.operatorQueryKeys.firm('1'),
    queryFn: () => new Promise(() => undefined),
    initialData: { kind: 'firm', response: firmWith(changes) },
    staleTime: Number.POSITIVE_INFINITY
  });
  const current = read.data.kind === 'firm' ? read.data.response.decline.changes : [];
  return <DeclinePanel supplierPartyId='1' changes={current} today={today} />;
}

function show(changes: readonly OperatorFirmDeclineChange[]) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <Harness changes={changes} />
    </QueryClientProvider>
  );
}

describe('업체 영업 안 함 판', () => {
  test('꺼져 있으면 머리에 켜기만 서고, 켜기를 누르면 머리 단추 대신 사유 폼이 열린다', async () => {
    const user = userEvent.setup();
    const screen = show([]);
    expect(screen.getByRole('heading').textContent).toBe('영업 안 함꺼짐');
    expect(screen.queryByRole('button', { name: '영업 안 함 끄기' })).toBeNull();

    await user.click(screen.getByRole('button', { name: '영업 안 함 켜기' }));

    expect(screen.queryByRole('button', { name: '영업 안 함 켜기' })).toBeNull();
    expect(screen.getByRole('form', { name: '영업 안 함 켜기' })).toBeTruthy();
    expect(screen.getByLabelText('사유')).toBeTruthy();
  });

  test('사유 폼을 그대로 두고 닫으면 폼이 사라지고 초점이 다시 선 켜기 단추로 간다', async () => {
    const user = userEvent.setup();
    const screen = show([]);
    await user.click(screen.getByRole('button', { name: '영업 안 함 켜기' }));

    await user.click(screen.getByRole('button', { name: '그대로 두기' }));

    expect(screen.queryByRole('form', { name: '영업 안 함 켜기' })).toBeNull();
    const head = screen.getByRole('button', { name: '영업 안 함 켜기' });
    await waitFor(() => expect(document.activeElement).toBe(head));
  });

  // 켠 뒤 끄기 단추로 옮기는 초점은 캐시를 고쳐 쓴 렌더에 달려 DOM 시험 환경에서 재현되지 않는다(main 판도 같다). 브라우저에서 확인한다.
  test('사유를 적어 켜면 폼이 닫히고 켜짐과 사유 줄이 선다', async () => {
    const user = userEvent.setup();
    const screen = show([]);
    await user.click(screen.getByRole('button', { name: '영업 안 함 켜기' }));
    await user.type(screen.getByLabelText('사유'), '  거래처 있음  ');

    await user.click(screen.getByRole('button', { name: '켜기' }));

    await waitFor(() => screen.getByRole('button', { name: '영업 안 함 끄기' }));
    expect(sent).toEqual([{ declined: true, reason: '거래처 있음' }]);
    expect(screen.queryByRole('form')).toBeNull();
    expect(screen.getByRole('heading').textContent).toBe('영업 안 함켜짐');
    expect(screen.getByText('거래처 있음')).toBeTruthy();
  });

  test('켜져 있으면 머리에 끄기가 서고 사유와 켠 때를 한 줄로 쓰며, 사유 폼은 없다', () => {
    const screen = show([ON, OFF]);
    expect(screen.getByRole('heading').textContent).toBe('영업 안 함켜짐');
    expect(screen.getByRole('button', { name: '영업 안 함 끄기' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: '영업 안 함 켜기' })).toBeNull();
    expect(screen.getByText('거래처가 정해져 있다고 하심')).toBeTruthy();
    expect(screen.getByText(/부터$/u)).toBeTruthy();
    expect(screen.queryByRole('form')).toBeNull();
    expect(screen.getByRole('button', { name: '바꾼 기록 2건' })).toBeTruthy();
  });

  test('끄면 꺼짐과 켜기 단추가 서고 사유 줄이 사라진다', async () => {
    const user = userEvent.setup();
    const screen = show([ON, OFF]);

    await user.click(screen.getByRole('button', { name: '영업 안 함 끄기' }));

    await waitFor(() => screen.getByRole('button', { name: '영업 안 함 켜기' }));
    expect(sent).toEqual([{ declined: false }]);
    expect(screen.getByRole('heading').textContent).toBe('영업 안 함꺼짐');
    expect(screen.queryByText('거래처가 정해져 있다고 하심')).toBeNull();
    expect(screen.queryByRole('form')).toBeNull();
  });
});
