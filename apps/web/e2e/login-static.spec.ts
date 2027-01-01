/**
 * @module 책임: 배포판의 로그인 화면이 첫 HTML만으로 로그인 칸과 첫 그림을 제자리에 세우고, 따로 받는 그림 코드가 끝내 오지 않아도 단추가 답하는지 검사한다(#1428). dev는 요청마다 화면을 다시 만들고 그림 코드를 받는 길을 첫 묶음에 넣어 두 가지 모두 배포판과 다르다.
 */
import { expect, test } from '@playwright/test';
import { fetchRoute } from './support/fetch-route';

test.use({ storageState: { cookies: [], origins: [] } });

test.describe('자바스크립트를 받기 전', () => {
  test.use({ javaScriptEnabled: false });

  test('첫 HTML만으로 로그인 칸과 단추, 첫 그림이 제자리에 선다', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('heading', { level: 1, name: '로그인 · 가입' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Google로 로그인' })).toBeVisible();
    await expect(
      page.locator('#main-content').getByText('가입도 Google 계정으로 해요.')
    ).toBeVisible();
    await expect(page.getByRole('link', { name: '확장 설치' })).toBeVisible();
    await expect(page.locator('.login-poster')).toBeVisible();
  });
});

test('그림 코드를 끝내 받지 못해도 첫 그림이 그대로 서 있고 단추가 답한다', async ({ page }) => {
  // 배포판의 파일 이름은 뜻이 없어 내용으로 찾는다. 캔버스를 지우는 코드는 그림과 오류 수집 도구에만 있다.
  let refused = 0;
  await page.route('**/_next/static/chunks/*.js', async (route) => {
    const response = await fetchRoute(route);
    const code = await response.text();
    if (!code.includes('clearRect') || code.includes('sentry')) return route.fulfill({ response });
    refused += 1;
    return route.abort();
  });
  await page.route('**/api/auth/sign-in/social', () => undefined);
  await page.goto('/login');
  // 그림 코드는 React가 살아난 뒤에만 부른다. 그전에 누른 것은 아무도 받지 않는다.
  await expect.poll(() => refused).toBeGreaterThan(0);

  await expect(page.locator('.login-poster')).toBeVisible();
  // 장면이 없으면 장면을 고르는 좁은 칸은 누를 수도, 키보드나 낭독기로 갈 수도 없다.
  await expect(page.locator('.login-slot[inert]')).toHaveCount(2);
  const go = page.getByRole('button', { name: /^Google로/ });
  await go.click();
  await expect(go).toHaveText('Google로 이동 중…', { timeout: 500 });
});
