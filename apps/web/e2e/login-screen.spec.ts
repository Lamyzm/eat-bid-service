/**
 * @module 책임: 로그인 화면에서 그림이 도는 동안 아무것도 밀리지 않고 단추가 바로 답하는지, Google에서 돌아온 상태와 이용
 * 신청 뒤 상태가 제 글로 보이는지 검사한다(#1428).
 */
import { expect, test, type Page } from '@playwright/test';

import { DASHBOARD_HOME_PATH } from '../src/routing/dashboard';
import {
  ACTIVE_SESSION_COOKIE_VALUE,
  SESSION_COOKIE_NAME,
  SLOW_SESSION_COOKIE_VALUE
} from './support/session-fixture';

test.use({ storageState: { cookies: [], origins: [] } });

// dev 서버는 처음 여는 화면을 그때 컴파일한다. 링크를 누른 뒤에 컴파일하면 주소가 5초 안에 바뀌지 않아(#1560) 도착 화면을 먼저 한 번 연다.
// 앞서 돈 파일이 열어 두었으리라고 기대지 않는다 — 조각 계획이 바뀌면 같은 서버에서 도는 파일이 달라진다. 홈은 로그인해야 컴파일된다.
test.beforeAll(async ({ request }) => {
  const signedIn = { cookie: `${SESSION_COOKIE_NAME}=${ACTIVE_SESSION_COOKIE_VALUE}` };
  await expect(await request.get(DASHBOARD_HOME_PATH, { headers: signedIn })).toBeOK();
  await expect(await request.get('/help')).toBeOK();
});

const SIGN_IN_PATH = '**/api/auth/sign-in/social';
const go = (page: Page) => page.getByRole('button', { name: /^Google로/ });

/** 그림은 React가 살아난 뒤에만 돈다. 그전에 누른 것은 아무도 받지 않으므로 누르는 시험은 이것을 먼저 기다린다. */
async function alive(page: Page) {
  await expect(go(page)).toBeVisible();
  await expect(page.locator('.login-replay[data-playing]')).toBeVisible();
}

/** 전국 장면의 보이는 제목이다. 고른 장면은 낭독기에도 같은 글로 알려 그림 안에서만 찾는다. */
const caption = (page: Page) => page.locator('.login-captions').getByText('8,514,842건');

/** 좁은 칸은 이름이 보인 뒤에 누르고, 마우스는 그림 밖으로 치운다. 그림 위에 두면 그 장면에 멈춰 있다. */
async function pick(page: Page, name: string) {
  await expect(page.locator('.login-slot-standing')).toHaveCount(2);
  await page.getByRole('button', { name }).click();
  await page.mouse.move(0, 0);
}

/** 그림이 다 그려져 쉬는 동안 막대가 혼자 가는 움직임의 수다. 장면이 바뀔 때 막대 색이 바뀌는 전환은 세지 않는다. */
const barRuns = (page: Page) =>
  page
    .locator('.login-bar-fill')
    .evaluateAll(
      (bars) =>
        bars.flatMap((bar) => bar.getAnimations()).filter((run) => !(run instanceof CSSTransition))
          .length
    );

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

// 개발 서버에만 있는 조회 도구 단추가 휴대폰 폭에서 장면 막대를 덮는다. 배포판에는 없는 것이라 이 시험에서만 감춘다.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync('.tsqd-parent-container { display: none !important; }');
    document.adoptedStyleSheets = [sheet];
  });
});

