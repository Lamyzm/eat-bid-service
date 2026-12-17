import { describe, expect, mock, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { accountQueries } from '@/api/account';
import type { AccountSessionView } from '@/capabilities/account';
import type { CurrentSessionV1Response } from '@eatbid/contracts/api/v1/session';

let view: AccountSessionView = {
  session: undefined,
  isPending: true,
  error: null,
  principalId: null,
  refetch: () => undefined
};

// 세션 상태에 따른 분기만 검증하므로 provider 왕복 대신 계약 union을 직접 주입한다.
mock.module('@/capabilities/account', () => ({
  useAccountSession: () => view,
  signOutAndDiscardAccountCache: async () => undefined
}));

const { SetupScreen } = await import('./setup-screen');
const { BusinessRegisterForm } = await import('./business-register-form');
const { BusinessLocationForm } = await import('./business-location-form');

const registered = [
  {
    businessId: '7',
    businessNumber: '1248100998',
    registeredAt: '2026-09-09T00:00:00Z',
    supplier: { kind: 'linked' as const, supplierPartyId: '9007199254740995' },
    location: { addressText: '서울특별시 중구 세종대로 110', updatedAt: '2026-09-09T00:00:00Z' }
  },
  {
    businessId: '8',
    businessNumber: '2208162517',
    registeredAt: '2026-09-09T00:00:00Z',
    supplier: { kind: 'unobserved' as const },
    location: null
  }
];

function show(next: Partial<AccountSessionView>, returnPath?: string) {
  view = {
    session: undefined,
    isPending: false,
    error: null,
    principalId: null,
    refetch: () => undefined,
    ...next
  };
  // 네트워크 없이 목록 상태를 그리기 위해 계약 응답을 캐시에 직접 심는다.
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } }
  });
  if (next.session?.state === 'active') {
    client.setQueryData(
      accountQueries.businesses({
        principalId: next.session.principalId,
        workspaceId: next.session.workspace.workspaceId
      }).queryKey,
      { businesses: registered }
    );
    client.setQueryData(
      accountQueries.contactPhone({
        principalId: next.session.principalId,
        workspaceId: next.session.workspace.workspaceId
      }).queryKey,
      { phoneNumber: null }
    );
  }
  return render(
    <QueryClientProvider client={client}>
      <SetupScreen returnPath={returnPath} />
    </QueryClientProvider>
  );
}

const account = { displayName: '김이름', maskedEmail: 'k***@example.com' };

const active: CurrentSessionV1Response = {
  state: 'active',
  account,
  principalId: '9007199254740993',
  workspace: { workspaceId: '11', name: '내 워크스페이스', role: 'owner' },
  operator: false
};

describe('설정 화면 상태', () => {
  test('미로그인이면 등록 화면 대신 로그인 안내와 복귀 경로를 담은 링크를 보여 준다', () => {
    const screen = show({ session: { state: 'unauthenticated' } });

    expect(screen.container.textContent).toContain('로그인이 필요합니다');
    expect(
      screen.container.querySelector('a:not([data-slot="account-tab"])')?.getAttribute('href')
    ).toBe('/login?next=%2Fsetup');
  });

  test('초기화 미완료는 미로그인과 다른 화면이며 명시적 시작 버튼을 보여 준다', () => {
    const screen = show({ session: { state: 'uninitialized', account } });

    expect(screen.container.textContent).toContain('시작하기');
    expect(screen.container.textContent).not.toContain('로그인이 필요합니다');
    // 내부 사정을 화면에 설명하지 않는다.
    for (const banned of ['초기화', '워크스페이스가 만들어집니다', '의존성']) {
      expect(screen.container.textContent).not.toContain(banned);
    }
  });

  test('보던 화면이 있으면 설정에서 그 화면으로 돌아가는 링크를 보여 준다', () => {
    const screen = show({ session: active, principalId: active.principalId }, '/auctions/5796468');

    const links = [...screen.container.querySelectorAll('a')].map((link) =>
      link.getAttribute('href')
    );
    expect(links).toContain('/auctions/5796468');
    expect(screen.container.textContent).toContain('공고로 돌아가기');
  });

  test('돌아갈 화면이 없으면 복귀 링크를 만들지 않는다', () => {
    const screen = show({ session: active, principalId: active.principalId });

    expect(screen.container.textContent).not.toContain('돌아가기');
  });

  test('활성 세션은 등록 입력과 서버가 돌려준 등록 목록을 보여 준다', () => {
    const screen = show({ session: active, principalId: active.principalId });

    expect(screen.container.textContent).toContain('사업자등록번호를 넣어 주세요');
    expect(screen.container.querySelector('input')?.getAttribute('placeholder')).toContain(
      '숫자 열 자리'
    );
    expect(screen.container.textContent).toContain('124-81-00998');
    expect(screen.container.textContent).toContain('220-81-62517');
  });

  test('크롬 확장 줄은 등록 칸 바로 아래, 등록된 사업자 목록보다 위에 선다', () => {
    const screen = show({ session: active, principalId: active.principalId });
    const text = screen.container.textContent ?? '';

    expect(text.indexOf('사업자등록번호를 넣어 주세요')).toBeLessThan(text.indexOf('크롬 확장'));
    expect(text.indexOf('크롬 확장')).toBeLessThan(text.indexOf('등록된 사업자'));
  });

  test('설정 화면과 등록 카드에 설명 글을 두지 않는다', () => {
    const screen = show({ session: active, principalId: active.principalId });

    for (const removed of [
      '여기서 정한 것이',
      '여러 개를 등록할 수 있습니다',
      '공고 기록에 없는 번호도'
    ]) {
      expect(screen.container.textContent).not.toContain(removed);
    }
  });

  test('미관측 등록을 참여 기록 없음으로 바꿔 말하지 않는다', () => {
    const screen = show({ session: active, principalId: active.principalId });

    expect(screen.container.textContent).toContain('이 사업자번호의 투찰 기록을 아직 못 찾았어요');
    expect(screen.container.textContent).toContain('eaT 투찰 기록을 찾았어요');
    for (const banned of ['참여 기록 없음', '확인된 사업자', '미참여', '수집 원본']) {
      expect(screen.container.textContent).not.toContain(banned);
    }
  });

  test('저장된 주소는 입력에 복원되고 미설정 등록은 빈 입력으로 남는다', () => {
    const screen = show({ session: active, principalId: active.principalId });
    // 주소 칸은 사업장 줄(section) 안에만 있다. 등록 카드의 칸 수가 바뀌어도 이 시험은 흔들리지 않는다.
    const addresses = [...screen.container.querySelectorAll('section input')];

    expect(addresses.map((input) => (input as HTMLInputElement).value)).toEqual([
      '서울특별시 중구 세종대로 110',
      ''
    ]);
    expect(screen.container.textContent).toContain('주소 지우기');
  });

  test('member는 등록 입력이 비활성이고 이유를 문장으로 말한다', () => {
    const screen = show({
      session: { ...active, workspace: { ...active.workspace, role: 'member' } },
      principalId: active.principalId
    });

    expect(screen.container.textContent).toContain('등록과 주소 변경은 관리자만 할 수 있어요');
    expect(screen.container.querySelector('input')?.hasAttribute('disabled')).toBe(true);
  });
});

