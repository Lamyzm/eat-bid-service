/**
 * 확장 설치 글(`/help/install`)과 그리로 가는 자리의 인수 기준을 브라우저로 본다(#1595·#1596·#1630·#1713). 글의 꼴과 폭은 `help-screen.spec.ts`가 본다.
 */
import { expect, test } from '@playwright/test';

import { ACCOUNT_SESSION_COOKIE_PREFIX } from './support/account/account';
import { signedInStorageState } from './support/session-fixture';

const HOST = '127.0.0.1';
/** 설치 글의 제목이다. */
const INSTALL = { level: 1, name: '크롬에 확장 설치하기' } as const;

test.describe('로그인하지 않은 사람', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('1366×768에서 스크롤 없이 1번과 크롬에 추가 단추가 보이고 크롬 웹 스토어가 새 탭에 열린다', async ({
    page
  }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/help/install');
    await expect(
      page.getByRole('heading', { level: 2, name: 'Chrome에 추가를 눌러요' })
    ).toBeInViewport({ ratio: 1 });
    const store = page.getByRole('link', { name: '크롬에 추가 (새 탭)' });
    await expect(store).toBeInViewport({ ratio: 1 });
    await expect(store).toHaveAttribute('href', /^https:\/\/chromewebstore\.google\.com\//);
    await expect(store).toHaveAttribute('target', '_blank');
  });

  test('메뉴가 접힌 좁은 PC 창의 랜딩 머리에서도 확장 설치로 간다', async ({ page }) => {
    // 1366 노트북을 125% 배율로 쓰면 이 폭이다.
    await page.setViewportSize({ width: 1093, height: 640 });
    await page.goto('/');
    await page.getByRole('banner').getByRole('link', { name: '확장 설치' }).click();
    await expect(page.getByRole('heading', INSTALL)).toBeAttached();
  });

  test('랜딩 머리에는 확장 설치, 로그인, 이용 신청하기 순서로 단추가 서고 휴대폰에는 확장 설치가 없다', async ({
    page
  }) => {
    const entries = page
      .getByRole('banner')
      .getByRole('link', { name: /확장 설치|로그인|이용 신청하기/ });
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/');
    await expect(entries).toHaveText(['확장 설치', '로그인', '이용 신청하기']);
    await expect(entries.first()).toBeInViewport({ ratio: 1 });

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(entries).toHaveText(['로그인', '이용 신청하기']);
  });

  test('랜딩 이용 방법의 설치 걸음에서 확장 설치하기를 누르면 확장 설치 화면이 열린다', async ({
    page
  }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/');
    await page.getByRole('link', { name: '확장 설치하기' }).click();
    await expect(page.getByRole('heading', INSTALL)).toBeVisible();
  });

  test('바닥글에서 확장 설치로 간다', async ({ page }) => {
    await page.goto('/help');
    await page.getByRole('contentinfo').getByRole('link', { name: '확장 설치' }).click();
    await expect(page.getByRole('heading', INSTALL)).toBeAttached();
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

for (const scene of ['off', 'usual'] as const) {
  test.describe(`내 계정 확장 칸 ${scene}`, () => {
    test.use({
      storageState: signedInStorageState(HOST, `${ACCOUNT_SESSION_COOKIE_PREFIX}3-${scene}-tile`)
    });

    // 연결 전에는 할 일이라 `확장 설치하기`, 연결된 뒤에는 다시 설치하러 가는 `확장 설치`다.
    const label = scene === 'off' ? '확장 설치하기' : '확장 설치';

    test(`1366×768에서 칸을 펼치지 않아도 ${label} 단추가 보이고 누르면 설치 화면이 열린다`, async ({
      page
    }) => {
      await page.setViewportSize({ width: 1366, height: 768 });
      await page.goto('/account');
      const entry = page.locator('#main-content').getByRole('link', { name: label, exact: true });
      await expect(entry).toBeInViewport({ ratio: 1 });
      await entry.click();
      await expect(page.getByRole('heading', INSTALL)).toBeVisible();
    });
  });
}
