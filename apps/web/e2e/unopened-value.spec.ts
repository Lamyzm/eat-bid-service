/**
 * @module 책임: 한 계정의 사업장끼리 값을 나눌 때(ADR 0142) 넣을 공고와 학교 화면이 열지 않은 공고에 `값 보기`를 세우고, 공고를 열고 돌아오면 같은 칸에 값이 보이며, 나누지 않는
 * 계정의 화면은 그대로인지 실제 브라우저에서 확인한다.
 */
import { expect, test, type Page, type TestInfo } from '@playwright/test';

import { hydrated } from './support/hydrated';
import { FIXTURE_SCHOOL_ID } from './support/organization-ledger-fixture';
import { OWNER_SESSION_COOKIE_PREFIX, SESSION_COOKIE_NAME } from './support/session-fixture';
import { card, openWork, rows, workReady } from './support/work/work-page';

// dev 서버는 처음 여는 화면을 그때 컴파일한다. 누른 뒤에 컴파일하면 주소가 늦게 바뀐다(#1352).
test.beforeAll(async ({ request }) => {
  await expect(await request.get('/auctions/9302')).toBeOK();
});

/** 연 공고를 fixture 서버가 쿠키마다 기억한다. 다시 돌린 시험이 앞 시험의 공고를 보지 않게 한다. */
const nonce = (info: TestInfo) => `split-${info.testId}x${info.retry}x${Date.now()}`;

const openLinks = (page: Page) => rows(page).getByRole('link', { name: /^값 보기, / });

test.use({ viewport: { width: 1366, height: 633 } });

test('열지 않은 공고의 값 보기를 누르면 상세가 열리고, 돌아오면 같은 줄에 값이 보인다', async ({
  page
}, info) => {
  await openWork(page, { account: `3-${nonce(info)}` });
  const row = rows(page)
    .filter({ has: page.getByRole('link', { name: /^값 보기, / }) })
    .first();
  const id = (await row.locator('[data-notice]').getAttribute('data-notice'))!;
  const same = page.locator('#main-content').locator('tr', {
    has: page.locator(`[data-notice="${id}"]`)
  });
  await expect(same).not.toContainText('계산 전');
  const before = await same.boundingBox();
  await openLinks(page).first().click();
  await expect(page).toHaveURL(new RegExp(`/auctions/${id}$`));
  await hydrated(page.getByRole('link', { name: '돌아가기', exact: true }));
  await page.goBack();
  await expect(same.locator('[data-column="value"]')).toContainText('%');
  await expect(same.getByRole('link', { name: /^값 보기, / })).toHaveCount(0);
  await workReady(page);
  expect(await same.boundingBox()).toEqual(before);
});

test('카드는 사업장마다 다른 값이 나온다고 말하고 값을 읽는 동안의 자리와 높이가 같다', async ({
  page
}, info) => {
  await openWork(page, { account: `3-${nonce(info)}` });
  const area = card(page).locator('[data-slot="card-unopened"]');
  await expect(area).toContainText('사업장마다 다른 값이 나와요');
  await expect(area.getByRole('link', { name: /^값 보기, / })).toBeVisible();
  // 읽는 동안의 뼈대(`h-21`)와 같은 84px이다.
  expect((await area.boundingBox())?.height).toBe(84);
});

test('나누지 않는 계정에는 값 보기가 없다', async ({ page }) => {
  await openWork(page, { account: '1' });
  await expect(rows(page).first()).toBeVisible();
  await expect(openLinks(page)).toHaveCount(0);
  await expect(card(page).locator('[data-slot="card-unopened"]')).toHaveCount(0);
});

test('학교의 열린 공고도 값 보기를 세우고, 공고를 열고 돌아오면 그 공고에만 값이 보인다', async ({
  page
}, info) => {
  await page.context().addCookies([
    {
      name: SESSION_COOKIE_NAME,
      value: `${OWNER_SESSION_COOKIE_PREFIX}3-${nonce(info)}`,
      domain: '127.0.0.1',
      path: '/'
    }
  ]);
  await page.route('**/api/auth/get-session', (route) => route.fulfill({ json: null }));
  await page.goto(`/organizations/${FIXTURE_SCHOOL_ID}`);
  const open = page.locator('#main-content [data-slot="school-open-row"]');
  await expect(open.locator('[data-slot="open-value"]')).toHaveCount(2);
  await hydrated(open.first());
  await open.first().click();
  await expect(page).toHaveURL(/\/auctions\/9401$/);
  await page.waitForLoadState('networkidle');
  await page.goBack();
  await expect(open.first()).toContainText('90.1');
  await expect(open.locator('[data-slot="open-value"]')).toHaveCount(1);
});