const formScope = { principalId: '1', workspaceId: '1' };

function showRegister(savedPhone: string | null | undefined) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } }
  });
  if (savedPhone !== undefined) {
    client.setQueryData(accountQueries.contactPhone(formScope).queryKey, {
      phoneNumber: savedPhone
    });
  }
  const view = render(
    <QueryClientProvider client={client}>
      <BusinessRegisterForm scope={formScope} canWrite />
    </QueryClientProvider>
  );
  return { view, client };
}

describe('설정 화면 등록 폼', () => {
  test('사업자등록번호 꼴 오류는 그 칸 아래에 뜨고 칸 설명으로 이어지며, 공용 실패 줄은 비어 있다', async () => {
    const { view } = showRegister(null);
    const user = userEvent.setup();
    const input = view.getByLabelText('사업자등록번호');

    await user.type(input, '123');
    await user.click(view.getByRole('button', { name: '등록' }));

    await waitFor(() => expect(input.getAttribute('aria-invalid')).toBe('true'));
    const describedBy = input.getAttribute('aria-describedby') ?? '';
    const error = view.container.querySelector(`[id="${describedBy}"]`);
    expect(error?.textContent).toBe('숫자 열 자리 사업자등록번호를 확인해 주세요.');
    expect(view.getByRole('alert').textContent).toBe('');
    view.unmount();
  });

  test('사업자등록번호를 먼저 적은 뒤에 저장된 전화번호가 와도 전화번호 칸은 그 번호를 보인다', async () => {
    const { view, client } = showRegister(undefined);
    const user = userEvent.setup();

    await user.type(view.getByLabelText('사업자등록번호'), '124');
    act(() => {
      client.setQueryData(accountQueries.contactPhone(formScope).queryKey, {
        phoneNumber: '010-1234-5678'
      });
    });

    await waitFor(() =>
      expect((view.getByLabelText('전화번호 (선택)') as HTMLInputElement).value).toBe(
        '010-1234-5678'
      )
    );
    view.unmount();
  });
});

const locatedBusiness = {
  businessId: '7',
  businessNumber: '1248100998',
  registeredAt: '2026-09-09T00:00:00Z',
  supplier: { kind: 'unobserved' as const },
  location: { addressText: '서울특별시 중구 세종대로 110', updatedAt: '2026-09-09T00:00:00Z' },
  supplierLabel: null
};

describe('사업장 주소 칸', () => {
  test('실패 글 자리는 처음부터 알림 역할로 비어 있고, 안내 글은 칸 설명으로 이어진다', () => {
    const view = render(
      <QueryClientProvider client={new QueryClient()}>
        <BusinessLocationForm business={locatedBusiness} scope={formScope} canWrite />
      </QueryClientProvider>
    );
    const input = view.getByLabelText('사업장 주소 (선택)');

    expect(view.getByRole('alert').textContent).toBe('');
    const describedBy = input.getAttribute('aria-describedby') ?? '';
    expect(view.container.querySelector(`[id="${describedBy}"]`)?.textContent).toBe(
      '주소는 직접 입력합니다.'
    );
    expect(view.getByRole('button', { name: '주소 지우기' })).toBeTruthy();
    view.unmount();
  });
});
