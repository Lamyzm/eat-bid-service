/**
 * @module 책임: 한 계정의 사업장끼리 값을 나눌 때(ADR 0142) 넣을 공고와 학교 화면이 열지 않은 공고에 `값 보기`를 세우고, 공고를 열고 돌아오면 같은 칸에 값이 보이며, 나누지 않는
 * 계정의 화면은 그대로인지 실제 브라우저에서 확인한다.
 */
import { expect, test, type Page, type TestInfo } from '@playwright/test';

import { hydrated } from './support/hydrated';
import { FIXTURE_SCHOOL_ID } from './support/organization-ledger-fixture';
import { OWNER_SESSION_COOKIE_PREFIX, SESSION_COOKIE_NAME } from './support/session-fixture';
import { card, openWork, rows, workReady } from './support/work/work-page';
import { fetchRoute } from './support/fetch-route';

// dev 서버는 처음 여는 화면을 그때 컴파일한다. 누른 뒤에 컴파일하면 주소가 늦게 바뀐다(#1352).
test.beforeAll(async ({ request }) => {
  await expect(await request.get('/auctions/9302')).toBeOK();
});

/** 연 공고를 fixture 서버가 쿠키마다 기억한다. 다시 돌린 시험이 앞 시험의 공고를 보지 않게 한다. */
const nonce = (info: TestInfo) => `split-${info.testId}x${info.retry}x${Date.now()}`;

const openLinks = (page: Page) => rows(page).getByRole('link', { name: /^값 보기, / });

async function openSchool(page: Page, account: string): Promise<void> {
  await page.context().addCookies([
    {
      name: SESSION_COOKIE_NAME,
      value: `${OWNER_SESSION_COOKIE_PREFIX}${account}`,
      domain: '127.0.0.1',
      path: '/'
    }
  ]);
  await page.route('**/api/auth/get-session', (route) => route.fulfill({ json: null }));
  await page.goto(`/organizations/${FIXTURE_SCHOOL_ID}`);
}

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

test('키보드로 값 보기에 서면 초점 고리가 보인다', async ({ page }, info) => {
  await openWork(page, { account: `3-${nonce(info)}` });
  const link = openLinks(page).first();
  await link.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(link).toBeFocused();
  await expect(link).toHaveCSS('outline-style', 'solid');
  await expect(link).toHaveCSS('outline-width', '2px');
});

test('값 보기의 누름 자리가 옆 줄로 넘어가지 않는다', async ({ page }, info) => {
  await openWork(page, { account: `10-${nonce(info)}` });
  // 잘못 눌러도 값이 정해지고 되돌릴 수 없다(ADR 0142 결정 6). 줄의 위아래 끝까지 자기 줄이 잡혀야 한다.
  const strays = await openLinks(page).evaluateAll((links) =>
    links.slice(0, 5).flatMap((link) => {
      const row = link.closest('tr')!;
      row.scrollIntoView({ block: 'center' });
      const line = row.getBoundingClientRect();
      const box = link.getBoundingClientRect();
      return [line.top + 2, line.bottom - 2].filter(
        (y) => document.elementFromPoint(box.x + box.width / 2, y)?.closest('tr') !== row
      );
    })
  );
  expect(strays).toEqual([]);
});

test('카드는 값이 언제 정해지는지 한 줄로 말하고 값을 읽는 동안의 자리와 높이가 같다', async ({
  page
}, info) => {
  await openWork(page, { account: `3-${nonce(info)}` });
  const area = card(page).locator('[data-slot="card-unopened"]');
  await expect(area).toContainText('값은 공고를 처음 열 때 정해져요');
  await expect(area.getByRole('link', { name: /^값 보기, / })).toBeVisible();
  // 읽는 동안의 뼈대(`h-21`)와 같은 84px이다.
  expect((await area.boundingBox())?.height).toBe(84);
});

for (const [account, name] of [
  ['1', '사업장이 한 곳인'],
  ['3', '스위치가 꺼진, 사업장이 여러 곳인']
] as const)
  test(`${name} 계정은 공고를 열지 않아도 표와 카드에 값이 바로 보인다`, async ({ page }) => {
    await openWork(page, { account });
    await expect(
      rows(page).locator('[data-column="value"]').filter({ hasText: '%' }).first()
    ).toBeVisible();
    await expect(card(page).locator('[data-slot="card-values"]')).toContainText('%');
    await expect(openLinks(page)).toHaveCount(0);
    await expect(card(page).locator('[data-slot="card-unopened"]')).toHaveCount(0);
    await expect(page.locator('#main-content')).not.toContainText('열면 나와요');
  });

