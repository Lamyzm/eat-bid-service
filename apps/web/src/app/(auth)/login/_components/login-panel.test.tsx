import { afterEach, beforeEach, describe, expect, mock, spyOn, test } from 'bun:test';
import { act, render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

let googleAttempts: unknown[] = [];
let googleLeaves: () => Promise<void> = async () => undefined;
// 이 모듈을 mock하는 테스트 파일은 전부 같은 export 이름 집합을 둔다(use-account-session.test.tsx의 주석).
mock.module('@/shell/auth/auth-client', () => ({
  signInWithGoogle: async (returnPath: unknown) => {
    googleAttempts.push(returnPath);
    return await googleLeaves();
  },
  signInWithEmail: async () => 'signed-in',
  signOutFromProvider: async () => undefined,
  useProviderSubject: () => undefined,
  isProviderAuthError: () => false
}));

const { LoginAnswer, LoginPanel } = await import('./login-panel');

beforeEach(() => {
  googleAttempts = [];
  googleLeaves = async () => undefined;
});

const google = (screen: ReturnType<typeof render>) =>
  screen.getByRole('button', { name: /^Google로/ });

function show(answer: React.ComponentProps<typeof LoginAnswer> = {}) {
  return render(
    <LoginPanel>
      <LoginAnswer {...answer} />
    </LoginPanel>
  );
}

const browserAgent = Object.getOwnPropertyDescriptor(navigator, 'userAgent');
function openIn(userAgent: string) {
  Object.defineProperty(navigator, 'userAgent', { value: userAgent, configurable: true });
}
afterEach(() => {
  if (browserAgent) Object.defineProperty(navigator, 'userAgent', browserAgent);
  else Reflect.deleteProperty(navigator, 'userAgent');
});

describe('앱 안의 브라우저에서 누를 때', () => {
  test('Google로 보내지 않고 열 브라우저와 주소 복사를 보이며, 같은 단추에 초점이 남는다', async () => {
    openIn('Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) NAVER(inapp; search)');
    const user = userEvent.setup();
    const screen = show();
    expect(screen.queryByRole('button', { name: '주소 복사' })).toBeNull();

    await user.click(google(screen));

    expect(googleAttempts).toEqual([]);
    expect(google(screen).textContent).toBe('Google로 로그인');
    expect(document.activeElement).toBe(google(screen));
    expect(screen.getByText('사파리에서 열어 주세요.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: '주소 복사' }));
    expect(await screen.findByRole('button', { name: '복사했어요' })).toBeTruthy();
    expect(await navigator.clipboard.readText()).toBe(`${window.location.origin}/login`);
  });

  test('안내를 두고 다시 누르면 주소 복사로 데려가고, 복사가 모두 막히면 고를 수 있는 주소를 보인다', async () => {
    openIn('Mozilla/5.0 (Linux; Android 15; wv) NAVER(inapp; search)');
    const user = userEvent.setup();
    const screen = show();
    await user.click(google(screen));
    await user.click(google(screen));
    const copy = screen.getByRole('button', { name: '주소 복사' });
    expect(document.activeElement).toBe(copy);

    const clipboard = spyOn(navigator.clipboard, 'writeText').mockRejectedValue(
      new Error('NotAllowedError')
    );
    await user.click(copy);
    const address = await screen.findByText(`${window.location.origin}/login`);
    expect(document.activeElement).toBe(address);
    clipboard.mockRestore();

    // 눈으로 보는 글 하나와 읽어 주는 글 하나다.
    expect(screen.getAllByText(/^복사하지 못했어요/)).toHaveLength(2);
  });

  test('로그인할 수 없다는 답이 뒤늦게 오면 다른 브라우저로 보내지 않는다', async () => {
    openIn('Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) NAVER(inapp; search)');
    const user = userEvent.setup();
    const screen = show();
    await user.click(google(screen));

    screen.rerender(
      <LoginPanel>
        <LoginAnswer authUnavailable />
      </LoginPanel>
    );

    expect(screen.queryByText('사파리에서 열어 주세요.')).toBeNull();
    expect(screen.getByText('지금은 로그인할 수 없어요.')).toBeTruthy();
  });
});

describe('로그인 칸의 상태', () => {
  test('로그인하지 않은 사람도 Google 단추 아래에서 확장 설치 화면으로 갈 수 있다', () => {
    const screen = show();
    const install = screen.getByRole('link', { name: '확장 설치' });

    expect(install.getAttribute('href')).toBe('/help/install');
    expect(
      google(screen).compareDocumentPosition(install) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  test('누르면 곧바로 이동 중으로 바뀌고, 두 번 눌러도 한 번만 떠나며, 초점은 단추에 남는다', async () => {
    googleLeaves = () => new Promise(() => undefined);
    const user = userEvent.setup();
    const screen = show();
    const before = google(screen);

    await user.click(before);
    await user.click(google(screen));

    expect(google(screen)).toBe(before);
    expect(before.textContent).toBe('Google로 이동 중…');
    expect(before.getAttribute('aria-busy')).toBe('true');
    expect(document.activeElement).toBe(before);
    expect(screen.getByRole('status').textContent).toBe('Google로 이동 중…');
    expect(googleAttempts).toEqual([null]);
  });

  test('떠나지 못하면 실패를 말하고 단추를 되돌려 놓는다', async () => {
    googleLeaves = async () => {
      throw new Error('network');
    };
    const user = userEvent.setup();
    const screen = show();

    await user.click(google(screen));

    expect(screen.getByRole('alert').textContent).toBe('로그인하지 못했어요. 다시 눌러 주세요.');
    expect(google(screen).textContent).toBe('Google로 로그인');
  });

  test('Google에 다녀왔는데 로그인되지 않았으면 실패를 말하고, 스스로 취소하고 온 사람에게는 말하지 않는다', () => {
    const failed = show({ returnedWithFailure: true });
    expect(failed.getByRole('alert').textContent).toContain('로그인하지 못했어요.');
    failed.unmount();

    const cancelled = show();
    expect(cancelled.getByRole('alert').textContent).toBe('');
  });

  test('로그인할 수 없는 배포에서는 단추를 끄고 까닭만 말한다', () => {
    const screen = show({ authUnavailable: true, returnedWithFailure: true });

    expect(google(screen).getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByText('지금은 로그인할 수 없어요.')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toBe('');
  });

  test('Google 화면에서 뒤로 가기로 되살아나면 다시 누를 수 있다', async () => {
    googleLeaves = () => new Promise(() => undefined);
    const user = userEvent.setup();
    const screen = show();
    await user.click(google(screen));

    act(() => {
      const revived = new Event('pageshow');
      Object.defineProperty(revived, 'persisted', { value: true });
      window.dispatchEvent(revived);
    });

    expect(google(screen).textContent).toBe('Google로 로그인');
  });

  test('서버의 답이 뒤늦게 와도 누른 단추와 초점을 잃지 않고, 앞선 실패를 떠나는 사람에게 말하지 않는다', async () => {
    googleLeaves = () => new Promise(() => undefined);
    const user = userEvent.setup();
    const screen = render(<LoginPanel>답을 기다리는 중</LoginPanel>);
    const pressed = google(screen);
    await user.click(pressed);

    screen.rerender(
      <LoginPanel>
        <LoginAnswer returnedWithFailure />
      </LoginPanel>
    );

    expect(google(screen)).toBe(pressed);
    expect(pressed.textContent).toBe('Google로 이동 중…');
    expect(document.activeElement).toBe(pressed);
    expect(screen.getByRole('alert').textContent).toBe('');
  });

  test('서버의 답이 풀리면 실패 글과 꺼진 단추도 함께 풀린다', () => {
    const screen = show({ returnedWithFailure: true });
    const answer = (next: React.ComponentProps<typeof LoginAnswer>) =>
      screen.rerender(
        <LoginPanel>
          <LoginAnswer {...next} />
        </LoginPanel>
      );

    answer({ authUnavailable: true });
    expect(google(screen).getAttribute('aria-disabled')).toBe('true');

    answer({});
    expect(google(screen).getAttribute('aria-disabled')).not.toBe('true');
    expect(screen.getByRole('alert').textContent).toBe('');
  });

  test('떠나는 사이에 로그인할 수 없다는 답이 오면, 떠나지 못한 뒤에 다시 누르라고 하지 않는다', async () => {
    let fail = () => undefined as void;
    googleLeaves = () => new Promise((_, reject) => (fail = () => reject(new Error('network'))));
    const user = userEvent.setup();
    const screen = show();
    await user.click(google(screen));

    screen.rerender(
      <LoginPanel>
        <LoginAnswer authUnavailable />
      </LoginPanel>
    );
    await act(async () => fail());

    expect(google(screen).getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByRole('alert').textContent).toBe('');
  });
});
