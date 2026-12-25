/**
 * @module 책임: 로그인 화면이 자바스크립트 없이도 바로 서는지, 그림이 도는 동안 아무것도 밀리지 않고 단추가 바로 답하는지, Google에서 돌아온 상태와 이용
 * 신청 뒤 상태가 제 글로 보이는지 검사한다(#1428).
 */
import { expect, test, type Page } from '@playwright/test';

import { DASHBOARD_HOME_PATH } from '../src/routing/dashboard';
import { SESSION_COOKIE_NAME, SLOW_SESSION_COOKIE_VALUE } from './support/session-fixture';

test.use({ storageState: { cookies: [], origins: [] } });

const SIGN_IN_PATH = '**/api/auth/sign-in/social';
const go = (page: Page) => page.getByRole('button', { name: /^Google로/ });

/** 보기 좋은 폭 넷과, 넓은 꼴이 시작되는 창·낮은 창이다. */
const WINDOWS = [
  { width: 1366, height: 768 },
  { width: 1920, height: 1080 },
  { width: 2560, height: 1440 },
  { width: 390, height: 844 },
  { width: 820, height: 1180 },
  { width: 910, height: 620 },
  { width: 320, height: 568 }
] as const;

test.describe('자바스크립트가 없을 때', () => {
  test.use({ javaScriptEnabled: false });

  test('첫 HTML만으로 로그인 칸과 단추, 첫 그림이 제자리에 선다', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('heading', { level: 1, name: '로그인 · 가입' })).toBeVisible();
    await expect(go(page)).toBeVisible();
    await expect(page.getByText('처음이어도 Google 계정으로 바로 가입돼요.')).toBeVisible();
    await expect(page.locator('.login-window svg')).toBeVisible();
  });
});

