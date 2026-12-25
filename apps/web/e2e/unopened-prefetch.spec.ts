/**
 * @module 책임: 넣을 공고의 `값 보기` 링크를 브라우저가 미리 받아도 값이 정해지지 않고, 눌러 상세를 열 때만 정해지는지 프로덕션 build로 검사한다(#1399, ADR 0142). 배정은
 * 되돌리지 못하므로 화면에 링크가 보이는 것만으로 배정되면 열지 않은 공고에도 값이 나간다. dev는 링크를 미리 받지 않는다.
 */
import { expect, test } from '@playwright/test';

import { forwardApi } from './support/screen-guard-screens';
import { openWork, rows, workReady } from './support/work/work-page';

test('값 보기 링크를 미리 받아도 값이 정해지지 않고, 누르면 그 공고만 정해진다', async ({
  page,
  context
}, info) => {
  await forwardApi(context, String(info.config.metadata.fixtureOrigin));
  const prefetched: string[] = [];
  page.on('request', (request) => {
    if (request.headers()['next-router-prefetch'] !== undefined)
      prefetched.push(new URL(request.url()).pathname);
  });
  await openWork(page, { account: `3-split-${info.testId}x${info.retry}x${Date.now()}` });
  const links = rows(page).getByRole('link', { name: /^값 보기, / });
  await expect(links.first()).toBeVisible();
  const before = await links.count();
  expect(before).toBeGreaterThan(1);
  const target = (await links.first().getAttribute('href'))!;
  await links.first().hover();
  // 미리 받기가 실제로 일어난 뒤에 본다. 일어나지 않았으면 이 시험은 아무것도 말해 주지 못한다.
  await expect
    .poll(() => prefetched.filter((path) => path.startsWith('/auctions/')).length)
    .toBeGreaterThan(0);
  await page.waitForLoadState('networkidle');
  await page.reload();
  await workReady(page);
  await expect(links).toHaveCount(before);

  await links.first().click();
  await expect(page).toHaveURL(new RegExp(`${target}$`));
  await page.waitForLoadState('networkidle');
  await page.goBack();
  await expect(links).toHaveCount(before - 1);
  await expect(
    page.locator(`#main-content a[href="${target}"][data-slot="open-value"]`)
  ).toHaveCount(0);
});
