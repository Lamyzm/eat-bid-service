/**
 * 도움말의 인수 기준을 브라우저로 본다(#1596): 첫 화면에 설치와 찾기가 다 보이고, 주소의 이름이 그 글을 바로 열고, 글쇠만으로 모든 글에 닿는다.
 */
import { expect, test, type Page } from '@playwright/test';

import { fetchRoute } from './support/fetch-route';

test.use({ storageState: { cookies: [], origins: [] } });

/** 노트북에서 크롬 창을 띄웠을 때, 흔한 모니터, 넓은 모니터다. */
const PC_SCREENS = [
  { width: 1366, height: 633 },
  { width: 1366, height: 768 },
  { width: 1920, height: 950 },
  { width: 2560, height: 1300 }
] as const;

const PATHS = ['/help', '/help#start', '/help#install', '/help#eatbid-sign-in', '/help#extend'];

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

for (const size of PC_SCREENS) {
  test(`${size.width}×${size.height}에서 스크롤 없이 설치 단추와 찾는 칸과 사용 설명서와 묶음 여섯이 보인다`, async ({
    page
  }) => {
    await page.setViewportSize(size);
    await page.goto('/help');
    await expect(page.getByText('사진 보며 설치하기')).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('searchbox', { name: '화면에 뜬 문구' })).toBeInViewport({
      ratio: 1
    });
    const groups = page.getByRole('group', { name: '도움말 묶음' }).getByRole('link');
    await expect(groups).toHaveCount(7);
    await expect(groups.first()).toHaveAttribute('href', '/guide');
    for (const group of await groups.all()) await expect(group).toBeInViewport({ ratio: 1 });
  });
}

for (const width of [390, 1024, 1366, 1920, 2560]) {
  test(`${width}px에서 어느 화면으로 들어와도 넘치거나 밀리지 않는다`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await measureShift(page);
    for (const path of PATHS) {
      await page.goto('about:blank');
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      const measured = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        shift: (window as unknown as { eatbidShift: number }).eatbidShift
      }));
      expect([path, measured.overflow <= 0, measured.shift < 0.01]).toEqual([path, true, true]);
    }
  });
}

for (const [name, slot, id] of [
  ['묶음이', 'help-shelf', 'start'],
  ['글이', 'help-screen', 'extend']
] as const) {
  test(`바닥글을 읽기 전에 이미 주소의 ${name} 골라져 있다`, async ({ page }) => {
    // 첫 그림이 언제 나올지는 기기마다 달라, 바닥글이 문서에 들어온 바로 그때 보이는 칸을 적어 둔다.
    await page.addInitScript((selector) => {
      const target = window as unknown as { eatbidShown?: string };
      new MutationObserver((_, observer) => {
        if (document.querySelector('[data-slot="site-footer"]') === null) return;
        observer.disconnect();
        // 같은 순간에 도는 화면의 표지 script까지 끝난 뒤, 그림이 나오기 전에 읽는다.
        queueMicrotask(() => {
          target.eatbidShown = [...document.querySelectorAll(selector)]
            .filter((view) => getComputedStyle(view).display !== 'none')
            .map((view) => view.id)
            .join('+');
        });
      }).observe(document, { childList: true, subtree: true });
    }, `[data-slot="${slot}"]`);
    await page.goto(`/help#${id}`);
    expect(
      await page.evaluate(() => (window as unknown as { eatbidShown?: string }).eatbidShown)
    ).toBe(id);
  });
}

test('브라우저가 붙기 전에도 주소의 글이 첫 그림부터 보인다', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/help#eatbid-sign-in');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('eatbid 로그인이 필요해요');
  await page.goto('/help');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('도움말');
  await context.close();
});

test('글쇠만으로 묶음을 펴고 글을 열고 되돌아온다', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/help');
  await page.waitForLoadState('networkidle');
  await page.getByRole('link', { name: /^사업장/ }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('group', { name: '사업장', exact: true })).toBeFocused();
  // 첫 Tab은 묶음 목록으로 돌아가는 링크, 그다음이 첫 글이다.
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#business-unregistered$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('등록 안 된 사업장이에요');
  await page.goBack();
  const shelf = page.getByRole('group', { name: '사업장', exact: true });
  await expect(shelf).toBeVisible();
  // 읽고 돌아온 자리에서 다음 글로 이어 간다.
  await expect(shelf.getByRole('link', { name: /^등록 안 된 사업장이에요/ })).toBeFocused();
});

test('보고 있는 글을 옆 목록에서 다시 눌러도 뒤로 가기 한 번에 돌아온다', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/help#start');
  await page.waitForLoadState('networkidle');
  const shelf = page.getByRole('group', { name: '처음 시작할 때', exact: true });
  await shelf.getByRole('link').nth(1).click();
  await expect(page).toHaveURL(/#sign-in-and-register$/);
  await page.locator('#sign-in-and-register a[aria-current="true"]').click();
  await page.goBack();
  await expect(shelf).toBeVisible();
});

test('글을 읽다가 본문으로 건너뛰어도 그 글이 그대로 보인다', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/help#extend');
  await page.waitForLoadState('networkidle');
  await page.getByRole('link', { name: '본문으로 건너뛰기' }).focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#main-content$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('연장');
});

