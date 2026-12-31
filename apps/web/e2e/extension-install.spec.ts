/**
 * `확장 설치` 화면과 그리로 가는 자리의 인수 기준을 브라우저로 본다(#1595).
 */
import { expect, test } from '@playwright/test';

import { ACCOUNT_SESSION_COOKIE_PREFIX } from './support/account/account';
import { signedInStorageState } from './support/session-fixture';

const HOST = '127.0.0.1';
const WIDTHS = [390, 1366, 1920, 2560] as const;

test.describe('로그인하지 않은 사람', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('1366×768에서 스크롤 없이 제목과 크롬에 추가 단추와 첫 사진이 보인다', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/extension');
    await expect(page.getByRole('heading', { level: 1, name: '확장 설치' })).toBeInViewport();
    await expect(page.getByRole('link', { name: '크롬에 추가 (새 탭)' })).toBeInViewport();
    await expect(
      page.getByRole('img', { name: '크롬 웹 스토어의 eatbid와 Chrome에 추가 단추' })
    ).toBeInViewport({ ratio: 1 });
  });

  for (const width of WIDTHS) {
    test(`${width}px에서 가로로 넘치지 않고 화면이 밀리지 않는다`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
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
      await page.goto('/extension');
      await page.waitForLoadState('networkidle');
      const measured = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        shift: (window as unknown as { eatbidShift: number }).eatbidShift
      }));
      test.info().annotations.push({ type: '측정', description: `${width}px ${JSON.stringify(measured)}` });
      console.log(`측정 ${width}px ${JSON.stringify(measured)}`);
      // 음수는 스크롤 막대 자리를 비워 둔 만큼이라 넘침이 아니다.
      expect(measured.overflow).toBeLessThanOrEqual(0);
      expect(measured.shift).toBeLessThan(0.01);
    });
  }

  test('단계 이름을 누르면 그 단계로 옮기고 지금 단계로 표시한다', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/extension');
    await page.waitForLoadState('networkidle');
    const list = page.getByRole('navigation', { name: '설치 단계' });
    const fifth = list.getByRole('link', { name: 'eatbid 옆 압정을 눌러요' });
    await fifth.click();
    await expect(fifth).toHaveAttribute('aria-current', 'step');
    await expect(
      page.getByRole('img', { name: '확장 프로그램 목록의 eatbid 옆 점 세 개' })
    ).toBeInViewport();
  });

  test('메뉴가 접힌 좁은 PC 창의 랜딩 머리에서도 확장 설치로 간다', async ({ page }) => {
    // 1366 노트북을 125% 배율로 쓰면 이 폭이다.
    await page.setViewportSize({ width: 1093, height: 640 });
    await page.goto('/');
    await page.getByRole('banner').getByRole('link', { name: '확장 설치' }).click();
    await expect(page.getByRole('heading', { level: 1, name: '확장 설치' })).toBeVisible();
  });

  test('바닥글에서 확장 설치로 간다', async ({ page }) => {
    await page.goto('/help');
    await page.getByRole('contentinfo').getByRole('link', { name: '확장 설치' }).click();
    await expect(page.getByRole('heading', { level: 1, name: '확장 설치' })).toBeVisible();
  });
});

for (const [scene, shown] of [
  ['off', true],
  ['part', false],
  ['usual', false]
] as const) {
  test.describe(`연결 장면 ${scene}`, () => {
    test.use({
      storageState: signedInStorageState(HOST, `${ACCOUNT_SESSION_COOKIE_PREFIX}3-${scene}-install`)
    });

    test(`위 머리의 확장 설치 단추는 ${shown ? '보인다' : '없다'}`, async ({ page }) => {
      await page.setViewportSize({ width: 1366, height: 768 });
      await page.goto('/account');
      await page.waitForLoadState('networkidle');
      const entry = page
        .locator('[data-slot="workspace-header"]')
        .getByRole('link', { name: '확장 설치', exact: true });
      await expect(entry).toHaveCount(shown ? 1 : 0);
    });
  });
}
