/**
 * @module 책임: 공고 지도(#1148, PDR-0033)가 사업장 10곳 계정에서 소식 판과 칸 지도 판을 그리는지, 화면 공통 검사(콘솔 오류 0·계산된 초록 0·
 * 가로 넘침 0)를 지키는지, 칸을 누르면 판과 주소가 바뀌는지, 전국 시도 칸에서 그 시도 칸 지도로 들어가는지 검사한다. 자료는 fixture 서버의
 * 합성 표본이다.
 */
import { expect, test } from '@playwright/test';

import { collectConsoleErrors, expectNoComputedGreen } from './support/screen-checks';
import { OWNER_SESSION_COOKIE_PREFIX, signedInStorageState } from './support/session-fixture';

const WIDTHS = [400, 1366, 1920, 2560] as const;

test.beforeEach(async ({ page }) => {
  await page.route('**/api/auth/get-session', (route) => route.fulfill({ json: null }));
});

test.use({
  storageState: signedInStorageState('127.0.0.1', `${OWNER_SESSION_COOKIE_PREFIX}10`)
});

test('공고 지도가 소식 판·칸 지도·고른 지역 판을 그리고 화면 공통 검사를 지킨다', async ({
  page
}) => {
  const consoleErrors = collectConsoleErrors(page);
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/map');
    await expect(page.getByRole('heading', { name: '공고 지도', level: 1 })).toBeVisible();
    await expect(page.getByRole('heading', { name: '내 지역 낙찰 소식' })).toBeVisible();
    await expect(page.getByRole('heading', { name: /^경남 시군구/ })).toBeVisible();
    // 처음 고르는 칸은 내 사업장이 가장 많이 넣는 칸이고(표본 계정은 창원), 그 칸 이름이 판 제목이다.
    const picked = page.locator('[data-slot="tile-grid"] button[aria-pressed="true"]');
    await expect(picked).toHaveCount(1);
    await expect(picked).toHaveAttribute('data-mine', 'true');
    const name = ((await picked.getAttribute('aria-label')) ?? '').split(' 낙찰 공고')[0] ?? '';
    await expect(page.getByRole('heading', { name, level: 3 })).toBeVisible();
    // 첫 30줄 뒤 나머지는 결과 탭으로 잇는다.
    await expect(page.getByRole('link', { name: /건 모두 보기/ })).toHaveAttribute(
      'href',
      '/results/others'
    );
    await expectNoComputedGreen(page);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    ).toBeLessThanOrEqual(0);
  }
  consoleErrors.expectNone();
});

test('칸을 누르면 고른 지역 판과 주소가 바뀌고 위 메뉴의 공고 지도가 켜진다', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/map');
  await expect(page.getByRole('link', { name: '공고 지도' })).toHaveAttribute(
    'aria-current',
    'page'
  );
  await page.getByRole('button', { name: /^경남 김해시 낙찰 공고/ }).click();
  await expect(page.getByRole('heading', { name: '경남 김해시', level: 3 })).toBeVisible();
  await expect(page).toHaveURL(/area=4901/);
  await expect(page.getByRole('link', { name: '김해시 지역 상세 ›' })).toHaveAttribute(
    'href',
    '/analysis/areas/4901'
  );
});

test('전국 시도 탭에서 시도 칸을 골라 그 시도의 시군구 칸 지도로 들어간다', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/map');
  await page.getByRole('tab', { name: '전국 시도' }).click();
  await page.getByRole('button', { name: /^전남광주 낙찰 공고/ }).click();
  await page.getByRole('button', { name: '전남광주 시군구 보기' }).click();
  await expect(page.getByRole('heading', { name: /^전남광주 시군구/ })).toBeVisible();
  await expect(page.getByRole('tab', { name: '전남광주' })).toHaveAttribute(
    'aria-selected',
    'true'
  );
});
