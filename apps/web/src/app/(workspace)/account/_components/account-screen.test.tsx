import { describe, expect, mock, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, waitFor } from '@testing-library/react';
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

const { AccountScreen } = await import('./account-screen');
const { BusinessRegisterForm } = await import('../_business/components/business-register-form');
const { BusinessLocationForm } = await import('../_business/components/business-location-form');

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

type Pass =
  | { readonly state: 'none' }
  | { readonly state: 'active'; readonly expiresOn: string; readonly endingSoon: boolean };

interface Seed {
  readonly businesses: typeof registered;
  readonly operatorPhone: string | null;
  readonly pass: Pass;
}

const NO_PASS: Pass = { state: 'none' };
let seed: Seed = { businesses: registered, operatorPhone: null, pass: NO_PASS };

function show(next: Partial<AccountSessionView>, returnPath?: string, nextSeed?: Partial<Seed>) {
  seed = { businesses: registered, operatorPhone: null, pass: NO_PASS, ...nextSeed };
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
    const scope = {
      principalId: next.session.principalId,
      workspaceId: next.session.workspace.workspaceId
    };
    client.setQueryData(accountQueries.contactPhone(scope).queryKey, { phoneNumber: null });
    client.setQueryData(accountQueries.operatorContact(scope).queryKey, {
      contact: { phoneNumber: seed.operatorPhone, bankAccount: null }
    });
    client.setQueryData(accountQueries.readiness(scope).queryKey, {
      businesses: seed.businesses.map((business, index) => ({
        businessId: business.businessId,
        firstEatObservedAt: index === 0 ? '2026-12-15T01:00:00Z' : null
      })),
      pass: seed.pass
    });
    client.setQueryData(accountQueries.businesses(scope).queryKey, { businesses: seed.businesses });
  }
  return render(
    <QueryClientProvider client={client}>
      <AccountScreen returnPath={returnPath} />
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

describe('내 계정 사업장 탭 상태', () => {
  test('미로그인이면 등록 화면 대신 로그인 안내와 복귀 경로를 담은 링크를 보여 준다', () => {
    const screen = show({ session: { state: 'unauthenticated' } });

    expect(screen.container.textContent).toContain('로그인이 필요해요');
    expect(
      screen.container.querySelector('a:not([data-slot="account-tab"])')?.getAttribute('href')
    ).toBe('/login?next=%2Faccount');
  });

  test('초기화 미완료는 미로그인과 다른 화면이며 명시적 시작 버튼을 보여 준다', () => {
    const screen = show({ session: { state: 'uninitialized', account } });

    expect(screen.container.textContent).toContain('시작하기');
    expect(screen.container.textContent).not.toContain('로그인이 필요해요');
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

  test('활성 세션은 준비 순서 다음에 사업장 판을 두고 추가 칸은 그 판 머리에 서며 옛 제목을 쓰지 않는다', () => {
    const screen = show({ session: active, principalId: active.principalId });
    const text = screen.container.textContent ?? '';

    // 화면 제목 `내 계정`은 탭들이 함께 쓰는 layout이 그린다(#317).
    expect(text).not.toContain('내 설정');
    expect(text.indexOf('준비 순서')).toBeLessThan(text.indexOf('사업장 2곳'));
    // 와이어 내 계정 A안: 추가 칸은 사업장 판 머리 오른쪽이다.
    const panel = screen.getByRole('region', { name: '사업장 2곳' });
    expect(panel.querySelector('[data-slot="business-add"]')).toBeTruthy();
    expect(screen.getByLabelText('사업자등록번호').getAttribute('placeholder')).toBe(
      '사업자등록번호 123-45-67890'
    );
  });

  test('이용권이 없으면 열리는 것을 사실로 말하고, 문의 번호가 없으면 문의 줄을 그리지 않는다', () => {
    const screen = show({ session: active, principalId: active.principalId });
    const text = screen.container.textContent ?? '';

    expect(text).toContain('이용권 없음');
    expect(text).toContain('이용권이 생기면 eaT 화면에 값이 나와요');
    expect(text).not.toContain('문의');
    expect(text).toContain('연락받을 번호');
    expect(screen.getByRole('button', { name: '번호 적기' })).toBeTruthy();
  });

  test('운영 설정에 문의 번호가 있으면 이용권 줄에 전화로 걸 수 있게 보인다', () => {
    const screen = show({ session: active, principalId: active.principalId }, undefined, {
      operatorPhone: '010-2222-3333'
    });

    // 준비 순서 줄과 넓은 화면 이용권 판이 같은 줄을 갖고, 폭에 따라 하나만 보인다(account-screen.css).
    for (const link of screen.getAllByRole('link', { name: '010-2222-3333' })) {
      expect(link.getAttribute('href')).toBe('tel:010-2222-3333');
    }
  });

  test('이용 중이면 만료일과 입금 확인 뒤 연장만 말하고 금액·계좌는 보이지 않는다', () => {
    const screen = show({ session: active, principalId: active.principalId }, undefined, {
      pass: { state: 'active', expiresOn: '2027-03-31', endingSoon: false }
    });
    const text = screen.container.textContent ?? '';

    expect(text).toContain('이용 중');
    expect(text).toContain('2027-03-31');
    expect(text).toContain('입금 확인 뒤 연장');
    // 요금 방식이 정해지기 전에는 금액·입금 계좌를 그리지 않는다(10-next-batch §10.5 1번).
    expect(text).not.toContain('원');
    expect(text).not.toContain('계좌');
    // 이용권이 있으면 대기 그림을 세우지 않는다.
    expect(text).not.toContain('🤝');
  });

  test('이용권이 없으면 준비 순서 머리에 대기 그림을 세운다', () => {
    const screen = show({ session: active, principalId: active.principalId });
    expect(
      screen.container.querySelector('#readiness-title')?.parentElement?.textContent
    ).toContain('🤝');
  });

  test('사업장이 둘 이상이면 표로 보이고 확장 연결 수와 사업장별 연결 날짜를 함께 보인다', () => {
    const screen = show({ session: active, principalId: active.principalId });
    const text = screen.container.textContent ?? '';

    expect(screen.getByRole('table', { name: '등록한 사업장' })).toBeTruthy();
    expect(text).toContain('2곳 중 1곳 연결');
    expect(text).toContain('연결됨 12-15');
    expect(text).toContain('124-81-00998');
    expect(text).toContain('220-81-62517');
  });

  test('이름 없는 사업장은 다른 화면과 같은 등록 순서 이름으로 사업자번호 옆에 선다', () => {
    const screen = show({ session: active, principalId: active.principalId });

    expect(screen.getByRole('rowheader', { name: /2번 사업장/ })).toBeTruthy();
    expect(screen.container.textContent).not.toContain('업체 이름 없음');
  });

  test('투찰 기록 칸은 내부 말 없이 찾았는지만 말한다', () => {
    const screen = show({ session: active, principalId: active.principalId });
    const text = screen.container.textContent ?? '';

    expect(text).toContain('찾았어요');
    expect(text).toContain('아직 못 찾았어요');
    for (const banned of ['참여 기록 없음', '확인된 사업자', '미참여', '수집 원본']) {
      expect(text).not.toContain(banned);
    }
  });

  test('표의 고치기를 누르면 그 줄 아래에 저장된 주소와 빼기가 펴진다', async () => {
    const screen = show({ session: active, principalId: active.principalId });
    const user = userEvent.setup();

    expect(screen.queryByLabelText('사업장 주소 (선택)')).toBeNull();
    const [first] = screen.getAllByRole('button', { name: /고치기/ });
    if (first === undefined) throw new Error('고치기 단추가 없다');
    await user.click(first);

    expect(first.getAttribute('aria-expanded')).toBe('true');
    expect((screen.getByLabelText('사업장 주소 (선택)') as HTMLInputElement).value).toBe(
      '서울특별시 중구 세종대로 110'
    );
    expect(screen.getByRole('button', { name: /목록에서 빼기/ })).toBeTruthy();
  });

  test('사업장이 한 곳이면 표가 아니라 카드로 보이고 주소 칸이 바로 열려 있다', () => {
    const [only] = registered;
    if (only === undefined) throw new Error('표본이 없다');
    const screen = show({ session: active, principalId: active.principalId }, undefined, {
      businesses: [only]
    });

    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.container.textContent).toContain('연결됨 12-15');
    expect(screen.getByLabelText('사업장 주소 (선택)')).toBeTruthy();
  });

  test('사업장이 아직 없으면 사업장 판에 빈 목록 글과 추가 칸이 서고 준비 순서는 등록 전이다', () => {
    const screen = show({ session: active, principalId: active.principalId }, undefined, {
      businesses: []
    });

    const add = screen.getByRole('button', { name: '사업장 추가' });
    expect(add.closest('[data-slot="business-add"]')).toBeTruthy();
    expect(screen.container.textContent).toContain('아직 등록한 사업장이 없어요');
    expect(screen.container.textContent).toContain('등록 전');
  });

  test('member는 등록 입력이 비활성이고 이유를 문장으로 말한다', () => {
    const screen = show({
      session: { ...active, workspace: { ...active.workspace, role: 'member' } },
      principalId: active.principalId
    });

    expect(screen.container.textContent).toContain('사업장 추가는 관리자만 할 수 있어요');
    expect(screen.getByLabelText('사업자등록번호').hasAttribute('disabled')).toBe(true);
  });
});

const formScope = { principalId: '1', workspaceId: '1' };

function showRegister() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } }
  });
  const view = render(
    <QueryClientProvider client={client}>
      <BusinessRegisterForm scope={formScope} canWrite primary awaitingPass />
    </QueryClientProvider>
  );
  return { view, client };
}

