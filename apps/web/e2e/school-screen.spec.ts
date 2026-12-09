/**
 * @module 책임: 학교 화면(#315)이 숫자 기관 ID 주소로 열려 PC 폭에서 머리 칸 넷·투찰률 그래프·지난 공고 표를 문서를 밀지 않고 그리는지,
 * 사업장을 고르면 칸이 그 사업장 수로 바뀌는지, 없는 학교는 없는 화면으로 가는지 검사한다. 장부는 fixture 서버의 학교 시안 상태 1이다.
 */
import { expect, test, type Page } from '@playwright/test';

import { FIXTURE_SCHOOL_ID } from './support/organization-ledger-fixture';
import { OWNER_SESSION_COOKIE_PREFIX, signedInStorageState } from './support/session-fixture';

async function documentOverflow(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

test.use({ storageState: signedInStorageState('127.0.0.1', `${OWNER_SESSION_COOKIE_PREFIX}2`) });

for (const width of [1366, 1920]) {
  test(`${width}폭에서 학교 이름·머리 칸·그래프·지난 공고를 그리고 문서를 옆으로 밀지 않는다`, async ({
    page
  }) => {
    await page.setViewportSize({ width, height: 768 });
    await page.goto(`/organizations/${FIXTURE_SCHOOL_ID}`);
    await expect(page.getByRole('heading', { name: '진영대창초등학교', level: 1 })).toBeVisible();
    const summary = page.locator('[data-slot="school-summary"]');
    await expect(summary).toContainText('12건');
    await expect(summary).toContainText('37곳');
    await expect(summary).toContainText('공고 12건 · 합 444곳');
    await expect(page.getByRole('heading', { name: '공고별 낙찰 값' })).toBeVisible();
    await expect(page.locator('[data-slot="school-notice-row"]')).toHaveCount(12);
    await expect(page.getByRole('cell', { name: /가야축산/ }).first()).toBeVisible();
    expect(await documentOverflow(page)).toBeLessThanOrEqual(0);
  });
}

test('사업장을 고르면 주소에 사업장이 붙고 내 값 칸이 그 사업장 수로 바뀐다', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(`/organizations/${FIXTURE_SCHOOL_ID}`);
  const summary = page.locator('[data-slot="school-summary"]');
  await expect(summary).toContainText('하한미달 · 오뚜기축산');
  await page.getByRole('link', { name: '신성유통' }).click();
  await expect(page).toHaveURL(/firm=21/);
  await expect(summary).toContainText('하한미달 · 신성유통');
  await expect(summary).toContainText('넣은 공고 9건 중');
  await expect(page.locator('[data-slot="school-own-below"] dd').first()).toHaveText('5건');
});

test('숫자가 아닌 학교 주소와 없는 학교는 같은 셸 안에서 없는 학교로 표시한다', async ({
  page
}) => {
  for (const id of ['진영대창초', '999']) {
    await page.goto(`/organizations/${encodeURIComponent(id)}`);
    await expect(page.getByRole('heading', { name: '찾는 화면이 없어요' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: '주 메뉴' })).toBeVisible();
  }
});
