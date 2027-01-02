import { expect, test, type Page } from '@playwright/test';

import { collectConsoleErrors } from './support/screen-checks';

/** 공개 화면 머리의 입구다. fixture 서버는 provider 경로를 재현하지 않으므로 세션 답을 여기서 만든다. */
const session = (page: Page, signedIn: boolean) =>
  page.route('**/api/auth/get-session', (route) =>
    route.fulfill({
      json: signedIn
        ? {
            user: { id: 'e2e-user', name: '예시 사장', email: 'owner@example.com' },
            session: { id: 'e2e-session', userId: 'e2e-user', expiresAt: '2099-01-01T00:00:00Z' }
          }
        : null
    })
  );

/** 도움말과 그 밖의 공개 화면은 머리의 안쪽이 다르므로 머리 전체에서 입구를 찾는다(#1713). */
const header = (page: Page) => page.getByRole('banner');

/** 부르는 순간부터 머리 안에서 난 밀림을 센다. 처음 그릴 때 본문 글꼴이 들어오며 난 것은 이 바꿈의 밀림이 아니다. */
const watchHeader = (page: Page) =>
  page.evaluate(() => {
    const seen = window as unknown as { headerShift: number };
    seen.headerShift = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        const { value, sources } = entry as PerformanceEntry & {
          readonly value: number;
          readonly sources: readonly { readonly node: Node | null }[];
        };
        if (sources.some(({ node }) => document.querySelector('header')?.contains(node)))
          seen.headerShift += value;
      }
    }).observe({ type: 'layout-shift' });
  });
const headerShift = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        requestAnimationFrame(() =>
          requestAnimationFrame(() =>
            resolve((window as unknown as { headerShift: number }).headerShift)
          )
        );
      })
  );

for (const path of ['/help', '/terms']) {
  test(`로그인한 사람의 ${path} 머리에는 로그인 대신 내 홈이 같은 폭으로 서고 머리가 움직이지 않는다`, async ({
    page
  }) => {
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const consoleErrors = collectConsoleErrors(page);
    await session(page, true);
    await page.route('**/api/auth/get-session', async (route) => {
      await held;
      await route.fallback();
    });
    await page.goto(path);
    const login = header(page).getByRole('link', { name: '로그인' });
    await expect(login).toBeVisible();
    const before = await login.boundingBox();

    await watchHeader(page);
    release();
    const home = header(page).getByRole('link', { name: '내 홈' });
    await expect(home).toHaveAttribute('href', '/home');
    await expect(login).toHaveCount(0);
    expect(await home.boundingBox()).toEqual(before);
    expect(await headerShift(page)).toBe(0);
    consoleErrors.expectNone();
  });
}

test('로그인하지 않은 사람의 첫 HTML과 머리는 로그인 그대로다', async ({ page, request }) => {
  const html = await (await request.get('/help')).text();
  expect(html).toContain('로그인</a>');
  expect(html).not.toContain('내 홈</');

  await session(page, false);
  const answered = page.waitForResponse('**/api/auth/get-session');
  await page.goto('/help');
  await answered;
  await expect(header(page).getByRole('link', { name: '로그인' })).toHaveAttribute('href', '/login');
  await expect(header(page).getByRole('link', { name: '내 홈' })).toHaveCount(0);
});
