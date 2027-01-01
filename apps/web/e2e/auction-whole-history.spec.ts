/**
 * @module 책임: 펼친 지난 낙찰에서 학교의 처음 공고부터 지금까지를 한 그림으로 보는 흐름 — 고를 때 처음 읽는지, 공고를 옮겨도 지금 연 공고의 표시가 남는지, 접었다 펴거나 비교를
 * 다녀와도 고른 것이 남는지, 읽지 못했거나 다 싣지 못한 것을 그대로 말하는지 — 을 확인한다(#1547). 이름과 숫자는 모두 지어낸 것이다.
 */
import { expect, test, type Page } from '@playwright/test';

import {
  NOTICE,
  opened,
  openNotice,
  pressTile,
  tile,
  toggle
} from './support/auction-board/board-page';

test.use({ viewport: { width: 1366, height: 768 } });

const ROUND_HISTORY = /\/organizations\/\d+\/round-history/;
const OWN_BIDS = /\/me\/organizations\/\d+\/bids/;
/** 세 해 앞에 개찰한 농산물 공고다. */
const YEARS_AGO = '9640';

const past = (page: Page) => tile(page, 'past');
const picker = (page: Page) =>
  past(page).locator('[data-slot="past-tools"] button[aria-haspopup="dialog"]');
const reach = (page: Page, name: string | RegExp) => page.getByRole('radio', { name });
const title = (page: Page) => past(page).getByRole('heading', { level: 3 }).first();
const columns = (page: Page) => past(page).getByRole('slider', { name: '공고 고르기' });
const openMark = (page: Page) => past(page).getByText('이 공고', { exact: true });
const years = (page: Page) =>
  past(page)
    .getByRole('columnheader')
    .filter({ hasText: /^20\d\d$/ });

async function seeWhole(page: Page, notice: string = NOTICE.opened): Promise<void> {
  await openNotice(page, notice);
  await pressTile(page, 'past');
  await opened(page, 'past');
  await picker(page).click();
  await reach(page, '전체 기간').click();
}

async function drawn(page: Page): Promise<void> {
  await expect(years(page).last()).toBeVisible();
  await opened(page, 'past');
}

test('처음 공고부터의 기록은 전체 기간을 고를 때 처음 읽고, 고르던 창과 도구 줄은 그대로다', async ({
  page
}) => {
  const asked: string[] = [];
  page.on('request', (request) => {
    const url = request.url();
    if (ROUND_HISTORY.test(url) || OWN_BIDS.test(url)) asked.push(url);
  });
  await openNotice(page, NOTICE.opened);
  await pressTile(page, 'past');
  await opened(page, 'past');
  await picker(page).click();
  await reach(page, /^2년/).click();
  await expect(reach(page, /^2년/)).toBeChecked();
  expect(asked).toEqual([]);

  const tools = past(page).locator('[data-slot="past-tools"]');
  const before = await tools.boundingBox();
  await reach(page, '전체 기간').click();
  await expect(reach(page, '전체 기간')).toBeChecked();
  await expect(picker(page)).toHaveText(/육류 모두 \d+건/);
  expect(asked.filter((url) => ROUND_HISTORY.test(url))).toHaveLength(1);
  expect(asked.filter((url) => OWN_BIDS.test(url))).toHaveLength(1);
  const after = await tools.boundingBox();
  expect([after!.y, after!.height]).toEqual([before!.y, before!.height]);
  await page.keyboard.press('Escape');
  await drawn(page);
  expect(await years(page).count()).toBeGreaterThan(6);
});

test('공고를 옮겨도 지금 연 공고의 표시가 남고, 접었다 펴도 보던 기간과 공고가 그대로다', async ({
  page
}) => {
  await seeWhole(page);
  await page.keyboard.press('Escape');
  await drawn(page);
  await expect(openMark(page)).toBeVisible();
  const first = await title(page).innerText();
  await columns(page).focus();
  for (const _ of [1, 2, 3]) await page.keyboard.press('ArrowLeft');
  await expect(title(page)).not.toHaveText(first);
  await expect(title(page)).toHaveText(/^\d{2}\.\d+\.\d+ .+ 낙찰$/);
  await expect(openMark(page)).toBeVisible();

  const kept = await title(page).innerText();
  await toggle(page, 'past').click();
  await expect(toggle(page, 'past')).toHaveAttribute('aria-expanded', 'false');
  await pressTile(page, 'past');
  await drawn(page);
  await expect(title(page)).toHaveText(kept);
  await expect(picker(page)).toHaveText(/육류 모두 \d+건/);
});

test('그림에서 오래된 공고를 누르면 그 공고의 명단을 읽는다', async ({ page }) => {
  await seeWhole(page);
  await page.keyboard.press('Escape');
  await drawn(page);
  const box = (await past(page).locator('[data-slot="column-scroller"]').first().boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.06, box.y + box.height * 0.3);
  const [day] = /^\d{2}\.\d+\.\d+/.exec(await title(page).innerText())!;
  expect(Number(day.slice(0, 2))).toBeLessThan(20);
  await expect(past(page).getByRole('heading', { name: `${day} 명단` })).toBeVisible();
  await expect(
    past(page)
      .getByRole('listitem')
      .filter({ hasText: /^낙찰/ })
  ).toHaveCount(1);
});