test('읽던 글이나 설치 안내에서 로고 옆 도움말을 누르면 첫 화면으로 돌아온다', async ({ page }) => {
  for (const width of [375, 820, 1366]) {
    await page.setViewportSize({ width, height: 768 });
    for (const path of ['/help#extend', '/help#install', '/extension']) {
      await page.goto('about:blank');
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      const header = page.getByRole('banner');
      const help = header.getByRole('link', { name: '도움말' });
      const signIn = header.getByRole('link', { name: '로그인' });
      const gap = (await signIn.boundingBox())!.x - (await help.boundingBox())!.x;
      expect([path, width, gap > 60]).toEqual([path, width, true]);
      await help.click();
      await expect(page.getByRole('searchbox', { name: '화면에 뜬 문구' })).toBeVisible();
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('도움말');
    }
  }
});

test('본문이 붙기 전에 로고 옆 도움말을 눌러도 첫 화면으로 돌아온다', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  // 도움말 본문의 조각만 붙잡아, 머리 링크는 붙고 `/help` 링크를 가로채는 effect는 아직 없는 틈을 만든다(#1679).
  const { promise: gate, resolve: release } = Promise.withResolvers<void>();
  let held = 0;
  await page.route('**/_next/static/chunks/**', async (route) => {
    const response = await fetchRoute(route);
    if ((await response.text()).includes('eatbid:help-select')) {
      held += 1;
      await gate;
    }
    await route.fulfill({ response });
  });
  await page.goto('/help#extend', { waitUntil: 'commit' });
  await expect.poll(() => held).toBeGreaterThan(0);
  await page.waitForFunction(() => {
    const link = document.querySelector('header a[href="/help"]');
    return link !== null && Object.keys(link).some((key) => key.startsWith('__reactProps'));
  });
  await page.evaluate(() => Object.assign(window, { eatbidSameDocument: true }));
  await expect(page.locator('[data-slot="help-selection"]')).not.toHaveAttribute('data-hydrated');
  await page.getByRole('banner').getByRole('link', { name: '도움말' }).click();
  release();
  await expect(page).toHaveURL(/\/help$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('도움말');
  // 문서를 새로 읽었다면 이 틈을 지나지 않은 것이다.
  expect(await page.evaluate(() => 'eatbidSameDocument' in window)).toBe(true);
  expect(errors.filter((text) => text.includes('useInsertionEffect'))).toEqual([]);
});

test('첫 화면에서 로고 옆 도움말을 누르면 적은 글만 지우고 기록은 쌓지 않는다', async ({
  page
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/help');
  await page.waitForLoadState('networkidle');
  const visited = await page.evaluate(() => window.history.length);
  await page.getByRole('searchbox').fill('계산 전');
  await page.getByRole('banner').getByRole('link', { name: '도움말' }).press('Enter');
  await expect(page.getByRole('searchbox')).toHaveValue('');
  expect(await page.evaluate(() => window.history.length)).toBe(visited);
});

test('묶음마다 글을 모두 열 수 있고 연 글에는 할 일이 있다', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/help');
  const names = await page
    .locator('[data-slot="help-shelf"][id] a[data-slot="help-row"]')
    .evaluateAll((links) => [...new Set(links.map((link) => link.getAttribute('href') ?? ''))]);
  expect(names.length).toBeGreaterThan(20);
  for (const name of names) {
    await page.goto(`/help${name}`);
    const screen = page.locator(name);
    await expect(screen).toBeVisible();
    await expect(screen.getByRole('listitem').first()).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  }
});

test('문구를 적으면 맞는 글이 나오고 엔터와 화살표로 그 글을 연다', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/help');
  await page.waitForLoadState('networkidle');
  await page.getByRole('searchbox').fill('계산 전');
  const found = page.getByRole('link', { name: /아직 계산 전이에요/ });
  await expect(found).toHaveCount(1);
  await page.keyboard.press('Enter');
  await expect(found).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#value-not-yet$/);
  await page.getByRole('link', { name: '다른 문구 찾기' }).click();
  await expect(page.getByRole('searchbox')).toHaveValue('');
  await page.getByRole('searchbox').fill('없는말');
  await expect(page.locator('[data-slot="help-none"]')).toHaveText('맞는 문구가 없어요');
});

test('확장 설치를 누르면 같은 화면에서 안내가 열리고 뒤로 가기로 돌아온다', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/help');
  await page.waitForLoadState('networkidle');
  await page.getByText('사진 보며 설치하기').click();
  await expect(page).toHaveURL(/#install$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('확장 설치');
  await expect(
    page.getByRole('img', { name: '크롬 웹 스토어의 Chrome에 추가 단추' })
  ).toBeInViewport({ ratio: 0.9 });
  await page.goBack();
  await expect(page.getByRole('searchbox')).toBeVisible();
});

test.describe('휴대폰', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('확장은 PC에서 설치한다고 말하고 찾는 칸도 첫 화면에 보인다', async ({ page }) => {
    await page.goto('/help');
    await expect(page.getByRole('heading', { name: '확장 설치는 PC에서 해요' })).toBeInViewport();
    await expect(page.getByRole('button', { name: '주소 보내기' })).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('searchbox')).toBeInViewport({ ratio: 1 });
  });

  test('사진으로 순서 보기를 누르면 1번 사진부터 본다', async ({ page }) => {
    await page.goto('/help');
    await page.waitForLoadState('networkidle');
    await page.getByRole('link', { name: '사진으로 순서 보기' }).click();
    await expect(
      page.getByRole('heading', { level: 2, name: 'Chrome에 추가를 눌러요' })
    ).toBeInViewport();
    await expect(page.getByRole('button', { name: '1번' })).toHaveAttribute('aria-current', 'step');
  });
});
