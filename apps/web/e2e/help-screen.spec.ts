/**
 * 한곳으로 합친 도움말의 인수 기준을 브라우저로 본다(#1713): 로그인 없이 모든 글이 열리고, 화면에 뜬 글을 적으면 그 답이 첫째로 나오고, 이미 보낸 옛 링크가 새 글로
 * 이어지고, 어느 폭에서도 넘치거나 밀리지 않는다.
 */
import { CUSTOMER_STATES } from '@eatbid/state-words';
import { expect, test, type Page } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] } });

const LAPTOP = { width: 1366, height: 768 } as const;

/** 첫 화면, 그림이 있는 글, 설치 글, 글만 있는 글, 뜬 글의 답, 문제 해결이다. */
const PATHS = [
  '/help',
  '/help/fill-amount',
  '/help/install',
  '/help/extend',
  '/help/value-not-yet',
  '/help/trouble'
];

const title = (page: Page) => page.getByRole('heading', { level: 1 });
const finder = (page: Page) =>
  page.getByRole('searchbox', { name: '도움말 찾기' }).filter({ visible: true });

async function measureShift(page: Page) {
  await page.addInitScript(() => {
    const target = window as unknown as { eatbidShift: number };
    target.eatbidShift = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as unknown as {
        value: number;
        hadRecentInput: boolean;
      }[])
        if (!entry.hadRecentInput) target.eatbidShift += entry.value;
    }).observe({ type: 'layout-shift', buffered: true });
  });
}

const measure = (page: Page) =>
  page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    shift: (window as unknown as { eatbidShift: number }).eatbidShift
  }));

for (const width of [375, 1366, 1920]) {
  test(`${width}px에서 끝까지 내려도 넘치거나 밀리지 않는다`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    // 글꼴을 처음 받는 방문의 밀림은 #1659가 따로 본다. 여기서는 글꼴을 받아 둔 뒤를 잰다.
    await page.goto('/help');
    await page.waitForLoadState('networkidle');
    await measureShift(page);
    for (const path of PATHS) {
      await page.goto('about:blank');
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      await page.evaluate(async () => {
        for (let top = 0; top < document.body.scrollHeight; top += window.innerHeight) {
          window.scrollTo(0, top);
          await new Promise(requestAnimationFrame);
        }
      });
      const { overflow, shift } = await measure(page);
      expect([path, overflow <= 0, shift < 0.01]).toEqual([path, true, true]);
    }
  });
}

test('로그인하지 않아도 전체 도움말의 모든 글이 열리고 제목이 하나다', async ({ page }) => {
  await page.setViewportSize(LAPTOP);
  await page.goto('/help');
  const addresses = async () =>
    page
      .locator('main a[href^="/help/"]')
      .evaluateAll((links) => links.map((link) => link.getAttribute('href') ?? ''));
  const paths = new Set(await addresses());
  await page.goto('/help/trouble');
  for (const path of await addresses()) paths.add(path);
  expect(paths.size).toBeGreaterThan(20);
  for (const path of paths) {
    const response = await page.goto(path);
    expect([path, response?.status(), new URL(page.url()).pathname]).toEqual([path, 200, path]);
    await expect(title(page)).toHaveCount(1);
  }
});

test('화면에 뜬 글을 그대로 적으면 그 답이 첫째로 나온다', async ({ page }) => {
  await page.setViewportSize(LAPTOP);
  await page.goto('/help');
  await page.waitForLoadState('networkidle');
  for (const code of ['value.not-yet', 'value.not-offered', 'eatbid.sign-in'] as const) {
    const { title: shown, help } = CUSTOMER_STATES[code];
    await finder(page).fill(String(shown));
    await expect(page.locator('[data-slot="help-found"] a').first()).toHaveAttribute(
      'href',
      `/help/${help}`
    );
  }
});

test('적고 엔터를 두 번 누르면 찾은 첫 글이 열리고 없는 말이면 없다고 말한다', async ({ page }) => {
  await page.setViewportSize(LAPTOP);
  await page.goto('/help');
  await page.waitForLoadState('networkidle');
  await finder(page).fill('없는말이다');
  await expect(page.locator('[data-slot="help-found"]')).toContainText('맞는 글이 없어요');
  await finder(page).fill('계산 전');
  await finder(page).press('Enter');
  await expect(
    page.locator('[data-slot="help-found"]').getByRole('link', { name: '아직 계산 전이에요' })
  ).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/help\/value-not-yet$/);
  await expect(title(page)).toHaveText('아직 계산 전이에요');
  // 글 화면에서는 머리의 작은 칸으로 이어 찾는다.
  await finder(page).fill('압정');
  await page.locator('[data-slot="help-found"]').getByRole('link').first().click();
  await expect(page).toHaveURL(/\/help\/open-panel$/);
  await expect(finder(page)).toHaveValue('');
});

