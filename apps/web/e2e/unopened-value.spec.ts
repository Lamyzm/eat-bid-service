/**
 * @module 책임: 한 계정의 사업장끼리 값을 나눌 때(ADR 0142) 학교 화면이 열지 않은 공고에 `값 보기`를 세우고, 공고를 열고 돌아오면 같은 칸에 값이 보이며, 나누지 않는 계정의
 * 화면은 그대로인지 실제 브라우저에서 확인한다. 넣을 공고의 `값 보기`는 없앴다(ADR 0148 결정 8).
 */
import { expect, test, type Page } from '@playwright/test';

import { hydrated } from './support/hydrated';
import { FIXTURE_SCHOOL_ID } from './support/organization-ledger-fixture';
import { openRows, openSchool, splitAccount } from './support/unopened-school';

// dev 서버는 처음 여는 화면을 그때 컴파일한다. 누른 뒤에 컴파일하면 주소가 늦게 바뀐다(#1352).
test.beforeAll(async ({ request }) => {
  await expect(await request.get('/auctions/9302')).toBeOK();
});

test.use({ viewport: { width: 1366, height: 633 } });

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
    await openSchool(page, expected === 1 ? splitAccount(info) : '3');
    const open = openRows(page);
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
  await openSchool(page, splitAccount(info));
  const open = openRows(page);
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
