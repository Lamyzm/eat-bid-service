import { beforeEach, describe, expect, mock, test } from 'bun:test';
import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { EmailSignInOutcome } from '@/shell/auth/auth-client';

/** provider 왕복은 여기서 증명하지 않는다. 화면이 결과 값 하나를 어떤 문장으로 옮기는지만 본다. */
let emailOutcome: EmailSignInOutcome | Error = 'signed-in';
let emailAttempts: Array<{ email: string; password: string; returnPath: unknown }> = [];
// 이 모듈을 mock하는 테스트 파일은 전부 같은 export 이름 집합을 둔다(use-account-session.test.tsx의 주석).
mock.module('@/shell/auth/auth-client', () => ({
  signInWithGoogle: async () => undefined,
  signInWithEmail: async (input: { email: string; password: string; returnPath: unknown }) => {
    emailAttempts.push(input);
    if (emailOutcome instanceof Error) throw emailOutcome;
    return emailOutcome;
  },
  signOutFromProvider: async () => undefined,
  useProviderSubject: () => undefined,
  isProviderAuthError: () => false
}));

const { EmailLoginForm } = await import('./email-login-form');

beforeEach(() => {
  emailOutcome = 'signed-in';
  emailAttempts = [];
});

function show(disabled = false) {
  return render(<EmailLoginForm returnPath='/today' disabled={disabled} autoSubmit={false} />);
}

// happy-dom에서 fireEvent.change는 React onChange를 트리거하지 않으므로(bid-rail.test.tsx의 주석) 실제 타이핑을 쓴다.
async function fillAndSubmit(screen: ReturnType<typeof show>, email: string, password: string) {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('이메일'), email);
  await user.type(screen.getByLabelText('비밀번호'), password);
  await user.click(screen.getByRole('button', { name: '이메일로 로그인' }));
}

describe('개발 로그인 폼', () => {
  test('입력한 자격과 복귀 경로를 그대로 넘기고, 자격 오류는 입력을 확인하라고만 말한다', async () => {
    emailOutcome = 'invalid-credentials';
    const screen = show();

    await fillAndSubmit(screen, 'dev@eatbid.local', 'wrong-password');

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('이메일 또는 비밀번호를 확인해 주세요.');
    expect(emailAttempts).toEqual([
      { email: 'dev@eatbid.local', password: 'wrong-password', returnPath: '/today' }
    ]);
    // 내부 사정을 화면에 설명하지 않는다.
    for (const banned of ['개발', '시드', 'provider', 'EATBID_DEV_LOGIN']) {
      expect(screen.container.textContent).not.toContain(banned);
    }
  });

  test('provider 호출 실패는 자격 오류와 다른 문장으로 말하고 다시 제출할 수 있게 둔다', async () => {
    emailOutcome = new Error('network');
    const screen = show();

    await fillAndSubmit(screen, 'dev@eatbid.local', 'eatbid-dev-login');

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('로그인하지 못했어요.');
    expect(screen.getByRole('button', { name: '이메일로 로그인' }).hasAttribute('disabled')).toBe(
      false
    );
  });

  test('인증 의존성이 없는 배포에서는 입력도 제출도 할 수 없다', () => {
    const screen = show(true);

    expect(screen.getByLabelText('이메일').hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('button', { name: '이메일로 로그인' }).hasAttribute('disabled')).toBe(
      true
    );
  });
});
