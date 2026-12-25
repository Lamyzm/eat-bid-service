import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { accountQueries } from '@/api/account';
import { EAT_SITE_URL, EXTENSION_STORE_URL } from '@/shared/lib/external-urls';

import {
  installExtension,
  noExtension,
  OLD,
  READY,
  restoreChrome,
  type Answer
} from '../__fixtures__/fake-chrome';
import type { EatNotice } from '../utils/open-way';
import { OpenInEat } from './open-in-eat';

const NOTICE: EatNotice = {
  externalBidId: '900000000001',
  displayBidNo: 'E261225-000001-0',
  school: '가온중학교'
};
const PC_CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/143.0.0.0 Safari/537.36';
const PHONE = 'Mozilla/5.0 (Linux; Android 15) Chrome/143.0.0.0 Mobile Safari/537.36';

const agent = Object.getOwnPropertyDescriptor(navigator, 'userAgent');
const clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
const openWindow = window.open;

/** 누르는 동안 있었던 일을 차례로 적는다. 복사가 새 창보다 먼저여야 한다. */
let happened: string[] = [];

function browser(userAgent: string) {
  Object.defineProperty(navigator, 'userAgent', { value: userAgent, configurable: true });
}
function clipboardThat(works: boolean) {
  const writeText = async (value: string) => {
    if (!works) throw new Error('denied');
    happened.push(`복사 ${value}`);
  };
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
}
const restore = (name: 'userAgent' | 'clipboard', was: PropertyDescriptor | undefined) =>
  was ? Object.defineProperty(navigator, name, was) : Reflect.deleteProperty(navigator, name);

beforeEach(() => {
  happened = [];
  browser(PC_CHROME);
  window.open = ((url: string, target: string) => {
    happened.push(`새 창 ${url} ${target}`);
    return null;
  }) as typeof window.open;
});
afterEach(() => {
  cleanup();
  restoreChrome();
  restore('userAgent', agent);
  restore('clipboard', clipboard);
  window.open = openWindow;
});

const scope = { principalId: '11', workspaceId: '21' };

/** 계정 자리처럼 세션을 보고 있는 화면이다. */
function AccountSeat() {
  useQuery({
    ...accountQueries.session('subject-1'),
    queryFn: () => new Promise<never>(() => undefined),
    staleTime: Number.POSITIVE_INFINITY
  });
  return null;
}

/** `connected`는 이 계정이 확장으로 eaT에 연결한 적이 있는가다. `null`이면 아직 읽지 못했다. */
function setup({
  connected = false,
  signedIn = true,
  notice: first = NOTICE
}: {
  readonly connected?: boolean | null;
  readonly signedIn?: boolean;
  readonly notice?: EatNotice;
} = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, refetchOnMount: false } }
  });
  const active = {
    state: 'active',
    principalId: scope.principalId,
    workspace: { workspaceId: scope.workspaceId, name: '가나푸드', role: 'owner' }
  };
  client.setQueryData(
    accountQueries.session('subject-1').queryKey,
    (signedIn ? active : { state: 'unauthenticated' }) as never
  );
  const { queryKey } = accountQueries.readiness(scope);
  const connect = (yes: boolean) =>
    client.setQueryData(queryKey, {
      businesses: [{ firstEatObservedAt: yes ? '2026-12-01T00:00:00Z' : null }]
    } as never);
  if (connected === null)
    void client.prefetchQuery({ queryKey, queryFn: () => new Promise<never>(() => undefined) });
  else connect(connected);
  // `userEvent.setup`은 클립보드를 제 것으로 바꾼다. 대역은 그 뒤에 넣는다.
  const user = userEvent.setup();
  clipboardThat(true);
  const tree = (notice: EatNotice) => (
    <QueryClientProvider client={client}>
      <AccountSeat />
      <OpenInEat place='card' notice={notice} />
      <input aria-label='다른 칸' />
    </QueryClientProvider>
  );
  const screen = render(tree(first));
  return { user, screen, connect, show: (notice: EatNotice) => screen.rerender(tree(notice)) };
}

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)));
const comeBack = async () => {
  window.dispatchEvent(new Event('focus'));
  await settle();
};
const extensionThat =
  (open: Answer): Answer =>
  (message) =>
    message.type === 'eatbid:presence' ? READY : open(message);

