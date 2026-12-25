import { describe, expect, mock, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { withNuqsTestingAdapter } from 'nuqs/adapters/testing';

import { accountQueries, type MyReadinessV1Response } from '@/api/account';
import type { AccountSessionView } from '@/capabilities/account';
import type { CurrentSessionV1Response } from '@eatbid/contracts/api/v1/session';

let view: AccountSessionView = {
  session: undefined,
  isPending: true,
  error: null,
  principalId: null,
  isObserved: true,
  refetch: () => undefined
};

// 세션 상태에 따른 갈래만 보므로 provider 왕복 대신 계약 union을 곧장 넣는다.
mock.module('@/capabilities/account', () => ({
  useAccountSession: () => view,
  useSignOut: () => ({ signOut: async () => undefined, pending: false }),
  signOutAndDiscardAccountCache: async () => undefined
}));

mock.module('next/navigation', () => ({ useRouter: () => ({ refresh: () => undefined }) }));

const { AccountScreen } = await import('./account-screen');
const { AccountScopeContext } = await import('../_hooks/use-account-scope');
const { RegisterForm } = await import('../_business/components/register-form');
const { BusinessSheet } = await import('../_business/components/business-sheet');

const FACTS = {
  firmPages: true,
  today: '2026-12-25',
  year: { fromMonth: '2026-01', throughMonth: '2026-12' }
} as const;
const scope = { principalId: '9007199254740993', workspaceId: '11' };

const registered = {
  businessId: '7',
  businessNumber: '9000000035',
  registeredAt: '2026-09-09T00:00:00Z',
  supplier: { kind: 'linked' as const, supplierPartyId: '9007199254740995' },
  supplierLabel: '가나푸드',
  location: null
};
const done: MyReadinessV1Response = {
  businesses: [{ businessId: '7', firstEatObservedAt: '2026-12-15T01:00:00Z' }],
  pass: { state: 'active', expiresOn: '2027-03-31', endingSoon: false }
};

function seededClient(readiness: MyReadinessV1Response, businesses = [registered]) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } }
  });
  client.setQueryData(accountQueries.readiness(scope).queryKey, readiness);
  client.setQueryData(accountQueries.businesses(scope).queryKey, { businesses });
  return client;
}

function show(
  next: Partial<AccountSessionView>,
  {
    returnPath,
    initialSession,
    readiness = done
  }: {
    readonly returnPath?: string;
    readonly initialSession?: CurrentSessionV1Response;
    readonly readiness?: MyReadinessV1Response;
  } = {}
) {
  view = {
    session: undefined,
    isPending: false,
    error: null,
    principalId: null,
    isObserved: true,
    refetch: () => undefined,
    ...next
  };
  return render(
    <QueryClientProvider client={seededClient(readiness)}>
      <AccountScreen
        returnPath={returnPath}
        initialSession={initialSession}
        facts={FACTS}
        fallback={<p>뼈대</p>}
      >
        <p>판의 칸</p>
      </AccountScreen>
    </QueryClientProvider>,
    { wrapper: withNuqsTestingAdapter() }
  );
}

const account = { displayName: '김이름', maskedEmail: 'k***@example.com' };
const active: CurrentSessionV1Response = {
  state: 'active',
  account,
  principalId: scope.principalId,
  workspace: { workspaceId: scope.workspaceId, name: '내 워크스페이스', role: 'owner' },
  operator: false
};

describe('내 계정 화면의 갈래', () => {
  test('세션을 아직 모르면 뼈대를 보인다', () => {
    const screen = show({ isPending: true });
    expect(screen.getByText('뼈대')).toBeTruthy();
    expect(screen.queryByText('판의 칸')).toBeNull();
  });

  test('로그인 주체를 관측하기 전에는 서버가 읽은 세션으로 판을 그린다', () => {
    const screen = show({ isPending: true, isObserved: false }, { initialSession: active });
    expect(screen.getByText('판의 칸')).toBeTruthy();
  });

  test('주체를 관측한 뒤 답이 없으면 앞 사람의 세션으로 그리지 않는다', () => {
    const screen = show({ isPending: true, isObserved: true }, { initialSession: active });
    expect(screen.getByText('뼈대')).toBeTruthy();
    expect(screen.queryByText('판의 칸')).toBeNull();
  });

  test('미로그인이면 판 대신 로그인 안내와 복귀 경로를 담은 링크를 보인다', () => {
    const screen = show({ session: { state: 'unauthenticated' } });
    expect(screen.container.textContent).toContain('로그인이 필요해요');
    expect(screen.getByRole('link', { name: '로그인 화면으로' }).getAttribute('href')).toBe(
      '/login?next=%2Faccount'
    );
    expect(screen.queryByText('판의 칸')).toBeNull();
  });

  test('처음 온 계정은 로그인 안내가 아니라 시작하기를 보인다', () => {
    const screen = show({ session: { state: 'uninitialized', account } });
    expect(screen.getByRole('button', { name: /시작하기/ })).toBeTruthy();
    expect(screen.container.textContent).not.toContain('로그인이 필요해요');
    for (const banned of ['초기화', '워크스페이스', '의존성'])
      expect(screen.container.textContent).not.toContain(banned);
  });

  test('세션을 못 읽으면 다시 시도할 수 있다', () => {
    const screen = show({ error: new Error('끊김') });
    expect(screen.getByRole('button', { name: '다시 시도' })).toBeTruthy();
  });

  test('보던 화면이 있을 때만 그 화면으로 돌아가는 링크가 있다', () => {
    const from = show({ session: active }, { returnPath: '/auctions/5796468' });
    expect(from.getByRole('link', { name: '공고로 돌아가기' }).getAttribute('href')).toBe(
      '/auctions/5796468'
    );
    from.unmount();
    expect(show({ session: active }).container.textContent).not.toContain('돌아가기');
  });
});

