import { beforeEach, describe, expect, mock, test } from 'bun:test';
import { Temporal } from '@eatbid/domain';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/** 판 읽기는 여기서 증명하지 않는다. 읽기 상태와 판의 모양마다 이 자리가 무엇을 말하는지만 본다. */
let state: unknown;
let retried = 0;
mock.module('../hooks/use-shared-customers', () => ({
  useSharedCustomers: () => state
}));

const { SharedCustomers } = await import('./shared-customers');

const counterpart = (number: number) => ({
  customer: { workspaceId: `5${number}`, name: { kind: 'unnamed' }, standing: 'active' },
  registeredBusinessId: `51${number}`,
  businessNumber: `900001002${number}`,
  label: `여우비축산 ${number}`,
  sharedCount: 41,
  ownAttemptCount: 212,
  counterpartAttemptCount: 60,
  ownBasis: 'bids',
  counterpartBasis: 'bids',
  lastSharedOn: '2026-12-08'
});
const business = {
  registeredBusinessId: '7',
  basis: 'bids',
  attemptCount: 212,
  counterpartCount: 1,
  counterparts: [counterpart(1)],
  uncountableCount: 0,
  uncountableCounterparts: []
};
const window = { fromMonth: '2026-01', throughMonth: '2026-12' };

function ready(businesses: readonly unknown[]) {
  return { kind: 'ready', board: { window, businesses }, retry: () => (retried += 1) };
}

beforeEach(() => {
  retried = 0;
});

function renderShared() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <SharedCustomers
        workspaceId='42'
        registeredBusinessId='7'
        businessName='해들푸드'
        today={Temporal.PlainDate.from('2026-12-12')}
      />
    </QueryClientProvider>
  );
}

describe('함께 넣은 고객', () => {
  test('읽는 중에는 제목만 두고 기간과 실패를 말하지 않는다', () => {
    state = { kind: 'reading' };
    const screen = renderShared();

    expect(screen.getByRole('heading', { name: '함께 넣은 고객' })).toBeTruthy();
    expect(screen.queryByText(/2026-01/u)).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('읽지 못했거나 판을 읽은 뒤 등록해 판에 없는 사업장이면 다시 읽기를 준다', async () => {
    const user = userEvent.setup();
    const retry = () => (retried += 1);
    for (const failed of [{ kind: 'failed', retry }, ready([])]) {
      state = failed;
      const screen = renderShared();
      expect(screen.getByRole('alert')).toBeTruthy();
      await user.click(screen.getByRole('button'));
      screen.unmount();
    }
    expect(retried).toBe(2);
  });

  test('제목 곁에 기간과 이 사업장 투찰 수를, 줄마다 상대 고객 화면으로 가는 이름을 둔다', () => {
    state = ready([business]);
    const screen = renderShared();

    expect(screen.getByText('2026-01~2026-12 · 투찰 212건')).toBeTruthy();
    expect(screen.getByRole('link', { name: '여우비축산 1' }).getAttribute('href')).toBe(
      '/admin/customers/51'
    );
    expect(screen.queryByRole('button', { name: /^외/u })).toBeNull();
  });

  test('상대 쪽 비율은 줄에서 빼고 건수를 눌러 연 창에서 말한다', async () => {
    const user = userEvent.setup();
    state = ready([business]);
    const screen = renderShared();
    expect(screen.queryByText(/60건 중 41건/u)).toBeNull();

    await user.click(screen.getByRole('button', { name: /41건/u }));
    expect((await screen.findByRole('dialog')).textContent).toContain('60건 중 41건');
  });

  test('네 줄까지 보이고 나머지는 외 N곳으로 펼친다. 서버가 자른 상대는 펼친 뒤에도 수로 남는다', async () => {
    const user = userEvent.setup();
    state = ready([
      { ...business, counterparts: [1, 2, 3, 4, 5, 6].map(counterpart), counterpartCount: 9 }
    ]);
    const screen = renderShared();
    expect(screen.getAllByRole('listitem').length).toBe(4);

    await user.click(screen.getByRole('button', { name: '외 5곳' }));
    expect(screen.getAllByRole('listitem').length).toBe(6);
    expect(screen.getByText('그 밖에 3곳')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: '접기' }));
  });

  test('한 사업자번호를 고객 둘이 등록했으면 한 줄로 그리고, 이름을 눌러 고객을 고른다', async () => {
    const user = userEvent.setup();
    const second = {
      ...counterpart(2),
      businessNumber: counterpart(1).businessNumber,
      label: counterpart(1).label,
      customer: {
        workspaceId: '52',
        name: { kind: 'operator', text: '예시 별명' },
        standing: 'new'
      }
    };
    state = ready([
      { ...business, counterparts: [counterpart(1), second, counterpart(3)], counterpartCount: 3 }
    ]);
    const screen = renderShared();
    expect(screen.getAllByRole('listitem').length).toBe(2);
    // 서버가 센 곳 수에서 보이는 곳 수를 뺀다. 줄 수를 빼면 한 곳이 사라진다.
    expect(screen.getByText('그 밖에 1곳')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: '여우비축산 1, 고객 2명 중 선택' }));
    const accounts = await screen.findAllByRole('menuitem');
    expect(accounts.map((item) => [item.textContent, item.getAttribute('href')])).toEqual([
      ['고객 51(이용 중)', '/admin/customers/51'],
      ['예시 별명(새 고객)', '/admin/customers/52']
    ]);
  });

  test('이 사업장을 셀 수 없으면 0건이라고 하지 않고 투찰 수도 붙이지 않는다', () => {
    state = ready([{ ...business, basis: null, counterparts: [], counterpartCount: 0 }]);
    const screen = renderShared();

    expect(screen.getByText('2026-01~2026-12')).toBeTruthy();
    expect(screen.queryByText('함께 넣은 고객이 없어요')).toBeNull();
  });

  test('상대가 없으면 없다고 말하고, 셀 수 없는 상대는 펼치면 이름으로 보인다', async () => {
    const user = userEvent.setup();
    state = ready([
      {
        ...business,
        counterparts: [],
        counterpartCount: 0,
        uncountableCount: 2,
        uncountableCounterparts: [
          {
            registeredBusinessId: '61',
            businessNumber: '9000010061',
            customer: {
              workspaceId: '6',
              name: { kind: 'operator', text: '한빛식자재' },
              standing: 'new'
            }
          }
        ]
      }
    ]);
    const screen = renderShared();
    expect(screen.getByText('함께 넣은 고객이 없어요')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: /2곳$/u }));
    expect(screen.getByRole('link', { name: /한빛식자재/u }).getAttribute('href')).toBe(
      '/admin/customers/6'
    );
    expect(screen.getByText('그 밖에 1곳')).toBeTruthy();
  });
});
