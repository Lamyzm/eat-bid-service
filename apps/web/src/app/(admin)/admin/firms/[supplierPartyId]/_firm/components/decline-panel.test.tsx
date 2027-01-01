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

/** 서버 왕복은 보지 않는다. 지금 표시에 따라 이유 칸, 이유 글, 단추가 어떻게 달라지는지만 본다. */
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

const MARK = '전화하지 않을 업체로 표시';
const UNMARK = '다시 전화할 업체로 바꾸기';

describe('전화하지 않을 업체 판', () => {
  test('이유를 적지 않으면 표시하지 않고 이유 칸에서 말한다', async () => {
    const user = userEvent.setup();
    const screen = show([]);

    await user.click(screen.getByRole('button', { name: MARK }));

    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('이유')));
    expect(screen.getByText('이유를 적어 주세요')).toBeTruthy();
    expect(sent).toEqual([]);
  });

  // 표시한 뒤 새로 선 단추로 옮기는 초점은 캐시를 고쳐 쓴 렌더에 달려 DOM 시험 환경에서 재현되지 않는다. 브라우저에서 확인한다.
  test('이유를 적어 표시하면 칸이 사라지고 이유와 되돌리는 단추가 선다', async () => {
    const user = userEvent.setup();
    const screen = show([]);
    await user.type(screen.getByLabelText('이유'), '  거래처 있음  ');

    await user.click(screen.getByRole('button', { name: MARK }));

    await waitFor(() => screen.getByRole('button', { name: UNMARK }));
    expect(sent).toEqual([{ declined: true, reason: '거래처 있음' }]);
    expect(screen.queryByRole('form')).toBeNull();
    expect(screen.getByText('거래처 있음')).toBeTruthy();
  });

  test('표시한 업체는 이유와 표시한 날을 보이고, 바꾼 기록은 눌러야 펼친다', async () => {
    const user = userEvent.setup();
    const screen = show([ON, OFF]);
    expect(screen.getByText('거래처가 정해져 있다고 하심')).toBeTruthy();
    expect(screen.getByText('12월 10일에 표시')).toBeTruthy();
    expect(screen.queryByRole('form')).toBeNull();
    expect(screen.queryByRole('list')).toBeNull();

    await user.click(screen.getByRole('button', { name: '바꾼 기록 2건' }));

    expect(screen.getAllByRole('listitem').map((line) => line.textContent)).toEqual([
      '12-10 14:20 표시 · 거래처가 정해져 있다고 하심',
      '12-01 09:00 해제'
    ]);
  });

  test('다시 전화할 업체로 바꾸면 이유 칸이 다시 선다', async () => {
    const user = userEvent.setup();
    const screen = show([ON, OFF]);

    await user.click(screen.getByRole('button', { name: UNMARK }));

    await waitFor(() => screen.getByRole('button', { name: MARK }));
    expect(sent).toEqual([{ declined: false }]);
    expect(screen.queryByText('거래처가 정해져 있다고 하심')).toBeNull();
  });
});