test('방향키로 여러 공고를 지나가면 멈춘 공고의 명단만 읽고, 돌아온 공고는 다시 읽지 않는다', async ({
  page
}) => {
  await seeWhole(page);
  await page.keyboard.press('Escape');
  await drawn(page);
  const names = past(page).getByRole('heading', { name: / 명단( \d+곳)?$/ });
  await expect(names).toHaveText(/ 명단 \d+곳$/);
  const first = await names.innerText();
  const asked: string[] = [];
  page.on('request', (request) => {
    if (/\/auction-rosters\?/.test(request.url())) asked.push(request.url());
  });
  await columns(page).focus();
  for (let step = 0; step < 8; step += 1) await page.keyboard.press('ArrowLeft');
  await expect(names).not.toHaveText(first);
  await expect.poll(() => asked.length).toBe(1);
  await expect(past(page).getByRole('listitem').first()).toBeVisible();
  for (let step = 0; step < 8; step += 1) await page.keyboard.press('ArrowRight');
  await expect(names).toHaveText(first);
  await expect(past(page).getByRole('listitem').first()).toBeVisible();
  expect(asked).toHaveLength(1);
});

test('최근 2년에 낙찰이 없던 품목은 전체 기간에서만 고를 수 있고, 2년으로 돌아오면 전체 기간의 명단을 읽지 않는다', async ({
  page
}) => {
  await openNotice(page, NOTICE.opened);
  await pressTile(page, 'past');
  await opened(page, 'past');
  await picker(page).click();
  const grain = page.getByRole('checkbox', { name: /^곡류/ });
  await expect(grain).toBeDisabled();
  await reach(page, '전체 기간').click();
  await expect(grain).toBeEnabled();
  await expect(picker(page)).toHaveText(/육류 모두 \d+건/);

  await reach(page, /^2년/).click();
  await page.keyboard.press('Escape');
  await opened(page, 'past');
  await page.waitForLoadState('networkidle');
  const asked: string[] = [];
  page.on('request', (request) => {
    if (/\/auction-rosters\?/.test(request.url())) asked.push(request.url());
  });
  const heading = await title(page).innerText();
  await columns(page).focus();
  for (let step = 0; step < 3; step += 1) await page.keyboard.press('ArrowLeft');
  await expect(title(page)).not.toHaveText(heading);
  // 멈춘 공고의 명단을 묻기까지의 시간(0.2초)보다 길게 본다.
  await page.waitForTimeout(600);
  expect(asked).toEqual([]);
});

test('오래된 공고를 열면 그 공고가 첫 공고부터 지금까지의 그림 안에 선다', async ({ page }) => {
  await seeWhole(page, YEARS_AGO);
  await page.keyboard.press('Escape');
  await drawn(page);
  await expect(openMark(page)).toBeVisible();
  const shown = await years(page).allInnerTexts();
  const [, openYear] = /^(\d{2})\./.exec(await title(page).innerText())!;
  expect(shown.indexOf(`20${openYear}`)).toBeGreaterThan(0);
  expect(shown.at(-1)).toBe('2026');
});

test('공고 비교를 다녀와도 전체 기간이 남는다', async ({ page }) => {
  await seeWhole(page);
  await page.keyboard.press('Escape');
  await drawn(page);
  await past(page).getByText('공고 비교', { exact: true }).click();
  await expect(picker(page)).toHaveText(/공고 3건/);
  await expect(years(page)).toHaveCount(0);
  await past(page).getByText('날짜순', { exact: true }).click();
  await expect(picker(page)).toHaveText(/육류 모두 \d+건/);
  await drawn(page);
});

test('다른 사업장의 점은 꺼진 채 서고, 이름을 누르면 켜진다', async ({ page }) => {
  await seeWhole(page);
  await page.keyboard.press('Escape');
  await drawn(page);
  const others = past(page).getByRole('button', { name: '다른 내 사업장' });
  await expect(others).toHaveAttribute('aria-pressed', 'false');
  await others.click();
  await expect(others).toHaveAttribute('aria-pressed', 'true');
});

test('전체 기간을 읽지 못하면 그대로 말하고 다시 읽는다', async ({ page }) => {
  let broken = true;
  await page.route(ROUND_HISTORY, (route) =>
    broken ? route.fulfill({ status: 503 }) : route.fallback()
  );
  await seeWhole(page);
  await page.keyboard.press('Escape');
  await expect(past(page).getByText('전체 기간 낙찰 기록을 불러오지 못했어요')).toBeVisible({
    timeout: 30_000
  });
  await expect(picker(page)).toHaveText(/전체 기간/);
  broken = false;
  await past(page).getByRole('button', { name: '다시 시도' }).click();
  await drawn(page);
});

test('오래된 공고를 다 싣지 못한 학교는 모두라고 적지 않고 전체 수를 말한다', async ({ page }) => {
  await page.route(ROUND_HISTORY, async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    await route.fulfill({ response, json: { ...body, meta: { ...body.meta, sampleCount: 3210 } } });
  });
  await seeWhole(page);
  await expect(picker(page)).toHaveText(/육류 최근 \d+건/);
  await expect(page.getByText(/^공고 3,210건 가운데 최근 \d+건만 담았어요$/)).toBeVisible();
});

test('휴대폰에서도 해마다의 그림을 옆으로 밀어 보고 화면은 옆으로 넘치지 않는다', async ({
  page
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seeWhole(page);
  await page.keyboard.press('Escape');
  await drawn(page);
  await expect(title(page)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
