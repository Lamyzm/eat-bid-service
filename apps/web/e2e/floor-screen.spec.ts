/**
 * @module 책임: 심화 분석(#313)이 PC 폭에서 첫 화면에 머리 숫자 넷과 달별 투찰률 그래프를 그리고 문서를 밀지 않는지, 지역·기간 고르개가
 * 주소에 남는지, 업체 표가 비율을 `N건 중 M건`으로 적는지 검사한다. 조회는 fixture 서버가 묻는 창의 달마다 합성 공고로 응답한다.
 */
import { expect, test, type Page } from '@playwright/test';

import { OWNER_SESSION_COOKIE_PREFIX, signedInStorageState } from './support/session-fixture';

async function documentOverflow(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

test.use({ storageState: signedInStorageState('127.0.0.1', `${OWNER_SESSION_COOKIE_PREFIX}2`) });

for (const width of [1366, 1920]) {
  test(`${width}폭 첫 화면에 머리 숫자 넷과 달별 투찰률 그래프를 그리고 문서를 옆으로 밀지 않는다`, async ({
    page
  }) => {
    await page.setViewportSize({ width, height: 768 });
    await page.goto('/floor');
    await expect(page.getByRole('heading', { name: '심화 분석', level: 1 })).toBeVisible();
    const cells = page.locator('[data-slot="analysis-head-cell"]');
    await expect(cells).toHaveCount(4);
    await expect(cells.nth(0)).toContainText('낙찰 값 평균');
    await expect(cells.nth(0)).toContainText('유찰 6건 제외');
    await expect(cells.nth(3)).toContainText('하한미달');
    await expect(cells.nth(3)).toContainText('6건');
    await expect(page.locator('[data-slot="rate-chart"]')).toBeVisible();
    await expect(cells.nth(3)).toBeInViewport();
    expect(await documentOverflow(page)).toBeLessThanOrEqual(0);
  });
}

test('지역과 기간 고르개는 고른 값을 주소에 남기고 그 지역 이름으로 다시 그린다', async ({
  page
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/floor');
  await page
    .getByRole('navigation', { name: '지역' })
    .getByRole('link', { name: '창원시' })
    .click();
  await expect(page).toHaveURL(/area=461/);
  await expect(page.getByRole('heading', { name: '창원시 달별 투찰률' })).toBeVisible();
  await page.getByRole('navigation', { name: '기간' }).getByRole('link', { name: '12달' }).click();
  await expect(page).toHaveURL(/months=12/);
  await expect(
    page.getByRole('navigation', { name: '기간' }).getByRole('link', { name: '12달' })
  ).toHaveAttribute('aria-current', 'true');
});

test('업체 표는 내 사업장을 표시하고 비율을 N건 중 M건으로 적는다', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/floor');
  const table = page.locator('[data-slot="analysis-firms"]');
  await expect(table.getByRole('columnheader')).toHaveText([
    '업체',
    '넣은 공고',
    '하한 위 비율',
    '낙찰 비율'
  ]);
  await expect(table.getByRole('row', { name: /남해유통/ })).toContainText('38건 중 23건');
  await expect(table.getByRole('row', { name: /내 사업장/ })).toBeVisible();
});

test('공고 상세의 입구 줄은 하한선 자리 요약과 같은 범위를 말한다', async ({ page }) => {
  await page.goto('/auctions/9007199254740993');
  await expect(page.locator('[data-slot="floor-entry"]')).toContainText('이 지역(');
});
