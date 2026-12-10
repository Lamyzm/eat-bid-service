/**
 * @module 책임: 공고 상세(#314)가 PC 첫 화면에 공고 사실과 사업장별 eatbid 값을 그리는지, 같은 공고면 결과 화면 줄과 같은 낙찰 값·내 값·
 * eatbid 값을 내는지, 개찰 전에는 하한선·명단을 한 칸에서 한 번만 미루는지, 명단 표가 개찰 순위·하한선·낙찰과 차이를 제 자리에 두는지
 * 검사한다. 공고·명단·장부는 fixture 서버의 합성 표본이다.
 */
import { expect, test, type Page } from '@playwright/test';

import { OWNER_SESSION_COOKIE_PREFIX, signedInStorageState } from './support/session-fixture';

const SETTLED = '/auctions/9001';
const UPCOMING = '/auctions/9105';
const KST_OFFSET_MILLISECONDS = 9 * 3_600_000;
const PERCENT = /\d+\.\d{3}%p?/g;

function kstDayBefore(daysAgo: number): string {
  return new Date(Date.now() + KST_OFFSET_MILLISECONDS - daysAgo * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

async function documentOverflow(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

function business(page: Page, name: string) {
  return page.locator('[data-slot="business-value"]').filter({
    has: page.getByRole('heading', { name, level: 3 })
  });
}

test.use({ storageState: signedInStorageState('127.0.0.1', `${OWNER_SESSION_COOKIE_PREFIX}2`) });

for (const width of [1366, 1920]) {
  test(`${width}×768 첫 화면에 공고 사실과 사업장별 eatbid 값이 보이고 문서를 옆으로 밀지 않는다`, async ({
    page
  }) => {
    await page.setViewportSize({ width, height: 768 });
    await page.goto(SETTLED);
    await expect(page.getByRole('heading', { name: '칠산초등학교', level: 1 })).toBeVisible();
    const facts = page.locator('[data-slot="facts-panel"]');
    await expect(facts).toContainText('기초금액');
    await expect(facts).toContainText('1,000,000원');
    await expect(facts).toContainText('예정가격의 89.1% 이상 최저가');
    for (const name of ['오뚜기축산', '신성유통']) {
      const eatbid = business(page, name).locator('[data-value="eatbid 값"]');
      await expect(eatbid).toBeInViewport();
    }
    expect(await documentOverflow(page)).toBeLessThanOrEqual(0);
  });
}

test('같은 공고면 결과 화면 줄과 공고 상세가 같은 낙찰 값·내 값·eatbid 값을 낸다', async ({
  page
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(`/today?unit=day&day=${kstDayBefore(1)}`);
  const row = page.locator('[data-slot="result-row"]').filter({ hasText: '칠산초등학교' });
  await expect(row).toHaveCount(1);
  const listed = (await row.innerText()).match(PERCENT) ?? [];
  // 낙찰 값, 두 사업장의 내 값과 낙찰과 차이, 두 사업장의 eatbid 값이다.
  expect(listed).toEqual(['89.350%', '89.350%', '89.450%', '0.100%p', '89.300%', '89.300%']);

  await row.getByRole('link', { name: '칠산초등학교', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${SETTLED}$`));
  await expect(page.locator('[data-cell="winning"]')).toContainText('89.350%');
  const first = business(page, '오뚜기축산');
  const second = business(page, '신성유통');
  await expect(first.locator('[data-value="내 값"]')).toContainText('89.350%');
  await expect(first.locator('[data-value="eatbid 값"]')).toContainText('89.300%');
  await expect(second.locator('[data-value="내 값"]')).toContainText('89.450%');
  await expect(second.locator('[data-value="내 값"]')).toContainText('낙찰과 차이 0.100%p');
  await expect(second.locator('[data-value="eatbid 값"]')).toContainText('89.300%');
});

test('개찰 뒤 명단은 개찰 순위순이고 하한선 구분 줄과 하한 위 줄의 낙찰과 차이를 둔다', async ({
  page
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(SETTLED);
  const table = page.getByRole('table', { name: '이 공고 명단, 개찰 순위순' });
  await expect(table.getByRole('columnheader', { name: '개찰 순위' })).toBeVisible();
  await expect(table.locator('[data-slot="roster-line"]')).toHaveCount(5);
  await expect(table.locator('[data-slot="roster-floor"]')).toHaveText('하한선 89.100%');
  await expect(table.getByText('내 사업장')).toHaveCount(2);
  const below = table.locator('[data-slot="roster-line"][data-state="below"]');
  await expect(below).toContainText('하한미달');
  await expect(below).not.toContainText('%p');
  await expect(table.getByRole('row', { name: /신성유통/ })).toContainText('+0.100%p');
  await expect(page.locator('[data-cell="below"]')).toContainText('참여 5곳 · 하한 위 4곳');
});

test('개찰 전에는 하한선·명단을 한 칸에서 한 번만 미루고 사업장마다 넣을 값을 낸다', async ({
  page
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(UPCOMING);
  await expect(page.getByRole('heading', { name: '칠산초등학교', level: 1 })).toBeVisible();
  await expect(page.getByText('개찰 뒤', { exact: true })).toHaveCount(1);
  await expect(page.locator('[data-slot="roster-panel"]')).toHaveCount(0);
  await expect(page.getByText(/하한선 \d/)).toHaveCount(0);
  const first = business(page, '오뚜기축산').locator('[data-value="eatbid 값"]');
  await expect(first).toContainText('89.217%');
  await expect(first).toContainText('892,170원');
  await expect(business(page, '신성유통').locator('[data-value="eatbid 값"]')).toHaveText(
    /입금 확인 전/
  );
  await expect(page.locator('[data-value="내 값"]')).toHaveCount(0);
});

test('같은 지역·같은 품목 공고 판은 이 공고 칸의 공고 수·기초금액·참여를 말하고 품목별 표와 지역 고르개를 둔다', async ({
  page
}, testInfo) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(SETTLED);
  const panel = page.locator('[data-slot="cells-panel"]');
  await expect(panel.getByRole('heading', { name: '비슷한 공고', level: 2 })).toBeVisible();
  await expect(panel).toContainText('이 학교는 최근 1년 동안 공고를 14건 냈어요.');
  await expect(panel.getByRole('list', { name: '조건' })).toContainText('품목 육류');
  await expect(panel).toContainText('이 조건에 맞는 공고가 9월부터 11월까지 112건 있었어요.');
  await expect(panel).toContainText('기초금액은 보통 1,007만 원이에요.');
  await expect(panel).not.toContainText(/\d+\.\d{3}%/);
  await panel.getByText('품목별로 보기').click();
  const table = panel.getByRole('table');
  await expect(table.getByRole('row', { name: /육류.*이 공고/ })).toContainText('112건');
  await expect(table.getByRole('row', { name: /수산물/ })).toContainText('5곳');
  await expect(table.getByRole('row', { name: /그 밖의 품목\(1가지\)/ })).toContainText('1건');
  await panel.scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath('cells-panel-1366.png') });
  expect(await documentOverflow(page)).toBeLessThanOrEqual(0);

  await panel.getByRole('link', { name: '양산시' }).click();
  await expect(page).toHaveURL(/area=15670/);
  await expect(panel.getByRole('list', { name: '조건' })).toContainText('참가제한지역 양산시');
  await expect(panel).toContainText('이 조건에 맞는 공고가 9월부터 11월까지 31건 있었어요.');
  await expect(panel.getByRole('link', { name: '양산시' })).toHaveAttribute('aria-current', 'true');
});

test('참가제한지역을 몰라도 학교 층은 서고, 첫 공고인 학교는 표지로 말한다', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(UPCOMING);
  const panel = page.locator('[data-slot="cells-panel"]');
  await expect(panel.locator('[data-slot="school-first-auction"]')).toHaveText('첫 공고');
  await expect(panel).toContainText('참가제한지역 정보가 없어서 비슷한 공고를 표시할 수 없어요.');
});
