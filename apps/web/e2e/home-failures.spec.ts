/**
 * @module 책임: 새 홈(`/home`, #1179)에서 읽기 하나가 실패했을 때 나머지 칸과 이미 읽은 숫자가 그대로 있고, 실패한 자리만 다시 시도를 내는지, 읽는 동안에는 앞
 * 숫자를 확정된 것처럼 보이지 않는지를 실제 브라우저에서 확인한다.
 */
import { valueMethodMissedPageSize } from '@eatbid/contracts/api/v1/me';
import { expect, test, type Page } from '@playwright/test';

import { watchBuild } from './support/home/home-intake';
import {
  frame,
  homeReady,
  openHome,
  pickBusiness,
  sheet,
  signInHome,
  toggle
} from './support/home/home-page';
import {
  enteredBy,
  exactly,
  items,
  recountMethod,
  recountMonth,
  sourceOf
} from './support/home/recount';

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

const METHODS = '**/api/v1/me/value-method-wins*';
const pickMethod = (page: Page, name: string) =>
  frame(page, 'missed').getByRole('row', { name }).getByRole('button').click();

test('홈 집계만 끊기면 그 칸들만 다시 시도를 내고 순위 칸은 그대로 선다', async ({ page }) => {
  await signInHome(page, '10-down');
  await page.goto('/home');
  await expect(page.getByRole('button', RETRY)).toHaveCount(3, GIVEN_UP);
  await expect(frame(page, 'rank')).toContainText('가나푸드');
});

test('놓쳤지만 칸에서 고른 방식의 공고를 못 읽어도 그 방식의 숫자가 이름과 함께 서고, 다른 방식으로 돌아갈 수 있다', async ({
  page
}) => {
  const k2 = recountMethod(sourceOf(10), 'k2');
  const restore = await cutOff(
    page,
    METHODS,
    (url) => url.searchParams.get('missedMethod') === 'k2'
  );
  await openHome(page, { search: '?open=missed' });
  const left = frame(page, 'missed');
  await pickMethod(page, 'eatbid K2');
  await expect(sheet(page).getByRole('button', RETRY)).toBeVisible(GIVEN_UP);
  await expect(left).toContainText(`eatbid K2 값이 있는 ${items(k2.compared)} 기준`);
  await expect(left.locator('[data-slot="missed-total"]')).toContainText(exactly(k2.missedWon));

  await pickMethod(page, 'eatbid 추천');
  await expect(sheet(page).getByRole('button', RETRY)).toHaveCount(0);
  await expect(sheet(page)).toContainText('eatbid 추천');

  restore();
  await pickMethod(page, 'eatbid K2');
  await homeReady(page);
  await expect(sheet(page)).toContainText('eatbid K2');
});

test('공고를 더 불러오지 못하면 받은 줄을 둔 채 같은 자리에서 다시 시도하고, 이어지면 다음 줄을 받는다', async ({
  page
}) => {
  const restore = await cutOff(page, METHODS, (url) => url.searchParams.has('cursor'));
  await openHome(page, { search: '?open=missed' });
  // 표는 처음 줄들을 먼저 그리고 나머지를 이어 그린다. 머리 한 줄과 한 쪽을 다 그릴 때까지 기다린다.
  const rows = sheet(page).getByRole('row');
  await expect(rows).toHaveCount(1 + valueMethodMissedPageSize);
  await sheet(page)
    .getByRole('button', { name: /건 더 보기$/ })
    .click();
  await expect(sheet(page)).toContainText('공고를 더 불러오지 못했어요', GIVEN_UP);
  await expect(rows).toHaveCount(1 + valueMethodMissedPageSize);
  await expect(sheet(page).getByRole('button', RETRY)).toBeInViewport({ ratio: 1 });

  restore();
  await sheet(page).getByRole('button', RETRY).click();
  await expect(sheet(page).getByRole('button', RETRY)).toHaveCount(0);
  await expect(rows).toHaveCount(1 + 2 * valueMethodMissedPageSize);
});

test('다른 방식을 고른 채 사업장을 바꿨는데 방식 숫자를 못 읽으면, 홈이 센 숫자를 eatbid 추천의 것이라고 말한다', async ({
  page
}) => {
  await cutOff(page, METHODS, (url) => url.searchParams.has('businessId'));
  await openHome(page, { search: '?open=missed' });
  await pickMethod(page, 'eatbid B0');
  await homeReady(page);
  await pickBusiness(page, '온누리미트');
  await expect(sheet(page).getByRole('button', RETRY)).toBeVisible(GIVEN_UP);
  const selected = recountMethod(enteredBy(sourceOf(10), ['304']), 'selected');
  await expect(frame(page, 'missed')).toContainText(
    `eatbid 추천 값이 있는 ${items(selected.compared)} 기준`
  );
});

test('사업장을 바꾼 숫자가 오기 전에 방식을 바꿔도, 앞 사업장의 숫자를 새 사업장의 것처럼 진하게 보이지 않는다', async ({
  page
}) => {
  await openHome(page, { search: '?open=missed' });
  const { promise: arrival, resolve: arrive } = Promise.withResolvers<void>();
  await page.route(METHODS, async (route) => {
    await arrival;
    await route.fallback();
  });
  const figures = frame(page, 'missed').locator('[aria-busy]').first();
  await pickBusiness(page, '온누리미트');
  await expect(figures).toHaveAttribute('aria-busy', 'true');
  await pickMethod(page, 'eatbid K2');
  await expect(figures.getByRole('row', { name: 'eatbid K2' })).toHaveAttribute(
    'data-line',
    'picked'
  );
  await expect(figures).toHaveAttribute('aria-busy', 'true');

  arrive();
  await expect(figures).toHaveAttribute('aria-busy', 'false');
  const k2 = recountMethod(enteredBy(sourceOf(10), ['304']), 'k2');
  await expect(figures.locator('[data-slot="missed-total"]')).toContainText(exactly(k2.missedWon));
});

test('사업장을 바꾼 숫자가 오기 전에 놓쳤지만 칸을 펼쳐도, 앞 사업장의 숫자를 확정된 것처럼 보이지 않는다', async ({
  page
}) => {
  await openHome(page);
  const { promise: arrival, resolve: arrive } = Promise.withResolvers<void>();
  for (const path of ['**/api/v2/me/home*', METHODS])
    await page.route(path, async (route) => {
      await arrival;
      await route.fallback();
    });
  await pickBusiness(page, '온누리미트');
  await toggle(page, 'missed').click();
  const total = frame(page, 'missed').locator('[data-slot="missed-total"]');
  await expect(total).toContainText(exactly(recountMethod(sourceOf(10), 'selected').missedWon));
  await expect(total.locator('xpath=ancestor::*[@aria-busy][1]')).toHaveAttribute(
    'aria-busy',
    'true'
  );

  arrive();
  const theirs = recountMethod(enteredBy(sourceOf(10), ['304']), 'selected');
  await expect(total).toContainText(exactly(theirs.missedWon));
  await expect(total.locator('xpath=ancestor::*[@aria-busy][1]')).toHaveAttribute(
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
