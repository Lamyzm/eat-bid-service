/**
 * @module 책임: 루트의 랜딩 두 벌(처음 온 사람·로그인한 사람)이 프로덕션 build에서 미리 만든 정적 화면으로 나가고, 첫 화면에서 단추가 바뀌거나
 * 밀리지 않으며, 세션 토큰이 응답에 실리지 않고, 끝 구역의 신청 안내가 빠져도 자리가 같으며, 로그아웃한 뒤에는 옛 단추가 남지 않는지 검사한다(#1269). dev는 요청마다 화면을 다시 만들어 이 판정에 뜻이 없다.
 */
import { expect, test } from '@playwright/test';

import { DASHBOARD_HOME_PATH } from '../src/routing/dashboard';
import {
  ACTIVE_SESSION_COOKIE_VALUE,
  SESSION_COOKIE_NAME,
  signedInStorageState
} from './support/session-fixture';

const VISITORS = [
  { name: '처음 온 사람', storageState: { cookies: [], origins: [] }, entry: '이용 신청하기' },
  { name: '로그인한 사람', storageState: signedInStorageState('127.0.0.1'), entry: '내 홈으로' }
] as const;

for (const visitor of VISITORS) {
  test.describe(visitor.name, () => {
    test.use({
      storageState: {
        ...visitor.storageState,
        cookies: [...visitor.storageState.cookies],
        origins: []
      }
    });

    test(`${visitor.name}의 랜딩은 build 때 만든 화면이고 공유 캐시가 보관하지 못한다`, async ({
      request
    }) => {
      const landing = await request.get('/', { maxRedirects: 0 });
      expect(landing.status()).toBe(200);
      // Next가 같은 머리를 두 번 싣기도 해 `1, 1`로 온다. 요청 때 그린 화면에는 이 머리가 아예 없다.
      expect(landing.headers()['x-nextjs-prerender']).toMatch(/^1(, 1)*$/);
      expect(landing.headers()['x-nextjs-cache']).toBe('HIT');
      expect(landing.headers()['cache-control']).toBe('private, no-cache');
      expect(await landing.text()).toContain(`>${visitor.entry}</a>`);
    });

    test(`${visitor.name}의 랜딩 머리는 뜨는 동안 단추가 바뀌거나 밀리지 않는다`, async ({
      page
    }) => {
      // 글꼴을 받으면 모든 화면에서 글자 폭이 조금 달라진다. 로그인 여부 때문에 바뀌는 것만 보려고 글꼴을 막는다.
      await page.route('**/*.woff2', (route) => route.abort());
      // 첫 프레임부터 머리 링크의 글과 자리를 적는다. 뜬 뒤에 단추가 바뀌면 값이 둘 이상 남는다.
      await page.addInitScript(() => {
        const seen = new Set<string>();
        Object.assign(window, { eatbidHeaderSeen: seen });
        const tick = () => {
          const links = [...document.querySelectorAll('[data-slot="workspace-header-inner"] a')];
          if (links.length > 0) {
            seen.add(
              links
                .map((link) => {
                  const box = link.getBoundingClientRect();
                  return `${link.textContent}@${Math.round(box.left)}+${Math.round(box.width)}`;
                })
                .join('|')
            );
          }
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      for (const width of [1366, 390]) {
        await page.setViewportSize({ width, height: 844 });
        await page.goto('/');
        await page.waitForLoadState('networkidle');
        const seen = await page.evaluate(() => [
          ...(window as unknown as { eatbidHeaderSeen: Set<string> }).eatbidHeaderSeen
        ]);
        expect([width, seen.length, seen]).toEqual([width, 1, seen]);
        expect(seen[0]).toContain(visitor.entry);
      }
    });
  });
}

test('끝 구역의 신청 안내는 처음 온 사람에게만 있고, 없어도 제목과 단추의 자리와 화면 길이가 같다', async ({
  browser
}) => {
  const places: Record<string, unknown>[] = [];
  for (const visitor of VISITORS) {
    const context = await browser.newContext({
      storageState: { cookies: [...visitor.storageState.cookies], origins: [] }
    });
    const page = await context.newPage();
    const measured: Record<string, unknown> = {};
    for (const width of [1366, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto('/');
      await page.evaluate(() => document.fonts.ready);
      const end = page.locator('#end');
      await expect(end.locator('p')).toHaveText(
        visitor.entry === '이용 신청하기' ? ['신청하면 담당자가 확인한 뒤 이용권을 드려요.'] : []
      );
      measured[width] = await end.evaluate((element) => {
        const top = (selector: string) =>
          Math.round(
            element.querySelector(selector)!.getBoundingClientRect().top -
              element.getBoundingClientRect().top
          );
        return {
          title: top('h2'),
          entry: top('a'),
          page: document.documentElement.scrollHeight
        };
      });
    }
    places.push(measured);
    await context.close();
  }
  expect(places[1]).toEqual(places[0]);
});

test('화면 전환으로 랜딩을 받을 때 세션 토큰이 응답 머리와 본문에 실리지 않는다', async ({
  request
}) => {
  const response = await request.get('/', { headers: { rsc: '1' } });
  expect(response.ok()).toBe(true);
  const headers = JSON.stringify(response.headersArray());
  expect(headers).toContain('/landing-signed-in');
  for (const sent of [headers, await response.text()]) {
    expect(sent).not.toContain(ACTIVE_SESSION_COOKIE_VALUE);
    expect(sent).not.toContain(SESSION_COOKIE_NAME);
  }
});

test('랜딩을 보고 온 사람이 로그아웃하면 다시 연 랜딩에는 내 홈으로가 아니라 로그인이 있다', async ({
  page,
  context
}) => {
  // fixture 서버는 로그인 제공자를 재현하지 않는다. 로그아웃 호출이 하는 일(쿠키를 지운다)만 대신한다.
  await page.route('**/api/auth/sign-out', async (route) => {
    await context.clearCookies();
    await route.fulfill({ json: { success: true } });
  });
  const header = page.getByRole('banner');
  await page.goto('/');
  await header.getByRole('link', { name: '내 홈으로', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${DASHBOARD_HOME_PATH}$`));

  await page.getByRole('button', { name: '계정 메뉴' }).click();
  await page.getByRole('menuitem', { name: '로그아웃' }).click();
  await expect(page).toHaveURL(
    new RegExp(`/login\\?next=${encodeURIComponent(DASHBOARD_HOME_PATH)}$`)
  );
  // 문서를 새로 받지 않고 간다. router가 전에 받은 랜딩을 다시 쓰면 옛 단추가 보인다.
  await header.getByRole('link', { name: 'eatbid 처음으로' }).click();
  await expect(page).toHaveURL(/^https?:\/\/[^/]+\/$/);
  await expect(header.getByRole('link', { name: '로그인' })).toBeVisible();
  await expect(page.getByRole('link', { name: '내 홈으로', exact: true })).toHaveCount(0);
});
