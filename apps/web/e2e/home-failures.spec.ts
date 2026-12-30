/**
 * @module 책임: 새 홈(`/home`, #1179)에서 읽기 하나가 실패했을 때 나머지 칸과 이미 읽은 숫자가 그대로 있고, 실패한 자리만 다시 시도를 내는지, 읽는 동안에는 앞
 * 숫자를 확정된 것처럼 보이지 않는지를 실제 브라우저에서 확인한다.
 */
import { resultAuctionsPageSize } from '@eatbid/contracts/api/v1/me';
import { expect, test, type Page } from '@playwright/test';

import { stopRewriting, watchBuild } from './support/home/home-intake';
import {
  frame,
  openHome,
  pickBusiness,
  pressTile,
  sheet,
  signInHome
} from './support/home/home-page';
import { enteredBy, items, recountMethod, recountMonth, sourceOf } from './support/home/recount';
import { measureWindowFit } from './support/window-fit';

test.afterEach(stopRewriting);

test.use({ viewport: { width: 1366, height: 633 } });

const RETRY = { name: '다시 시도' } as const;
/** 읽기를 몇 번 다시 부른 뒤에야 실패로 본다. */
const GIVEN_UP = { timeout: 15_000 } as const;

/** 조건에 맞는 읽기만 끊는다. 돌려준 함수를 부르면 다시 이어진다. */
async function cutOff(page: Page, path: string, when: (url: URL) => boolean): Promise<() => void> {
  let cut = true;
  await page.route(path, async (route) => {
    if (cut && when(new URL(route.request().url()))) await route.fulfill({ status: 503 });
    else await route.fallback();
  });
  return () => {
    cut = false;
  };
}

/** 내 낙찰과 eatbid 값의 낙찰 건수다. */
const WINS = '[data-slot="tile-facts"] dd';
const COMPARED = '**/api/v1/me/result-auctions*';

test('홈 집계만 끊기면 그 칸들만 다시 시도를 내고 순위 칸은 그대로 선다', async ({ page }) => {
  await signInHome(page, '10-down');
  await page.goto('/home');
  await expect(page.getByRole('button', RETRY)).toHaveCount(3, GIVEN_UP);
  await expect(frame(page, 'rank')).toContainText('가나푸드');
});

test('읽지 못한 칸의 안내와 다시 시도는 가장 낮은 칸에서도 잘리지 않고 눌린다', async ({
  page
}) => {
  await signInHome(page, '10-down-cut');
  await page.goto('/home');
  const retries = page.getByRole('button', RETRY);
  await expect(retries).toHaveCount(4, GIVEN_UP);
  for (const viewport of [
    { width: 1366, height: 633 },
    { width: 1280, height: 585 },
    { width: 390, height: 664 }
  ]) {
    await page.setViewportSize(viewport);
    const { cuts, overlaps } = await measureWindowFit(page);
    expect(cuts, `${viewport.width}×${viewport.height}`).toEqual([]);
    expect(overlaps, `${viewport.width}×${viewport.height}`).toEqual([]);
    for (const retry of await retries.all()) await retry.click({ trial: true });
  }
});

test('eatbid 값이었다면 낙찰 칸의 공고 목록을 못 읽어도 왼쪽은 새로 고른 사업장의 숫자로 서고, 다시 시도하면 목록이 선다', async ({
  page
}) => {
  const restore = await cutOff(page, COMPARED, (url) => url.searchParams.has('businessId'));
  await openHome(page, { search: '?open=missed' });
  await pickBusiness(page, '온누리미트');
  await expect(sheet(page).getByRole('button', RETRY)).toBeVisible(GIVEN_UP);
  await expect(sheet(page).getByRole('heading')).toHaveText('공고');
  const theirs = recountMethod(enteredBy(sourceOf(10), ['304']), 'selected');
  const side = frame(page, 'missed').locator('[data-slot="tile-side"]');
  await expect(side.locator(WINS)).toHaveText([items(theirs.mine), items(theirs.won)]);
  await expect(side).toContainText(`내가 넣은 공고 ${items(theirs.compared)} 기준`);

  restore();
  await sheet(page).getByRole('button', RETRY).click();
  await expect(sheet(page).getByRole('row').nth(1)).toBeVisible();
  await expect(sheet(page).getByRole('button', RETRY)).toHaveCount(0);
});