for (const { width, height } of WINDOWS) {
  test(`${width}×${height} 창에서 그림이 도는 동안 아무것도 밀리지 않고 단추와 약관이 창 안에 있다`, async ({
    page
  }) => {
    await page.setViewportSize({ width, height });
    await page.addInitScript(() => {
      const shifts = ((window as unknown as { eatbidShifts: number[] }).eatbidShifts =
        []) as number[];
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          shifts.push((entry as unknown as { value: number }).value);
        }
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await page.goto('/login');
    const before = await go(page).boundingBox();
    // 재생기가 붙으면 첫 그림(SVG)이 물러난다.
    await expect(page.locator('.login-window svg')).toHaveCount(0);
    await page.getByRole('button', { name: '전국 투찰 보기' }).click();
    await expect(page.getByText('8,514,842건')).toBeVisible();

    expect(await go(page).boundingBox()).toEqual(before);
    expect(
      await page.evaluate(() => (window as unknown as { eatbidShifts: number[] }).eatbidShifts)
    ).toEqual([]);
    for (const seen of [
      go(page),
      page.getByRole('link', { name: '이용약관' }),
      page.getByRole('link', { name: '개인정보처리방침' }),
      page.getByRole('link', { name: '도움말' })
    ]) {
      await expect(seen).toBeInViewport({ ratio: 1 });
    }
    // 가로로 넘치는 것은 없어야 한다.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  });
}

test('그림이 도는 도중에 눌러도 단추가 바로 답하고, 실패하면 로그인 화면으로 돌아올 주소를 함께 넘긴다', async ({
  page
}) => {
  let sent: unknown;
  await page.route(SIGN_IN_PATH, (route) => {
    // 답하지 않아 Google로 떠나는 동안을 붙잡아 둔다.
    sent = route.request().postDataJSON();
  });
  await page.goto('/login?next=%2Fwork');
  await expect(page.getByText('로그인하면 보던 화면으로 돌아가요.')).toBeVisible();
  await page.getByRole('button', { name: '낙찰 예시 보기' }).click();

  await go(page).click();
  await expect(go(page)).toHaveText('Google로 이동 중…', { timeout: 500 });
  await expect(go(page)).toBeFocused();
  await expect
    .poll(() => sent)
    .toMatchObject({ callbackURL: '/work', errorCallbackURL: '/login?next=%2Fwork' });
});

test('그림 코드를 끝내 받지 못해도 단추가 답하고, 막대는 장면의 글을 바꾼다', async ({ page }) => {
  let asked = 0;
  await page.route(/replay-player/, (route) => {
    asked += 1;
    return route.abort();
  });
  await page.route(SIGN_IN_PATH, () => undefined);
  await page.goto('/login');
  await expect.poll(() => asked).toBeGreaterThan(0);
  await page.getByRole('button', { name: '전국 투찰 보기' }).click();
  await expect(page.getByText('8,514,842건')).toBeVisible();
  await expect(page.locator('.login-window svg')).toBeVisible();
  await go(page).click();
  await expect(go(page)).toHaveText('Google로 이동 중…', { timeout: 500 });
});

test('새 이동·시각 기능이 없는 옛 브라우저에서도 단추가 답한다', async ({ page }) => {
  await page.addInitScript(() => {
    for (const name of ['navigation', 'Temporal']) {
      Object.defineProperty(window, name, { configurable: true, writable: true, value: undefined });
    }
    Reflect.deleteProperty(Document.prototype, 'startViewTransition');
  });
  await page.route(SIGN_IN_PATH, () => undefined);
  await page.goto('/login');
  await expect(page.locator('.login-window svg')).toHaveCount(0);
  await go(page).click();
  await expect(go(page)).toHaveText('Google로 이동 중…', { timeout: 500 });
});

test('장면이 다 그려져 쉬는 동안에는 그림을 다시 칠하지 않고 막대만 간다', async ({ page }) => {
  await page.addInitScript(() => {
    const seen = window as unknown as { eatbidPaints: number };
    seen.eatbidPaints = 0;
    const clear = CanvasRenderingContext2D.prototype.clearRect;
    CanvasRenderingContext2D.prototype.clearRect = function (...area) {
      seen.eatbidPaints += 1;
      clear.apply(this, area);
    };
  });
  const paints = () =>
    page.evaluate(() => (window as unknown as { eatbidPaints: number }).eatbidPaints);
  const bar = page.locator('.login-pick-fill').nth(2);
  const filled = () => bar.evaluate((element) => element.getBoundingClientRect().width);
  await page.goto('/login');
  await expect(page.locator('.login-window svg')).toHaveCount(0);
  await page.getByRole('button', { name: '전국 투찰 보기' }).click();
  // 막대가 혼자 가기 시작하면 그림은 다 그려진 것이다.
  await expect.poll(() => bar.evaluate((element) => element.getAnimations().length)).toBe(1);
  const [paintsBefore, filledBefore] = [await paints(), await filled()];
  await expect.poll(filled).toBeGreaterThan(filledBefore + 10);
  expect(await paints()).toBe(paintsBefore);
});

test('세션을 확인하는 동안 누른 단추도 바로 답하고, 확인이 끝나도 이동 중인 채로 남는다', async ({
  page,
  context,
  baseURL
}) => {
  await context.addCookies([
    { name: SESSION_COOKIE_NAME, value: SLOW_SESSION_COOKIE_VALUE, url: baseURL! }
  ]);
  let sent: unknown;
  await page.route(SIGN_IN_PATH, (route) => {
    sent = route.request().postDataJSON();
  });
  await page.goto('/login?next=%2Fwork', { waitUntil: 'commit' });
  // 재생기가 붙었으면 자바스크립트가 살아난 것이다. 그때 서버의 답은 아직 오지 않았다.
  await expect(page.locator('.login-window svg')).toHaveCount(0);
  await expect(page.getByText('처음이어도 Google 계정으로 바로 가입돼요.')).toBeVisible();
  await go(page).click();
  await expect(go(page)).toHaveText('Google로 이동 중…', { timeout: 500 });

  await expect(page.getByText('로그인하면 보던 화면으로 돌아가요.')).toBeVisible();
  await expect(go(page)).toHaveText('Google로 이동 중…');
  await expect(go(page)).toBeFocused();
  expect(sent).toMatchObject({ callbackURL: '/work' });
});

test('보던 화면 없이 온 사람이 취소하고 돌아와도 보던 화면이 있던 것으로 바뀌지 않는다', async ({
  page
}) => {
  let sent: unknown;
  await page.route(SIGN_IN_PATH, (route) => {
    sent = route.request().postDataJSON();
  });
  await page.goto('/login');
  await expect(page.locator('.login-window svg')).toHaveCount(0);
  await go(page).click();
  await expect
    .poll(() => sent)
    .toMatchObject({ callbackURL: DASHBOARD_HOME_PATH, errorCallbackURL: '/login' });
});

test('다른 화면에 갔다가 돌아와도 로고가 다시 펼쳐지지 않는다', async ({ page }) => {
  await page.goto('/login');
  await expect(page.locator('[data-unfolds]')).toHaveCount(0);
  await page.getByRole('link', { name: '도움말' }).click();
  await expect(page).toHaveURL(/\/help$/);
  await page.goBack();
  await expect(go(page)).toBeVisible();
  await expect(page.locator('#main-content').last()).toBeVisible();
  await expect(page.locator('[data-unfolds]')).toHaveCount(0);
});

test('Google로 떠나지 못하면 실패를 말하고 다시 누를 수 있다', async ({ page }) => {
  await page.route(SIGN_IN_PATH, (route) => route.abort());
  await page.goto('/login');
  await expect(page.locator('.login-window svg')).toHaveCount(0);
  await go(page).click();
  await expect(page.getByText('로그인하지 못했어요. 다시 눌러 주세요.')).toBeVisible();
  await expect(go(page)).toBeEnabled();
});

test('Google에서 실패하고 돌아오면 실패를 말하고, 스스로 취소하고 돌아오면 평소 모습이다', async ({
  page
}) => {
  const failure = page.getByText('로그인하지 못했어요. 다시 눌러 주세요.');
  await page.goto('/login?next=%2Fwork&error=state_mismatch');
  await expect(failure).toBeVisible();

  await page.goto('/login?next=%2Fwork&error=access_denied');
  await expect(page.getByText('로그인하면 보던 화면으로 돌아가요.')).toBeVisible();
  await expect(failure).toHaveCount(0);
});

test('실패하고 돌아온 사람이 도움말에 갔다가 새로 로그인 화면을 열면 앞의 실패가 남지 않는다', async ({
  page
}) => {
  const failure = page.getByText('로그인하지 못했어요. 다시 눌러 주세요.');
  await page.goto('/login?error=state_mismatch');
  await expect(failure).toBeVisible();
  await page.getByRole('link', { name: '도움말' }).click();
  await expect(page).toHaveURL(/\/help$/);
  await page.getByRole('link', { name: '로그인', exact: true }).first().click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(go(page).last()).toBeVisible();
  await expect(failure.filter({ visible: true })).toHaveCount(0);
});

test('이용권을 기다리는 사람이 로그인 화면을 열면 신청 상태가 보이고 거기서 홈으로 간다', async ({
  page,
  context,
  baseURL
}) => {
  await context.addCookies([
    { name: SESSION_COOKIE_NAME, value: 'fixture-home-2-nopass', url: baseURL! }
  ]);
  await page.goto('/login');
  await expect(page).toHaveURL(/\/login\/received$/);
  await expect(page.getByRole('heading', { level: 1, name: '이용 신청을 받았어요' })).toBeVisible();
  await expect(
    page.getByRole('img', { name: '이용 신청을 마쳤고 담당자 확인과 이용권이 남았어요.' })
  ).toBeVisible();
  await expect(page.getByText('e***@example.com')).toBeVisible();
  await expect(page.getByRole('button', { name: '다른 계정으로 로그인' })).toBeVisible();
  await page.getByRole('link', { name: '내 홈으로' }).click();
  await expect(page).toHaveURL(new RegExp(`${DASHBOARD_HOME_PATH}$`));
});

test('이용권이 있는 사람과 로그인하지 않은 사람은 신청 상태 화면에 서지 않는다', async ({
  page,
  context,
  baseURL
}) => {
  await page.goto('/login/received');
  await expect(page).toHaveURL(/\/login$/);

  await context.addCookies([{ name: SESSION_COOKIE_NAME, value: 'fixture-home-2', url: baseURL! }]);
  await page.goto('/login/received');
  await expect(page).toHaveURL(new RegExp(`${DASHBOARD_HOME_PATH}$`));
});

test.describe('카카오톡 안에서 연 로그인 화면', () => {
  test.use({
    userAgent:
      'Mozilla/5.0 (Linux; Android 15; SM-S931N; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36 KAKAOTALK/25.9.1 (INAPP)',
    viewport: { width: 390, height: 664 }
  });

  test('누를 때 한 번만 바깥 브라우저를 부르고, 열리지 않아도 안내와 주소 복사가 제자리에 남는다', async ({
    page
  }) => {
    // 이 주소를 받을 앱이 없는 브라우저는 부르지 못했다는 사실과 주소를 콘솔에 적는다.
    const opened: string[] = [];
    page.on('console', (message) => {
      if (message.text().includes('kakaotalk://')) opened.push(message.text());
    });
    let askedGoogle = false;
    await page.route(SIGN_IN_PATH, (route) => {
      askedGoogle = true;
      return route.abort();
    });
    await page.goto('/login?next=%2Fwork');
    await expect(page.locator('.login-window svg')).toHaveCount(0);
    expect(opened).toEqual([]);
    const before = await go(page).boundingBox();

    await go(page).click();
    await expect(page.getByText('크롬에서 열어 주세요.', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: '주소 복사' })).toBeInViewport({ ratio: 1 });
    await expect.poll(() => opened.length).toBe(1);
    expect(opened[0]).toContain(encodeURIComponent('/login?next=%2Fwork'));
    expect(await go(page).boundingBox()).toEqual(before);
    expect(askedGoogle).toBe(false);
  });
});