describe('준비 단계', () => {
  test('모두 끝났으면 머리에 단계가 없다', () => {
    const screen = show({ session: active });
    expect(screen.getByText('판의 칸')).toBeTruthy();
    expect(screen.queryByRole('list', { name: '준비 단계' })).toBeNull();
  });

  test('남은 일이 있으면 지금 할 일을 가리키고 단계의 상태를 글로도 말한다', () => {
    const screen = show({ session: active }, { readiness: { ...done, pass: { state: 'none' } } });
    const steps = screen.getByRole('list', { name: '준비 단계' });
    expect([...steps.querySelectorAll('button')].map(({ textContent }) => textContent)).toEqual([
      '사업장, 끝남',
      '2이용권, 지금 할 일',
      '크롬 확장, 끝남'
    ]);
    expect(steps.querySelector('[aria-current="step"]')?.textContent).toContain('이용권');
  });
});

function inScope(children: React.ReactNode, canWrite = true) {
  return render(
    <QueryClientProvider client={seededClient(done)}>
      <AccountScopeContext value={{ ...FACTS, scope, canWrite, accountLabel: null }}>
        {children}
      </AccountScopeContext>
    </QueryClientProvider>
  );
}

describe('사업장 추가 폼', () => {
  test('번호가 모자라면 그 칸 아래에 까닭이 뜨고 칸 설명으로 이어진다', async () => {
    const screen = inScope(<RegisterForm initialNumber='' announce={() => undefined} />);
    const user = userEvent.setup();
    const input = screen.getByLabelText('사업자등록번호');

    await user.type(input, '1234');
    expect((input as HTMLInputElement).value).toBe('123-4');
    await user.click(screen.getByRole('button', { name: '사업장 추가' }));

    await waitFor(() => expect(input.getAttribute('aria-invalid')).toBe('true'));
    const describedBy = input.getAttribute('aria-describedby') ?? '';
    expect(screen.container.querySelector(`[id="${describedBy}"]`)?.textContent).toBe(
      '숫자 10자리를 모두 적어 주세요'
    );
  });

  test('관리자가 아니면 칸과 단추가 잠기고 까닭을 말한다', () => {
    const screen = inScope(<RegisterForm initialNumber='' announce={() => undefined} />, false);
    expect(screen.getByLabelText('사업자등록번호').hasAttribute('disabled')).toBe(true);
    expect(screen.container.textContent).toContain('사업장 추가는 관리자만 할 수 있어요');
  });
});

describe('등록한 사업장 표', () => {
  const row = {
    businessId: '7',
    name: '가나푸드',
    businessNumber: '9000000035',
    number: '900-00-00035',
    status: null,
    supplierPartyId: '9007199254740995',
    figures: { entered: 1203, won: 4 },
    connection: '연결됨 12-15',
    isConnected: true
  };

  test('이름은 업체 상세로 가고, 빼기는 한 번 더 물은 뒤 누른 자리에서 그만둘 수 있다', async () => {
    const screen = inScope(
      <BusinessSheet
        board={{ rows: [row], retryFigures: null }}
        change={null}
        announce={() => undefined}
      />
    );
    const user = userEvent.setup();

    expect(screen.getByRole('link', { name: '가나푸드' }).getAttribute('href')).toContain(
      '/firms/9007199254740995'
    );
    expect(screen.container.textContent).toContain('1,203');

    await user.click(screen.getByRole('button', { name: '가나푸드 빼기' }));
    expect(screen.getByRole('button', { name: '가나푸드 정말 빼기' })).toBeTruthy();
    expect(screen.getByText(/^빼면 이 사업장의 값과 성적이/).getAttribute('role')).toBe('status');

    await user.tab();
    expect(screen.getByRole('button', { name: '가나푸드 빼기' })).toBeTruthy();
  });

  test('두 번 이어 눌러도 빼지 않고, Esc는 확인만 거둔다', async () => {
    let cleared = 0;
    const screen = inScope(
      <BusinessSheet
        board={{ rows: [row], retryFigures: null }}
        change={null}
        announce={() => {
          cleared += 1;
        }}
      />
    );
    const user = userEvent.setup();
    let boardSawEscape = false;
    const listen = (event: KeyboardEvent) => {
      boardSawEscape = event.key === 'Escape' && !event.defaultPrevented;
    };
    document.addEventListener('keydown', listen);

    await user.dblClick(screen.getByRole('button', { name: '가나푸드 빼기' }));
    expect(screen.getByRole('button', { name: '가나푸드 정말 빼기' })).toBeTruthy();
    // 확인을 물을 때 앞 알림을 한 번 거둔다. 명령까지 보냈다면 한 번 더 거둔다.
    expect(cleared).toBe(1);

    await user.keyboard('{Escape}');
    document.removeEventListener('keydown', listen);
    expect(screen.getByRole('button', { name: '가나푸드 빼기' })).toBeTruthy();
    expect(boardSawEscape).toBe(false);
  });

  test('방금 뺐다는 글은 사라진 초점을 받아 읽힌다', () => {
    const screen = inScope(
      <BusinessSheet
        board={{ rows: [row], retryFigures: null }}
        change={{ kind: 'removed', businessNumber: '9000000026' }}
        announce={() => undefined}
      />
    );
    expect(document.activeElement).toBe(screen.getByText('900-00-00026 사업장을 뺐어요'));
  });

  test('관리자가 아니면 빼기 칸이 없다', () => {
    const screen = inScope(
      <BusinessSheet
        board={{ rows: [row], retryFigures: null }}
        change={null}
        announce={() => undefined}
      />,
      false
    );
    expect(screen.queryByRole('button', { name: /빼기/ })).toBeNull();
  });
});