test('공고를 더 불러오지 못하면 받은 줄을 둔 채 같은 자리에서 다시 시도하고, 이어지면 다음 줄을 받는다', async ({
  page
}) => {
  const restore = await cutOff(page, COMPARED, (url) => url.searchParams.has('cursor'));
  await openHome(page, { search: '?open=missed' });
  // 표는 처음 줄들을 먼저 그리고 나머지를 이어 그린다. 머리 한 줄과 한 쪽을 다 그릴 때까지 기다린다.
  const rows = sheet(page).getByRole('row');
  await expect(rows).toHaveCount(1 + resultAuctionsPageSize);
  await sheet(page)
    .getByRole('button', { name: /건 더 보기$/ })
    .click();
  await expect(sheet(page)).toContainText('공고를 더 불러오지 못했어요', GIVEN_UP);
  await expect(rows).toHaveCount(1 + resultAuctionsPageSize);
  await expect(sheet(page).getByRole('button', RETRY)).toBeInViewport({ ratio: 1 });

  restore();
  await sheet(page).getByRole('button', RETRY).click();
  await expect(sheet(page).getByRole('button', RETRY)).toHaveCount(0);
  await expect(rows).toHaveCount(1 + 2 * resultAuctionsPageSize);
});

test('사업장을 바꾼 숫자가 오기 전에 eatbid 값이었다면 낙찰 칸을 펼쳐도, 앞 사업장의 숫자를 확정된 것처럼 보이지 않는다', async ({
  page
}) => {
  await openHome(page);
  const { promise: arrival, resolve: arrive } = Promise.withResolvers<void>();
  for (const path of ['**/api/v2/me/home*', COMPARED])
    await page.route(path, async (route) => {
      await arrival;
      await route.fallback();
    });
  await pickBusiness(page, '온누리미트');
  await pressTile(page, 'missed');
  const wins = frame(page, 'missed').locator(WINS);
  const ours = recountMethod(sourceOf(10), 'selected');
  await expect(wins).toHaveText([items(ours.mine), items(ours.won)]);
  await expect(wins.first().locator('xpath=ancestor::*[@aria-busy][1]')).toHaveAttribute(
    'aria-busy',
    'true'
  );

  arrive();
  const theirs = recountMethod(enteredBy(sourceOf(10), ['304']), 'selected');
  await expect(wins).toHaveText([items(theirs.mine), items(theirs.won)]);
  await expect(wins.first().locator('xpath=ancestor::*[@aria-busy][1]')).toHaveAttribute(
    'aria-busy',
    'false'
  );
});

test('지난달을 못 읽으면 달력의 날을 개찰이 없던 날처럼 그리지 않고, 다시 시도하면 채운다', async ({
  page
}) => {
  const restore = await cutOff(
    page,
    '**/api/v1/me/result-periods*',
    (url) => url.searchParams.get('fromMonth') === '2026-11'
  );
  await openHome(page, { account: '10-quiet', search: '?open=results' });
  await page.getByRole('button', { name: '이전 달' }).click();
  await expect(sheet(page).getByRole('button', RETRY)).toBeVisible(GIVEN_UP);
  const calendar = frame(page, 'results').locator('[data-slot="month-calendar"]');
  await expect(calendar.getByRole('button')).toHaveCount(0);
  await expect(calendar).toContainText('30');

  restore();
  await sheet(page).getByRole('button', RETRY).click();
  await expect(calendar.getByRole('button', { name: /^11월 12일 .*개찰 \d+건/ })).toBeVisible();
});

test('새 결과를 다시 읽다 실패하면 앞 숫자를 그대로 두고 다음 수집 표지에서 다시 읽는다', async ({
  page
}) => {
  await page.clock.install();
  const build = await watchBuild(page);
  const firstStatus = page.waitForResponse('**/api/v1/intake/status*');
  await openHome(page);
  await firstStatus;
  /** 화면을 그대로 둔 채 다음 수집 표지까지 지난다. 탭으로 돌아오면 홈도 함께 다시 읽혀 이 시험이 보려는 것이 가려진다. */
  const nextMark = async () => {
    const status = page.waitForResponse('**/api/v1/intake/status*');
    await page.clock.fastForward('00:31');
    await status;
  };
  const { won } = recountMonth(sourceOf(10));
  const number = frame(page, 'results').locator('[data-slot="tile-number"]');
  await expect(number).toHaveText(items(won));

  build.buildId = '41';
  build.failing = true;
  await nextMark();
  await expect.poll(() => build.homeReads).toBe(1);
  await expect(number).toHaveText(items(won));

  build.failing = false;
  await nextMark();
  await expect(number).toHaveText(items(won + 1));
  await nextMark();
  expect(build.homeReads).toBe(2);
});