for (const { width, height } of WINDOWS) {
  test(`${width}×${height} 창에서 그림이 도는 동안 아무것도 밀리지 않고 단추와 약관이 창 안에 있다`, async ({
    page
  }) => {
    await page.setViewportSize({ width, height });
    // 글꼴을 처음 받을 때는 글자 폭이 몇 px 바뀐다. 그림이 미는지만 보려고 글꼴을 먼저 받아 두고 다시 연다.
    await page.goto('/login');
    await page.evaluate(() => document.fonts.ready);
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
    await alive(page);
    await pick(page, '전국 투찰 보기');
    await expect(caption(page)).toBeVisible();

    // 가장 작은 창에서는 좁은 칸이 첫 화면 아래에 있어 누르러 내려갔다 온다.
    await page.evaluate(() => window.scrollTo(0, 0));
    expect(await go(page).boundingBox()).toEqual(before);
    expect(
      await page.evaluate(() => (window as unknown as { eatbidShifts: number[] }).eatbidShifts)
    ).toEqual([]);
    for (const seen of [
      go(page),
      page.getByRole('link', { name: '확장 설치' }),
      page.getByRole('link', { name: '이용약관' }),
      page.getByRole('link', { name: '개인정보처리방침' }),
      page.getByRole('link', { name: '도움말' })
    ]) {
      await expect(seen).toBeInViewport({ ratio: 1 });
    }
    // 가로로 넘치는 것도, 오른쪽에 남는 띠도 없어야 한다.
    expect(await page.evaluate(() => document.documentElement.clientWidth)).toBe(width);
    expect((await page.locator('.login-stage').boundingBox())?.width).toBe(width);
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
  await pick(page, '낙찰 보기');

  await go(page).click();
  await expect(go(page)).toHaveText('Google로 이동 중…', { timeout: 500 });
  await expect(go(page)).toBeFocused();
  await expect
    .poll(() => sent)
    .toMatchObject({ callbackURL: '/work', errorCallbackURL: '/login?next=%2Fwork' });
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
  await alive(page);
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
  const bar = page.locator('.login-bar-fill').nth(2);
  const filled = () => bar.evaluate((element) => element.getBoundingClientRect().width);
  await page.goto('/login');
  await alive(page);
  await pick(page, '전국 투찰 보기');
  // 막대가 혼자 가기 시작하면 그림은 다 그려진 것이다.
  await expect.poll(() => barRuns(page)).toBe(1);
  const [paintsBefore, filledBefore] = [await paints(), await filled()];
  await expect.poll(filled).toBeGreaterThan(filledBefore + 10);
  expect(await paints()).toBe(paintsBefore);
});

test('좁은 칸을 두 번 눌러도 고른 장면에 서고, 그림 위에 마우스를 두면 넘어가지 않는다', async ({
  page
}) => {
  await page.goto('/login');
  await alive(page);
  await expect(page.locator('.login-slot-standing')).toHaveCount(2);
  await page.getByRole('button', { name: '전국 투찰 보기' }).dblclick();
  // 둘째 누름을 받아 두었다면 글이 나오기 전에 다른 장면으로 떠난다.
  await expect(page.locator('.login-caption-on')).toHaveText(/전국 투찰/);
  await expect(page.locator('.login-replay[data-scene="nation"]')).toBeVisible();
  // 고른 장면의 제목을 낭독기에도 알린다.
  await expect(page.getByRole('status').filter({ hasText: '8,514,842건' })).toHaveCount(1);
  // 그림이 다 그려지고도 남을 때까지 기다려도 막대가 혼자 가지 않는다.
  await page.waitForTimeout(3_000);
  expect(await barRuns(page)).toBe(0);
  await page.mouse.move(0, 0);
  await expect.poll(() => barRuns(page)).toBe(1);
});

test('세션을 확인하는 동안 누른 단추도 바로 답하고, 서버가 끝내 답하지 않아도 이동 중인 채로 남는다', async ({
  page,
  context,
  baseURL
}) => {
  // 웹 서버는 3초까지만 답을 기다린다. 처음 여는 화면은 그보다 늦게 살아날 수 있어 코드를 먼저 받아 둔다.
  await page.goto('/login');
  await alive(page);
  await context.addCookies([
    { name: SESSION_COOKIE_NAME, value: SLOW_SESSION_COOKIE_VALUE, url: baseURL! }
  ]);
  let sent: unknown;
  await page.route(SIGN_IN_PATH, (route) => {
    sent = route.request().postDataJSON();
  });
  await page.goto('/login?next=%2Fwork', { waitUntil: 'commit' });
  await alive(page);
  // 화면이 살아난 이때 서버의 답은 아직 오지 않았다.
  await expect(page.getByText('가입도 Google 계정으로 해요.')).toBeVisible();
  await go(page).click();
  await expect(go(page)).toHaveText('Google로 이동 중…', { timeout: 500 });

  await expect(page.getByText('로그인하면 보던 화면으로 돌아가요.')).toBeVisible({
    timeout: 10_000
  });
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
  await alive(page);
  await go(page).click();
  await expect
    .poll(() => sent)
    .toMatchObject({ callbackURL: DASHBOARD_HOME_PATH, errorCallbackURL: '/login' });
});

test('다른 화면에 갔다가 돌아와도 로고가 다시 나오지 않고 보던 장면을 이어 간다', async ({
  page
}) => {
  await page.goto('/login');
  await alive(page);
  await pick(page, '전국 투찰 보기');
  await expect(caption(page)).toBeVisible();
  await page.getByRole('link', { name: '도움말' }).click();
  await expect(page).toHaveURL(/\/help$/);
  await page.goBack();
  await expect(page.locator('.login-replay[data-scene="nation"]')).toBeVisible();
  await expect(page.locator('.login-poster')).toHaveCount(0);
});

test('Google로 떠나지 못하면 실패를 말하고 다시 누를 수 있다', async ({ page }) => {
  await page.route(SIGN_IN_PATH, (route) => route.abort());
  await page.goto('/login');
  await alive(page);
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

test('신청 상태 화면의 첫째 단추는 확장 설치하기이고 스크롤 없이 눌러 설치 화면이 열린다', async ({
  page,
  context,
  baseURL
}) => {
  await context.addCookies([
    { name: SESSION_COOKIE_NAME, value: 'fixture-home-2-nopass', url: baseURL! }
  ]);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/login/received');
  const install = page.getByRole('main').getByRole('link', { name: '확장 설치하기' });
  const home = page.getByRole('main').getByRole('link', { name: '내 홈으로' });
  await expect(install).toBeInViewport({ ratio: 1 });
  await expect(home).toBeInViewport({ ratio: 1 });
  expect((await install.boundingBox())!.y).toBeLessThan((await home.boundingBox())!.y);
  await install.click();
  await expect(page.getByRole('heading', { level: 1, name: '확장 설치' })).toBeVisible();
});

// 단추 둘과 계정 바꾸기를 쌓은 칸이라 낮은 창에서 아래 약관에 가장 먼저 닿는다(#1630).
for (const [width, height] of [
  [1366, 633],
  [1920, 860],
  [2560, 1080],
  [390, 664],
  [910, 620]
] as const) {
  test(`${width}×${height}에서 신청 상태 화면의 단추와 계정 바꾸기가 약관·그림과 겹치지 않고 창 안에 선다`, async ({
    page,
    context,
    baseURL
  }) => {
    await context.addCookies([
      { name: SESSION_COOKIE_NAME, value: 'fixture-home-2-nopass', url: baseURL! }
    ]);
    await page.setViewportSize({ width, height });
    await page.goto('/login/received');
    const main = page.getByRole('main');
    // 로딩 뼈대의 `main`에는 단추가 없어, 본문이 뜬 뒤에 재지 않으면 빈 목록으로 통과한다.
    await expect(main.getByRole('link', { name: '확장 설치하기' })).toBeVisible();
    const neighbours = [
      page.getByRole('link', { name: '이용약관' }),
      page.getByRole('img', { name: '이용 신청을 마쳤고 담당자 확인과 이용권이 남았어요.' })
    ];
    for (const control of [
      main.getByRole('link', { name: '확장 설치하기' }),
      main.getByRole('link', { name: '내 홈으로' }),
      main.getByRole('button', { name: '다른 계정으로 로그인' })
    ]) {
      await expect(control).toBeInViewport({ ratio: 1 });
      const box = (await control.boundingBox())!;
      for (const neighbour of neighbours) {
        const other = (await neighbour.boundingBox())!;
        const apart =
          box.x + box.width <= other.x ||
          other.x + other.width <= box.x ||
          box.y + box.height <= other.y ||
          other.y + other.height <= box.y;
        expect(apart).toBe(true);
      }
    }
  });
}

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
    // 이 주소를 받을 앱이 없어 브라우저는 자리를 옮기지 않는다. 부른 주소는 Navigation API가 알려 준다.
    await page.addInitScript(() => {
      const seen = window as unknown as { eatbidOpened: string[]; navigation: EventTarget };
      seen.eatbidOpened = [];
      seen.navigation.addEventListener('navigate', (event) => {
        const { url } = (event as unknown as { destination: { url: string } }).destination;
        if (url.startsWith('kakaotalk:')) seen.eatbidOpened.push(url);
      });
    });
    const opened = () =>
      page.evaluate(() => (window as unknown as { eatbidOpened: string[] }).eatbidOpened);
    let askedGoogle = false;
    await page.route(SIGN_IN_PATH, (route) => {
      askedGoogle = true;
      return route.abort();
    });
    await page.goto('/login?next=%2Fwork');
    await alive(page);
    expect(await opened()).toEqual([]);
    const before = await go(page).boundingBox();

    await go(page).click();
    await expect(page.getByText('크롬에서 열어 주세요.', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: '주소 복사' })).toBeInViewport({ ratio: 1 });
    await expect.poll(async () => (await opened()).length).toBe(1);
    expect((await opened())[0]).toContain(encodeURIComponent('/login?next=%2Fwork'));
    expect(await go(page).boundingBox()).toEqual(before);
    expect(askedGoogle).toBe(false);
  });
});