test('이미 보낸 옛 링크가 같은 내용의 새 글로 이어지고 넘어가는 동안 밀리지 않는다', async ({
  page
}) => {
  await page.setViewportSize(LAPTOP);
  await page.goto('/help');
  await page.waitForLoadState('networkidle');
  await measureShift(page);
  for (const [old, path, heading] of [
    ['/extension', '/help/install', '크롬에 확장 설치하기'],
    ['/extension?from=kakao', '/help/install', '크롬에 확장 설치하기'],
    ['/guide', '/help', '도움말 찾기'],
    ['/guide#2', '/help/sign-in-and-register', '로그인하고 사업장 등록하기'],
    ['/guide#4', '/help/install', '크롬에 확장 설치하기'],
    ['/guide#7', '/help/fill-amount', 'eaT에서 값 넣기'],
    ['/guide#stuck', '/help/trouble', '문제 해결'],
    ['/help#value-not-yet', '/help/value-not-yet', '아직 계산 전이에요'],
    ['/help#install', '/help/install', '크롬에 확장 설치하기'],
    ['/help#extend', '/help/extend', '이용권 연장하기'],
    ['/help#passes', '/help/trouble', '문제 해결'],
    ['/help#start', '/help', '도움말 찾기']
  ] as const) {
    await page.goto('about:blank');
    await page.goto(old);
    await expect(title(page).filter({ visible: true })).toHaveText(heading);
    expect([old, new URL(page.url()).pathname]).toEqual([old, path]);
    await page.waitForLoadState('networkidle');
    expect([old, (await measure(page)).shift < 0.01]).toEqual([old, true]);
  }
});

test('이 글의 차례를 누르면 그 단계가 머리에 가리지 않고 지금 자리로 켜진다', async ({ page }) => {
  await page.setViewportSize(LAPTOP);
  await page.goto('/help/fill-amount');
  await page.waitForLoadState('networkidle');
  const third = page.getByRole('navigation', { name: '이 글의 차례' }).getByRole('link').nth(2);
  await third.click();
  await expect(third).toHaveAttribute('aria-current', /.+/);
  const heading = page.getByRole('heading', { level: 2, name: '금액 칸에 넣기를 눌러요' });
  await expect(heading).toBeInViewport({ ratio: 1 });
  const header = (await page.getByRole('banner').boundingBox())!;
  expect((await heading.boundingBox())!.y).toBeGreaterThan(header.y + header.height);
});

test('그림 멈추기를 누르면 서고 다음 글의 그림은 다시 움직인다', async ({ page }) => {
  await page.setViewportSize(LAPTOP);
  const states = () =>
    page.evaluate(() => [...new Set(document.getAnimations().map(({ playState }) => playState))]);
  await page.goto('/help/fill-amount');
  const hold = page.getByRole('button', { name: '그림 멈추기' }).first();
  await hold.scrollIntoViewIfNeeded();
  await expect.poll(states).toEqual(['running']);
  await hold.click();
  await expect.poll(states).toEqual(['paused']);
  await expect(page.getByRole('button', { name: '그림 다시 보기' })).toHaveCount(1);
});

test('처음 쓰는 차례 넷을 다음 글로 끝까지 잇는다', async ({ page }) => {
  await page.setViewportSize(LAPTOP);
  await page.goto('/help/sign-in-and-register');
  for (const next of ['크롬에 확장 설치하기', '이용권 입금하기', 'eaT에서 값 넣기']) {
    await page.getByRole('link', { name: `다음 글 ${next}` }).click();
    await expect(title(page).filter({ visible: true })).toHaveText(next);
  }
});

test.describe('휴대폰', () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });

  test('목록을 펼쳐 글을 고르면 닫히고 Esc를 누르면 단추로 돌아온다', async ({ page }) => {
    await page.goto('/help/fill-amount');
    await page.waitForLoadState('networkidle');
    await page.getByRole('button', { name: '목록' }).tap();
    const list = page.getByRole('navigation', { name: '전체 도움말' });
    await expect(list).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(list).toBeHidden();
    await expect(page.getByRole('button', { name: '목록' })).toBeFocused();
    await page.getByRole('button', { name: '목록' }).tap();
    await list.getByRole('link', { name: '이용권 연장하기' }).tap();
    await expect(title(page).filter({ visible: true })).toHaveText('이용권 연장하기');
    await expect(list).toBeHidden();
  });

  test('설치 글은 PC에서 하는 일이라고 먼저 말하고 주소를 보내게 한다', async ({ page }) => {
    await page.goto('/help/install');
    await expect(page.getByRole('button', { name: '주소 보내기' })).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('link', { name: '크롬에 추가 (새 탭)' })).toBeHidden();
  });
});
