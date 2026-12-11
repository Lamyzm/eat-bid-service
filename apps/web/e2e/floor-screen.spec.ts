/**
 * @module 책임: 심화 분석(#313)이 PC 폭에서 첫 화면에 머리 숫자 넷과 달별 투찰률 그래프를 그리고 문서를 밀지 않는지, 지역·기간 고르개가
 * 주소에 남는지, 업체 표가 비율을 `N건 중 M건`으로 적는지, 구간이 많은 분포가 문서를 밀지 않는지 검사한다. 조회는 fixture 서버가 묻는 창의 달마다 합성 공고로 응답한다.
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

// 운영 양산시 낙찰 값 분포가 0.1%p 구간 106개라 눈금 글자의 최소 폭이 판을 밀어 1910폭 문서가 3592px로 늘었다(#822).
for (const width of [1366, 1920]) {
  test(`${width}폭에서 0.1%p 구간이 백 개를 넘는 분포도 문서를 옆으로 밀지 않고 눈금을 정수 %에만 둔다`, async ({
    page
  }) => {
    await page.setViewportSize({ width, height: 768 });
    await page.goto('/floor?area=189');
    const winning = page.locator('[data-slot="analysis-winning"]');
    await expect(winning).toBeVisible();
    await page.locator('[data-slot="analysis-floor"] summary').click();
    const bars = winning.locator('ol').first().locator('li');
    expect(await bars.count()).toBeGreaterThan(100);
    expect(await documentOverflow(page)).toBeLessThanOrEqual(0);
    const box = await winning.boundingBox();
    expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    const ticks = (await winning.locator('ol').nth(1).locator('li').allTextContents()).filter(
      (tick) => tick !== ''
    );
    expect(ticks).toEqual([
      '89.0',
      '90.0',
      '91.0',
      '92.0',
      '93.0',
      '94.0',
      '95.0',
      '96.0',
      '97.0',
      '98.0',
      '99.0'
    ]);
  });
}

test('지역 고르개는 넣어 온 지역만 보이고, 고른 지역과 기간을 주소에 남겨 그 지역 이름으로 다시 그린다', async ({
  page
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/floor');
  const areas = page.getByRole('navigation', { name: '지역' }).getByRole('link');
  await expect(areas).toHaveText(['경남 김해시', '경남 전체', '경남 창원시']);
  await areas.filter({ hasText: '경남 창원시' }).click();
  await expect(page).toHaveURL(/area=461/);
  await expect(page.getByRole('heading', { name: '경남 창원시 달별 투찰률' })).toBeVisible();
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

test('9%대 내 값 하나가 있어도 세로축은 본 구간을 잡고 그 점은 축 밖 개수로 남긴다(#788)', async ({
  page
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/floor?area=461');
  await expect(page.getByRole('heading', { name: '경남 창원시 달별 투찰률' })).toBeVisible();
  const legend = page.locator('[data-slot="rate-chart"]').getByRole('list', { name: '범례' });
  await expect(
    legend.getByRole('listitem').filter({ hasText: /^그래프 아래로 벗어난 값1점$/ })
  ).toHaveCount(1);
  await expect(page.locator('[data-slot="analysis-head-cell"]').nth(1)).toContainText(
    '하한에서 5%p 넘게 떨어진 값 1건 제외'
  );
  const lowest = await page
    .locator('[data-slot="rate-chart"] svg[role="img"] > g > text')
    .first()
    .textContent();
  expect(Number(lowest)).toBeGreaterThan(80);
  if (process.env.EATBID_SHOT_DIR)
    await page
      .locator('[data-slot="analysis-board"]')
      .screenshot({ path: `${process.env.EATBID_SHOT_DIR}/788-floor-board.png` });
});
