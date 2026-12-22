import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { act, render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/**
 * 서버 화면 다시 받기는 Next 라우터 몫이다. 여기서는 `다시 시도`가 그 길을 부르는지만 본다. bun의 `mock.module`은 되돌려지지 않으므로
 * 다른 시험(empty-state)과 같은 꼴의 대역을 쓴다.
 */
const real = await import('next/navigation');
let refreshed = 0;
mock.module('next/navigation', () => ({
  ...real,
  useRouter: () => ({ refresh: () => (refreshed += 1) }),
  usePathname: () => window.location.pathname
}));

const { SectionBoundary, sectionFailureOf } = await import('./section-boundary');
const { SIGN_IN_REQUIRED_DIGEST, resetSignInRequiredForTest, signInRequiredSnapshot } =
  await import('./state-page-signal');

/** 서버 렌더 오류가 브라우저 경계에 닿는 모양이다 — 글은 지워지고 digest만 남는다. */
function serverError(digest: string): Error {
  return Object.assign(new Error('An error occurred in the Server Components render.'), { digest });
}

let failing: unknown = null;

function Roster() {
  if (failing !== null) throw failing;
  return <p>명단 열 줄</p>;
}

beforeEach(() => {
  refreshed = 0;
  failing = null;
  resetSignInRequiredForTest();
  // 경계가 잡은 오류도 React가 console.error로 알린다. 시험 출력만 어지럽히므로 이 파일에서는 막는다.
  console.error = () => undefined;
});

afterEach(() => resetSignInRequiredForTest());

describe('칸 경계의 실패 갈래', () => {
  test('세션 끝은 digest로 와도 status 401로 와도 `sign-in`, 그 밖은 모두 `read-failed`다', () => {
    expect(sectionFailureOf(serverError(SIGN_IN_REQUIRED_DIGEST))).toEqual({ kind: 'sign-in' });
    expect(sectionFailureOf({ name: 'HttpProblemError', status: 401 })).toEqual({
      kind: 'sign-in'
    });
    expect(
      sectionFailureOf(new Error('업무 오류', { cause: { name: 'HttpStatusError', status: 401 } }))
    ).toEqual({ kind: 'sign-in' });
    expect(sectionFailureOf(serverError('3021458871'))).toEqual({ kind: 'read-failed' });
    expect(sectionFailureOf({ name: 'HttpStatusError', status: 503 })).toEqual({
      kind: 'read-failed'
    });
    expect(sectionFailureOf({ name: 'HttpStatusError', status: 403 })).toEqual({
      kind: 'read-failed'
    });
    expect(sectionFailureOf(new TypeError('x is undefined'))).toEqual({ kind: 'read-failed' });
  });
});

describe('칸 경계', () => {
  test('칸이 잘 그려지면 자식만 그리고 실패 덩이는 없다', () => {
    const view = render(
      <SectionBoundary subject='명단' skeleton={<p>뼈대</p>}>
        <Roster />
      </SectionBoundary>
    );
    expect(view.getByText('명단 열 줄')).toBeDefined();
    expect(view.queryByRole('alert')).toBeNull();
    view.unmount();
  });

  test('칸이 실패하면 그 칸에만 `명단을 불러오지 못했어요`와 `다시 시도`를 그리고 바깥은 그대로다', () => {
    failing = serverError('3021458871');
    const view = render(
      <div>
        <p>위 칸</p>
        <SectionBoundary subject='명단' skeleton={<p>뼈대</p>}>
          <Roster />
        </SectionBoundary>
      </div>
    );
    expect(view.getByText('위 칸')).toBeDefined();
    expect(view.getByRole('alert').textContent).toContain('명단을 불러오지 못했어요');
    expect(view.getByRole('button', { name: '다시 시도' })).toBeDefined();
    expect(signInRequiredSnapshot()).toBeNull();
    // 칸 크기는 보이지 않게 남긴 뼈대가 정한다 — 실패 덩이와 같은 grid 칸에 겹쳐 있어 아래 칸이 밀리지 않는다.
    const reserve = view.container.querySelector('[data-failed="read-failed"] > [aria-hidden]');
    expect(reserve?.textContent).toBe('뼈대');
    expect(reserve?.className).toContain('invisible');
    expect(reserve?.className).toContain('row-start-1');
    view.unmount();
  });

  test('`다시 시도`는 넘긴 재시도가 없으면 서버 화면을 다시 받고 경계를 푼다', async () => {
    failing = serverError('3021458871');
    const view = render(
      <SectionBoundary subject='명단' skeleton={<p>뼈대</p>}>
        <Roster />
      </SectionBoundary>
    );
    failing = null;
    await userEvent.click(view.getByRole('button', { name: '다시 시도' }));
    expect(refreshed).toBe(1);
    expect(await view.findByText('명단 열 줄')).toBeDefined();
    view.unmount();
  });

  test('`다시 시도`는 넘긴 재시도가 있으면 그것을 부르고 서버 화면은 다시 받지 않는다', async () => {
    failing = serverError('3021458871');
    let retried = 0;
    const view = render(
      <SectionBoundary subject='명단' skeleton={<p>뼈대</p>} onRetry={() => (retried += 1)}>
        <Roster />
      </SectionBoundary>
    );
    failing = null;
    await userEvent.click(view.getByRole('button', { name: '다시 시도' }));
    expect(retried).toBe(1);
    expect(refreshed).toBe(0);
    expect(view.getByText('명단 열 줄')).toBeDefined();
    view.unmount();
  });

  test('세션 끝이면 칸에 실패 글을 그리지 않고 화면 전체 `page.sign-in` 신호를 켠다', () => {
    failing = serverError(SIGN_IN_REQUIRED_DIGEST);
    const view = render(
      <SectionBoundary subject='명단' skeleton={<p>뼈대</p>}>
        <Roster />
      </SectionBoundary>
    );
    expect(view.queryByRole('alert')).toBeNull();
    expect(view.queryByText('명단을 불러오지 못했어요')).toBeNull();
    expect(signInRequiredSnapshot()).toBe(window.location.pathname);
    expect(
      view.container.querySelector('[data-failed="sign-in"] > [aria-hidden]')?.textContent
    ).toBe('뼈대');
    view.unmount();
  });

  test('불러오는 동안 넘긴 뼈대를 그 칸 자리에 그린다', async () => {
    const { promise: pending, resolve } = Promise.withResolvers<void>();
    let ready = false;
    function Slow() {
      if (!ready) throw pending;
      return <p>명단 열 줄</p>;
    }
    const view = render(
      <SectionBoundary subject='명단' skeleton={<p>뼈대</p>}>
        <Slow />
      </SectionBoundary>
    );
    expect(view.getByText('뼈대')).toBeDefined();
    ready = true;
    await act(async () => resolve());
    expect(await view.findByText('명단 열 줄')).toBeDefined();
    view.unmount();
  });
});