test('줄을 고르거나 값 보기를 가리키고 초점을 옮기는 것만으로는 값이 정해지지 않는다', async ({
  page
}, info) => {
  await openWork(page, { account: `3-${nonce(info)}` });
  await expect(openLinks(page).first()).toBeVisible();
  const before = await openLinks(page).count();
  await openLinks(page).first().hover();
  await openLinks(page).first().focus();
  await rows(page).nth(2).locator('[data-notice]').click();
  await page.waitForLoadState('networkidle');
  await page.reload();
  await workReady(page);
  await expect(openLinks(page)).toHaveCount(before);
});

test('일부 사업장만 값이 정해진 공고는 표가 남은 곳 수를, 카드가 남은 곳 수와 값 보기를 함께 보인다', async ({
  page
}) => {
  await page.route('**/api/v1/me/notice-values*', async (route) => {
    const response = await fetchRoute(route);
    const body = await response.json();
    for (const row of body.rows)
      if (row.businesses[0].cell.state === 'value')
        for (const business of row.businesses.slice(1)) business.cell = { state: 'not-opened' };
    await route.fulfill({ response, json: body });
  });
  await openWork(page, { account: '3' });
  await expect(rows(page).filter({ hasText: '2곳은 공고를 열면 나와요' }).first()).toContainText(
    '%'
  );
  const rest = card(page).locator('[data-slot="card-without"]');
  await expect(rest).toContainText('2곳은 공고를 열면 나와요');
  await expect(rest.getByRole('link', { name: /^값 보기, / })).toHaveCount(1);
});

/** 창을 숨겼다 다시 보인 것과 같은 신호다. */
const comeBack = (page: Page) =>
  page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));

/** 학교 화면을 연 뒤의 서버 다시 받기만 센다. */
function countRefreshes(page: Page): () => number {
  let count = 0;
  page.on('request', (request) => {
    const headers = request.headers();
    if (
      new URL(request.url()).pathname === `/organizations/${FIXTURE_SCHOOL_ID}` &&
      headers.rsc !== undefined &&
      headers['next-router-prefetch'] === undefined
    )
      count += 1;
  });
  return () => count;
}

for (const [scene, expected] of [
  ['나누는 계정은 한 번만', 1],
  ['나누지 않는 계정은 한 번도', 0]
] as const)
  test(`창을 잇달아 오가도 학교 화면을 다시 받는 것은 ${scene}이다`, async ({ page }, info) => {
    await openSchool(page, expected === 1 ? `3-${nonce(info)}` : '3');
    const open = page.locator('#main-content [data-slot="school-open-row"]');
    await expect(open.locator('[data-slot="open-value"]')).toHaveCount(expected === 1 ? 2 : 0);
    await hydrated(open.first());
    await page.waitForLoadState('networkidle');
    const refreshes = countRefreshes(page);
    for (let turn = 0; turn < 3; turn += 1) await comeBack(page);
    await page.waitForLoadState('networkidle');
    if (expected === 1) await expect.poll(refreshes).toBe(1);
    expect(refreshes()).toBe(expected);
  });

test('학교의 열린 공고도 값 보기를 세우고, 공고를 열고 돌아오면 그 공고에만 값이 보인다', async ({
  page
}, info) => {
  await openSchool(page, `3-${nonce(info)}`);
  const open = page.locator('#main-content [data-slot="school-open-row"]');
  await expect(open.locator('[data-slot="open-value"]')).toHaveCount(2);
  await hydrated(open.first());
  const before = await open.last().boundingBox();
  await open.first().click();
  await expect(page).toHaveURL(/\/auctions\/9401$/);
  await page.waitForLoadState('networkidle');
  await page.goBack();
  await expect(open.first()).toContainText('90.1');
  await expect(open.locator('[data-slot="open-value"]')).toHaveCount(1);
  expect(await open.last().boundingBox()).toEqual(before);
});
