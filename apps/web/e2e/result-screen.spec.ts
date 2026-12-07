/**
 * @module 책임: 결과 화면(#310)이 PC 폭에서 성적 띠·기간 막대·사업장 칸·공고 표를 문서를 밀지 않고 그리는지, 개찰 없는 날과 값이
 * 없는 까닭을 그 칸에서 말하는지, 사업장 칸을 누르면 공고 줄 수가 그 칸의 수와 같은지 검사한다. 장부는 fixture 서버가 응답 시각의
 * 오늘에서 거꾸로 깐 합성 표본이다.
 */
import { expect, test, type Page } from '@playwright/test';

import { OWNER_SESSION_COOKIE_PREFIX, signedInStorageState } from './support/session-fixture';

const KST_OFFSET_MILLISECONDS = 9 * 3_600_000;

function kstDayBefore(daysAgo: number): string {
  return new Date(Date.now() + KST_OFFSET_MILLISECONDS - daysAgo * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

async function documentOverflow(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

test.use({ storageState: signedInStorageState('127.0.0.1', `${OWNER_SESSION_COOKIE_PREFIX}2`) });

for (const width of [1366, 1920]) {
  test(`${width}폭에서 성적 띠와 사업장 칸·공고 표를 그리고 문서를 옆으로 밀지 않는다`, async ({
    page
  }) => {
    await page.setViewportSize({ width, height: 768 });
    await page.goto(`/today?unit=day&day=${kstDayBefore(1)}`);
    await expect(page.getByRole('heading', { name: '결과', level: 1 })).toBeVisible();
    await expect(page.getByRole('heading', { name: '최근 3개월 성적' })).toBeVisible();
    await expect(page.locator('[data-slot="score-verdict"]')).toHaveCount(2);
    await expect(page.locator('[data-slot="result-row"]')).toHaveCount(3);
    await expect(page.getByRole('cell', { name: '이용권 밖' }).first()).toBeVisible();
    await expect(page.getByRole('cell', { name: '계산 안 됨' }).first()).toBeVisible();
    await expect(page.getByRole('cell', { name: '안 넣음' }).first()).toBeVisible();
    expect(await documentOverflow(page)).toBeLessThanOrEqual(0);
  });
}

test('개찰이 없는 날은 표 자리에서 없다고 말하고 사업장 칸은 0이다', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/today?unit=day');
  await expect(page.getByText('이날 개찰한 공고가 없어요.')).toBeVisible();
  await expect(page.locator('[data-slot="result-row"]')).toHaveCount(0);
  await expect(page.locator('[data-slot="summary-won"]').first()).toHaveText('0건');
});

test('사업장 칸을 누르면 그 상태의 공고만 남고 전체 보기로 돌아온다', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(`/today?unit=day&day=${kstDayBefore(1)}`);
  const chip = page.getByRole('link', { name: '오뚜기축산 내가 넣은 값 하한미달 1건' });
  await chip.click();
  await expect(page).toHaveURL(/state=below/);
  await expect(page.getByRole('link', { name: /하한미달 1건/ }).first()).toHaveAttribute(
    'aria-current',
    'true'
  );
  await expect(page.locator('[data-slot="result-row"]')).toHaveCount(1);
  await page.getByRole('link', { name: '전체 보기' }).click();
  await expect(page.locator('[data-slot="result-row"]')).toHaveCount(3);
});
