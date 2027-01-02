/**
 * `확장 설치` 화면과 그리로 가는 자리의 인수 기준을 브라우저로 본다(#1595·#1596·#1630).
 */
import { expect, test } from '@playwright/test';

import { ACCOUNT_SESSION_COOKIE_PREFIX } from './support/account/account';
import { signedInStorageState } from './support/session-fixture';

const HOST = '127.0.0.1';
const WIDTHS = [390, 1366, 1920, 2560] as const;

test.describe('로그인하지 않은 사람', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('1366×768에서 스크롤 없이 1번과 크롬에 추가 단추와 첫 사진이 보인다', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/extension');
    await expect(
      page.getByRole('heading', { level: 2, name: 'Chrome에 추가를 눌러요' })
    ).toBeInViewport();
    await expect(page.getByRole('link', { name: '크롬에 추가 (새 탭)' })).toBeInViewport({
      ratio: 1
    });
    await expect(
      page.getByRole('img', { name: '크롬 웹 스토어의 Chrome에 추가 단추' })
    ).toBeInViewport({ ratio: 0.9 });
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
      test
        .info()
        .annotations.push({ type: '측정', description: `${width}px ${JSON.stringify(measured)}` });
      console.log(`측정 ${width}px ${JSON.stringify(measured)}`);
      // 음수는 스크롤 막대 자리를 비워 둔 만큼이라 넘침이 아니다.
      expect(measured.overflow).toBeLessThanOrEqual(0);
      expect(measured.shift).toBeLessThan(0.01);
    });
  }

  test('번호를 누르면 그 단계로 옮기고 지금 단계로 표시한다', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/extension');
    await page.waitForLoadState('networkidle');
    const fifth = page
      .getByRole('navigation', { name: '설치 단계' })
      .getByRole('button', { name: '5번' });
    await fifth.click();
    await expect(fifth).toHaveAttribute('aria-current', 'step');
    await expect(
      page.getByRole('img', { name: '확장 목록의 eatbid 옆 압정 단추' }).first()
    ).toBeInViewport();
  });

  test('파란 단추가 보인다고 하면 마지막 단계로 가고 글쇠로 되돌아온다', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/extension');
    await page.waitForLoadState('networkidle');
    await page.keyboard.press('ArrowRight');
    await page.getByRole('button', { name: '보여요', exact: true }).click();
    await expect(page.getByRole('link', { name: 'eaT 열기 (새 탭)' })).toBeInViewport();
    await expect(
      page.getByRole('img', { name: 'eaT 공고 상세 오른쪽에 eatbid 열기 단추가 있는 예시 화면' })
    ).toBeInViewport();
    await page.keyboard.press('ArrowLeft');
    await expect(page.getByRole('button', { name: '보여요', exact: true })).toBeInViewport();
  });

  test('글쇠로 3번에 오면 다음 Tab이 답 단추로 간다', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/extension');
    await page.waitForLoadState('networkidle');
    await page.getByRole('button', { name: '다음' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('group', { name: '파란 e 단추가 보이는지 고르기' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: '안 보여요' })).toBeFocused();
  });

  test('메뉴가 접힌 좁은 PC 창의 랜딩 머리에서도 확장 설치로 간다', async ({ page }) => {
    // 1366 노트북을 125% 배율로 쓰면 이 폭이다.
    await page.setViewportSize({ width: 1093, height: 640 });
    await page.goto('/');
    await page.getByRole('banner').getByRole('link', { name: '확장 설치' }).click();
    await expect(page.getByRole('heading', { level: 1, name: '확장 설치' })).toBeAttached();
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
    await expect(page.getByRole('heading', { level: 1, name: '확장 설치' })).toBeVisible();
  });

  test('바닥글에서 확장 설치로 간다', async ({ page }) => {
    await page.goto('/help');
    await page.getByRole('contentinfo').getByRole('link', { name: '확장 설치' }).click();
    await expect(page.getByRole('heading', { level: 1, name: '확장 설치' })).toBeAttached();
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
      await expect(page.getByRole('heading', { level: 1, name: '확장 설치' })).toBeVisible();
    });
  });
}
