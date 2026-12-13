import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { act, render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Temporal } from '@eatbid/domain';

/** 화면 주소는 Next 라우터 몫이다. 시험은 지금 주소를 바꿔 가며 신호가 켜진 주소에서만 덮는지 본다. */
const real = await import('next/navigation');
let pathname = '/work';
mock.module('next/navigation', () => ({
  ...real,
  useRouter: () => ({ refresh: () => undefined }),
  usePathname: () => pathname
}));

const { MaintenancePage } = await import('./state-page-maintenance');
const { SignInRequiredGate } = await import('./state-page-sign-in');
const { requireSignIn, resetSignInRequiredForTest, signInRequiredSnapshot } =
  await import('./state-page-signal');

/** 신호는 브라우저 주소에서 켜진 자리를 읽는다. 라우터 대역과 같은 주소로 맞춘다. */
function goTo(path: string) {
  pathname = path;
  window.history.replaceState(null, '', path);
}

beforeEach(() => goTo('/work'));
afterEach(() => resetSignInRequiredForTest());

describe('세션 끝 전체 화면', () => {
  test('신호가 켜지기 전에는 아무것도 그리지 않고, 켜지면 화면 전체를 `로그인이 필요해요`로 덮는다', async () => {
    const view = render(
      <>
        <button type='button'>뒤 화면 단추</button>
        <SignInRequiredGate onSignIn={async () => undefined} />
      </>
    );
    expect(document.querySelector('[data-slot="sign-in-required"]')).toBeNull();

    act(() => requireSignIn());
    const takeover = document.querySelector('[data-slot="sign-in-required"]');
    expect(takeover).not.toBeNull();
    expect(takeover?.textContent).toContain('로그인이 필요해요');
    // 뒤 화면은 남지만 눌리거나 초점을 받지 않는다.
    const behind = view.getByText('뒤 화면 단추').closest('div');
    expect((behind as HTMLElement).inert).toBe(true);
    // 낭독기가 새 상태부터 읽도록 제목이 초점을 받는다.
    expect(document.activeElement?.textContent).toBe('로그인이 필요해요');
    view.unmount();
  });

  test('`Google로 로그인`은 shell이 넘긴 로그인 시작을 부르고, 시작하지 못하면 다시 누를 수 있다', async () => {
    let started = 0;
    const view = render(
      <SignInRequiredGate
        onSignIn={async () => {
          started += 1;
          throw new Error('provider 실패');
        }}
      />
    );
    act(() => requireSignIn());
    const button = view.getByRole('button', { name: 'Google로 로그인' });
    await userEvent.click(button);
    expect(started).toBe(1);
    expect(button.getAttribute('aria-busy')).toBeNull();
    view.unmount();
  });

  test('신호는 켜진 주소에서만 덮고, 다른 주소(로그아웃 뒤 로그인 화면)로 옮기면 덮지 않는다', () => {
    goTo('/work');
    const view = render(<SignInRequiredGate onSignIn={async () => undefined} />);
    act(() => requireSignIn());
    expect(signInRequiredSnapshot()).toBe('/work');
    expect(document.querySelector('[data-slot="sign-in-required"]')).not.toBeNull();

    goTo('/login');
    view.rerender(<SignInRequiredGate onSignIn={async () => undefined} />);
    expect(document.querySelector('[data-slot="sign-in-required"]')).toBeNull();
    view.unmount();
  });

  test('덮은 뒤 body에 새로 붙는 팝업도 막고, 덮개가 사라지면 막은 것만 되돌린다', async () => {
    const already = document.createElement('div');
    already.inert = true;
    document.body.append(already);
    const view = render(<SignInRequiredGate onSignIn={async () => undefined} />);
    act(() => requireSignIn());

    const popup = document.createElement('div');
    document.body.append(popup);
    await act(async () => await Promise.resolve());
    expect(popup.inert).toBe(true);

    view.unmount();
    expect(popup.inert).toBe(false);
    // 덮기 전부터 막혀 있던 것은 우리가 푼 것이 아니다.
    expect(already.inert).toBe(true);
    popup.remove();
    already.remove();
  });
});

describe('점검 전체 화면', () => {
  const today = Temporal.PlainDate.from('2026-12-14');

  test('끝나는 시각을 알면 `지금 점검 중이에요` 아래에 한 줄로 적고 단추는 없다', () => {
    const view = render(
      <MaintenancePage
        today={today}
        endsAt={Temporal.ZonedDateTime.from('2026-12-14T15:30:00+09:00[Asia/Seoul]')}
      />
    );
    expect(view.getByRole('heading', { level: 1 }).textContent).toBe('지금 점검 중이에요');
    expect(view.getByRole('status').textContent).toContain('끝나는 시각');
    expect(view.queryByRole('button')).toBeNull();
    view.unmount();
  });

  test('끝나는 시각을 모르면 줄을 만들지 않는다', () => {
    const view = render(<MaintenancePage today={today} />);
    expect(view.getByRole('status').querySelectorAll('p')).toHaveLength(0);
    view.unmount();
  });
});