describe('사업장 추가 폼', () => {
  test('사업자등록번호 꼴 오류는 그 칸 아래에 뜨고 칸 설명으로 이어지며, 공용 실패 줄은 비어 있다', async () => {
    const { view } = showRegister();
    const user = userEvent.setup();
    const input = view.getByLabelText('사업자등록번호');

    await user.type(input, '123');
    await user.click(view.getByRole('button', { name: '사업장 추가' }));

    await waitFor(() => expect(input.getAttribute('aria-invalid')).toBe('true'));
    const describedBy = input.getAttribute('aria-describedby') ?? '';
    const error = view.container.querySelector(`[id="${describedBy}"]`);
    expect(error?.textContent).toBe('숫자 열 자리 사업자등록번호를 확인해 주세요.');
    expect(view.getByRole('alert').textContent).toBe('');
    view.unmount();
  });

  test('등록 알림 줄은 처음부터 자리를 잡은 채 비어 있고 전화번호 칸은 이 폼에 없다', () => {
    const { view } = showRegister();

    const notice = view.container.querySelector('[data-slot="register-notice"]');
    expect(notice?.getAttribute('role')).toBe('status');
    expect(notice?.textContent).toBe('');
    expect(view.queryByLabelText('전화번호 (선택)')).toBeNull();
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
  test('실패 글 자리는 처음부터 알림 역할로 비어 있고 주소 지우기가 있다', () => {
    const view = render(
      <QueryClientProvider client={new QueryClient()}>
        <BusinessLocationForm business={locatedBusiness} scope={formScope} canWrite />
      </QueryClientProvider>
    );
    expect(view.getByLabelText('사업장 주소 (선택)')).toBeTruthy();
    expect(view.getByRole('alert').textContent).toBe('');
    expect(view.getByRole('button', { name: '주소 지우기' })).toBeTruthy();
    view.unmount();
  });
});
