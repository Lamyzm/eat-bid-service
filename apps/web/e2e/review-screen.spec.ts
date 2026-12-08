/**
 * @module 책임: 성적 화면(#311)이 PC 폭에서 사업장마다 판(결론 표지·두 줄·하한 줄·달별 낙찰)을 문서를 밀지 않고 그리는지, 기간 고르개가
 * 주소에 남는지, 결과 화면 띠의 `성적 보기`가 그 사업장 판으로 오는지 검사한다. 장부는 fixture 서버가 응답 시각의 오늘에서 거꾸로 깐
 * 합성 표본이다.
 */
import { expect, test, type Page } from '@playwright/test';

import { OWNER_SESSION_COOKIE_PREFIX, signedInStorageState } from './support/session-fixture';

async function documentOverflow(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

test.use({ storageState: signedInStorageState('127.0.0.1', `${OWNER_SESSION_COOKIE_PREFIX}2`) });

for (const width of [1366, 1920]) {
  test(`${width}폭에서 사업장마다 성적 판을 따로 그리고 문서를 옆으로 밀지 않는다`, async ({
    page
  }) => {
    await page.setViewportSize({ width, height: 768 });
    await page.goto('/review');
    await expect(page.getByRole('heading', { name: '성적', level: 1 })).toBeVisible();
    await expect(page.locator('[data-slot="review-business"]')).toHaveCount(2);
    await expect(page.locator('[data-slot="score-verdict"]')).toHaveCount(2);
    await expect(page.locator('[data-slot="report-ours"]').first()).toContainText('eatbid 값');
    await expect(page.locator('[data-slot="report-mine"]').first()).toContainText('내 값');
    await expect(page.locator('[data-slot="report-floor"]').first()).toContainText('하한 위 비율');
    await expect(page.locator('[data-slot="review-help"]')).toHaveCount(1);
    expect(await documentOverflow(page)).toBeLessThanOrEqual(0);
  });
}

test('기간 고르개는 고른 달 수를 주소에 남기고 그만큼 달을 그린다', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/review');
  const trend = page.locator('[data-slot="month-trend"]').first();
  await expect(trend.locator('li')).toHaveCount(6);
  await trend.getByRole('link', { name: '12달' }).click();
  await expect(page).toHaveURL(/months=12/);
  await expect(page.locator('[data-slot="month-trend"]').first().locator('li')).toHaveCount(12);
});

test('결과 화면 띠의 성적 보기는 그 사업장 판으로 온다', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/today');
  await page.getByRole('link', { name: '성적 보기' }).first().click();
  await expect(page).toHaveURL(/\/review#business-/);
  await expect(page.getByRole('heading', { name: '성적', level: 1 })).toBeVisible();
});