describe('eaT에서 열기 단추(#1438)', () => {
  test('확장이 있으면 누를 때만 그 공고를 열어 달라고 하고, 여는 동안 여는 중이라고 한다', async () => {
    let shown: (reply: unknown) => void = () => undefined;
    const { heard } = installExtension(
      extensionThat(() => new Promise((resolve) => (shown = resolve)))
    );
    const { user, screen } = setup();
    const button = await screen.findByRole('button', { name: 'eaT에서 열기 (가온중학교)' });
    expect(heard.map(({ type }) => type)).toEqual(['eatbid:presence']);
    await user.click(button);
    expect(heard.at(-1)).toEqual({ type: 'eatbid:open-notice', externalBidId: '900000000001' });
    expect(button.textContent).toBe('여는 중…');
    expect(screen.getByRole('status').textContent).toBe('여는 중…');
    expect(button.getAttribute('aria-busy')).toBe('true');
    expect(button.getAttribute('aria-haspopup')).toBeNull();
    shown({ ok: true });
    await waitFor(() => expect(button.textContent).toBe('eaT에서 열기'));
    expect(screen.getByRole('status').textContent).toBe('');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(happened).toEqual([]);
  });

  test('확장이 공고를 열지 못하면 공고번호로 찾게 안내한다', async () => {
    installExtension(extensionThat(() => ({ ok: false, reason: 'not-shown' })));
    const { user, screen } = setup();
    await user.click(await screen.findByRole('button', { name: 'eaT에서 열기 (가온중학교)' }));
    const bubble = await screen.findByRole('dialog', { name: '이 공고를 열지 못했어요' });
    expect(bubble.textContent).toContain('E261225-000001-0');
    await user.click(screen.getByRole('button', { name: '공고번호 복사' }));
    expect(happened).toEqual(['복사 E261225-000001-0']);
  });

  test('열지 못했다는 말풍선이 떠 있을 때 다시 누르면 닫기만 하지 않고 다시 연다', async () => {
    let works = false;
    const { heard } = installExtension(
      extensionThat(() => (works ? { ok: true } : { ok: false, reason: 'not-shown' }))
    );
    const { user, screen } = setup();
    const button = await screen.findByRole('button', { name: 'eaT에서 열기 (가온중학교)' });
    await user.click(button);
    await screen.findByRole('dialog', { name: '이 공고를 열지 못했어요' });
    works = true;
    act(() => button.focus());
    await user.keyboard('{Enter}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(heard.filter(({ type }) => type === 'eatbid:open-notice')).toHaveLength(2);
  });

  test('답이 늦어 다른 칸을 쓰고 있으면 초점을 가져오지 않고 열지 못했다고 읽어 준다', async () => {
    let answer: (reply: unknown) => void = () => undefined;
    installExtension(extensionThat(() => new Promise((resolve) => (answer = resolve))));
    const { user, screen } = setup();
    await user.click(await screen.findByRole('button', { name: 'eaT에서 열기 (가온중학교)' }));
    const other = screen.getByRole('textbox', { name: '다른 칸' });
    await user.click(other);
    answer({ ok: false, reason: 'not-shown' });
    expect((await screen.findByRole('alert')).textContent).toContain('이 공고를 열지 못했어요');
    await settle();
    expect(document.activeElement).toBe(other);
  });

  test('공고번호가 없는 공고를 열지 못하면 번호로 찾으라고 하지 않는다', async () => {
    installExtension(extensionThat(() => ({ ok: false, reason: 'not-shown' })));
    const { user, screen } = setup({ notice: { ...NOTICE, displayBidNo: null } });
    await user.click(await screen.findByRole('button', { name: 'eaT에서 열기 (가온중학교)' }));
    const bubble = await screen.findByRole('dialog', { name: '이 공고를 열지 못했어요' });
    expect(bubble.textContent).toBe('이 공고를 열지 못했어요');
  });

  test('확장의 첫 답이 오기 전에 누르면 그 답을 기다려 정한다', async () => {
    let answer: (reply: unknown) => void = () => undefined;
    const { heard } = installExtension((message) =>
      message.type === 'eatbid:presence'
        ? new Promise((resolve) => (answer = resolve))
        : { ok: true }
    );
    const { user, screen } = setup();
    await user.click(screen.getByRole('button', { name: /eaT에서 열기/ }));
    expect(happened).toEqual([]);
    answer(READY);
    await waitFor(() => expect(heard.at(-1)!.type).toBe('eatbid:open-notice'));
    expect(happened).toEqual([]);
  });

  test('여는 중에 다시 누르면 마지막 누름의 답만 남긴다', async () => {
    const replies: ((reply: unknown) => void)[] = [];
    installExtension(extensionThat(() => new Promise((resolve) => replies.push(resolve))));
    const { user, screen } = setup();
    const button = await screen.findByRole('button', { name: 'eaT에서 열기 (가온중학교)' });
    await user.click(button);
    await user.keyboard('{Enter}');
    expect(replies).toHaveLength(2);
    replies[0]!({ ok: false, reason: 'not-shown' });
    await settle();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(button.textContent).toBe('여는 중…');
    replies[1]!({ ok: true });
    await waitFor(() => expect(button.textContent).toBe('eaT에서 열기'));
  });

  test('두 번 누르기는 한 번으로 본다', async () => {
    const { heard } = installExtension(extensionThat(() => ({ ok: true })));
    const { user, screen } = setup();
    await user.dblClick(await screen.findByRole('button', { name: 'eaT에서 열기 (가온중학교)' }));
    await settle();
    expect(heard.filter(({ type }) => type === 'eatbid:open-notice')).toHaveLength(1);
    cleanup();
    noExtension();
    await comeBack();
    const without = setup();
    await without.user.dblClick(await without.screen.findByRole('button', { name: /확장 필요/ }));
    expect(await without.screen.findByRole('dialog')).not.toBeNull();
  });

  test('확장이 없으면 확장 필요를 보이고, 누르면 아무것도 열지 않고 크롬에 추가로 안내한다', async () => {
    noExtension();
    const { user, screen } = setup();
    const button = await screen.findByRole('button', {
      name: 'eaT에서 열기, 확장 필요 (가온중학교)'
    });
    expect(button.textContent).toContain('확장 필요');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    await user.click(button);
    await screen.findByRole('dialog', {
      name: '크롬 확장을 추가하면 이\u00a0공고를 바로 열 수 있어요'
    });
    expect(screen.getByRole('link', { name: '크롬에 추가' }).getAttribute('href')).toBe(
      EXTENSION_STORE_URL
    );
    expect(happened).toEqual([]);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(button);
  });

  test('확장을 추가하고 돌아오면 새로고침 없이 바뀌고 초점이 원래 단추로 간다', async () => {
    noExtension();
    const { user, screen } = setup();
    const button = await screen.findByRole('button', {
      name: 'eaT에서 열기, 확장 필요 (가온중학교)'
    });
    await user.click(button);
    await screen.findByRole('link', { name: '크롬에 추가' });
    const { heard } = installExtension(extensionThat(() => ({ ok: true })));
    await comeBack();
    const told = await screen.findByText('확장을 추가했어요');
    expect(told.closest('[role=status]')).not.toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('link', { name: '크롬에 추가' })).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(button));
    expect(heard.map(({ type }) => type)).toEqual(['eatbid:presence']);
    await user.keyboard('{Enter}');
    await waitFor(() => expect(heard.at(-1)!.type).toBe('eatbid:open-notice'));
  });

  test('저절로 닫힌 확장 안내는 할 일이 되돌아와도 누르기 전에는 다시 열리지 않는다', async () => {
    noExtension();
    const { user, screen, connect } = setup();
    const name = 'eaT에서 열기, 확장 필요 (가온중학교)';
    await user.click(await screen.findByRole('button', { name }));
    await screen.findByRole('link', { name: '크롬에 추가' });
    connect(true);
    await settle();
    expect(screen.queryAllByRole('dialog').length).toBe(0);
    connect(false);
    await screen.findByRole('button', { name });
    await settle();
    expect(screen.queryAllByRole('dialog').length).toBe(0);
  });

  test('연결한 적이 있으면 확장이 답하지 않아도 공고번호를 복사하고 eaT 첫 화면을 연다', async () => {
    noExtension();
    const { user, screen } = setup({ connected: true });
    await settle();
    await user.click(
      screen.getByRole('button', { name: 'eaT에서 열기, 첫 화면이 새 창으로 열림 (가온중학교)' })
    );
    await screen.findByRole('dialog', { name: '공고번호를 복사했어요' });
    expect(happened).toEqual(['복사 E261225-000001-0', `새 창 ${EAT_SITE_URL} _blank`]);
  });

  test('로그인하지 않았거나 연결한 적이 있는지 읽지 못했거나 확장이 옛 버전이면 확장이 없다고 하지 않는다', async () => {
    const name = 'eaT에서 열기, 첫 화면이 새 창으로 열림 (가온중학교)';
    noExtension();
    const unread = setup({ connected: null });
    await settle();
    expect(unread.screen.getByRole('button', { name })).not.toBeNull();
    cleanup();
    const signedOut = setup({ signedIn: false });
    await settle();
    expect(signedOut.screen.getByRole('button', { name })).not.toBeNull();
    cleanup();
    installExtension(() => OLD);
    const old = setup();
    await settle();
    expect(old.screen.getByRole('button', { name })).not.toBeNull();
  });

  test('브라우저가 복사를 막으면 복사했다고 말하지 않는다', async () => {
    noExtension();
    const { user, screen } = setup({ connected: true });
    clipboardThat(false);
    await settle();
    await user.click(screen.getByRole('button', { name: /첫 화면이 새 창으로 열림/ }));
    await screen.findByRole('dialog', { name: 'eaT에서 공고번호로 찾아보세요' });
    expect(screen.queryByText('공고번호를 복사했어요')).toBeNull();
    expect(happened).toEqual([`새 창 ${EAT_SITE_URL} _blank`]);
  });

  test('휴대폰에서는 공고번호를 복사하고 PC 크롬에서 열 수 있다고 알린다', async () => {
    browser(PHONE);
    noExtension();
    const { user, screen } = setup();
    await user.click(await screen.findByRole('button', { name: '공고번호 복사 (가온중학교)' }));
    const bubble = await screen.findByRole('dialog', {
      name: 'PC 크롬에서는 이\u00a0공고를 바로 열 수 있어요'
    });
    expect(bubble.textContent).toContain('복사됨');
    expect(happened).toEqual(['복사 E261225-000001-0']);
  });

  test('휴대폰에서 복사가 막히면 복사하지 못했다고 말하고 공고번호를 그대로 보인다', async () => {
    browser(PHONE);
    noExtension();
    const { user, screen } = setup();
    clipboardThat(false);
    await user.click(await screen.findByRole('button', { name: '공고번호 복사 (가온중학교)' }));
    const bubble = await screen.findByRole('dialog', { name: '공고번호를 복사하지 못했어요' });
    expect(bubble.textContent).toContain('E261225-000001-0');
    expect(happened).toEqual([]);
  });

  test('다른 공고를 고르면 앞 공고의 말풍선을 이어받지 않는다', async () => {
    noExtension();
    const { user, screen, show } = setup();
    await user.click(await screen.findByRole('button', { name: /확장 필요/ }));
    await screen.findByRole('dialog');
    show({
      externalBidId: '900000000002',
      displayBidNo: 'E261225-000002-0',
      school: '나래초등학교'
    });
    await settle();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: /나래초등학교/ })).not.toBeNull();
  });
});
