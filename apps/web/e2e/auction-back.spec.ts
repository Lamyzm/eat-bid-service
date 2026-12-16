/**
 * @module 책임: 공고 상세의 돌아가기 꺾쇠(#983)가 앱 안에서 온 사람은 보던 주소 조건과 스크롤 그대로 돌려보내고, 바깥에서 상세로 바로
 * 들어온 사람은 넣을 공고로 보내는지 검사한다.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';

import { UPCOMING_AUCTION_ID } from './support/auction-detail-fixture';
import { FIXTURE_SCHOOL_ID } from './support/organization-ledger-fixture';
import { OWNER_SESSION_COOKIE_PREFIX, signedInStorageState } from './support/session-fixture';

const KST_OFFSET_MILLISECONDS = 9 * 3_600_000;
const yesterday = () =>
  new Date(Date.now() + KST_OFFSET_MILLISECONDS - 86_400_000).toISOString().slice(0, 10);

test.use({
  storageState: signedInStorageState('127.0.0.1', `${OWNER_SESSION_COOKIE_PREFIX}2`),
  // 적은 줄로도 문서가 세로로 밀려야 스크롤이 남는지 볼 수 있다.
  viewport: { width: 1366, height: 360 }
});

const chevron = (page: Page) => page.getByRole('link', { name: '돌아가기', exact: true });
const scrollTop = (page: Page) => page.evaluate(() => Math.round(window.scrollY));

/** 서버가 그린 링크는 붙기 전에도 눌려 `/work`로 간다. 판정을 검사하려면 React가 붙은 뒤에 눌러야 한다. */
async function clickChevron(page: Page) {
  await expect
    .poll(() =>
      chevron(page).evaluate((node) =>
        Object.keys(node).some((key) => key.startsWith('__reactProps'))
      )
    )
    .toBe(true);
  await chevron(page).click();
}

/** 누를 줄을 화면 위쪽에 맞춰 스크롤한 채로 상세에 갔다가 꺾쇠로 돌아온다. */
async function roundTrip(page: Page, link: Locator) {
  const from = page.url();
  await link.evaluate((node) => {
    window.scrollTo(0, node.getBoundingClientRect().top + window.scrollY - 180);
  });
  // 누르기 직전의 자동 스크롤까지 담으려고 누름 순간의 값을 잰다.
  await page.evaluate(() => {
    document.addEventListener(
      'click',
      () => sessionStorage.setItem('scroll-at-leave', String(Math.round(window.scrollY))),
      { capture: true, once: true }
    );
  });
  await link.click();
  await expect(page).toHaveURL(/\/auctions\/\d+/);
  const before = Number(await page.evaluate(() => sessionStorage.getItem('scroll-at-leave')));
  expect(before).toBeGreaterThan(0);
  await clickChevron(page);
  await expect(page).toHaveURL(from);
  await expect
    .poll(async () => Math.abs((await scrollTop(page)) - before), { timeout: 10_000 })
    .toBeLessThanOrEqual(2);
}

test('결과에서 조건을 걸고 들어간 상세의 꺾쇠는 조건과 스크롤이 남은 결과로 돌아온다', async ({
  page
}) => {
  await page.goto(`/today?unit=day&day=${yesterday()}`);
  await page.getByRole('link', { name: '오뚜기축산 내 값 하한미달 1건' }).click();
  await expect(page).toHaveURL(/state=below/);
  await expect(page.locator('[data-slot="result-row"]')).toHaveCount(1);
  await roundTrip(page, page.locator('[data-slot="result-row"] a[href^="/auctions/"]').first());
  await expect(page.locator('[data-slot="result-row"]')).toHaveCount(1);
});

test.describe('사업장 셋 계정', () => {
  test.use({ storageState: signedInStorageState('127.0.0.1', `${OWNER_SESSION_COOKIE_PREFIX}3`) });

  test('학교 상세에서 들어간 상세의 꺾쇠는 조건과 스크롤이 남은 학교 상세로 돌아온다', async ({
    page
  }) => {
    await page.goto(`/organizations/${FIXTURE_SCHOOL_ID}`);
    const record = page.locator('[data-slot="school-record"]');
    await record.getByRole('button', { name: /사업장/ }).click();
    await page.getByRole('radio', { name: /신성유통/ }).click();
    await expect(page).toHaveURL(/firm=21/);
    await page.keyboard.press('Escape');
    const table = page.locator('[data-slot="school-table"]');
    await expect(table.locator('thead')).toContainText('신성유통');
    await roundTrip(page, table.locator('tbody a[href^="/auctions/"]').last());
    await expect(table.locator('thead')).toContainText('신성유통');
  });
});

test('바깥에서 상세로 바로 들어온 사람의 꺾쇠는 넣을 공고로 간다', async ({ page }) => {
  // 직전 기록이 다른 origin인 상태를 만든다. 기록 수만 세는 판정이면 여기서 앱 밖으로 나간다.
  await page.goto('data:text/html,<title>outside</title>');
  await page.goto(`/auctions/${UPCOMING_AUCTION_ID}`);
  await expect(page.getByRole('heading', { name: '칠산초등학교', level: 1 })).toBeVisible();
  await clickChevron(page);
  // dev 서버는 넣을 공고를 이 누름에서 처음 컴파일할 수 있어 이동만 오래 기다린다.
  await expect(page).toHaveURL(/\/work$/, { timeout: 60_000 });
});
