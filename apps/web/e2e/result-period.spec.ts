/**
 * @module 책임: 결과 펼침판(`/results`, #1180)에서 기간과 사업장을 바꾸는 순간을 실제 브라우저에서 본다. 새 답을 늦춰 두고 제목과 숫자가 같은 기간의 것인지, 펼친 칸이
 * 접히거나 문서 높이가 바뀌지 않는지 확인하고, 답이 온 뒤 결과 갈래의 합이 넣은 공고 수와 같은지 센다.
 */
import { expect, test, type Page } from '@playwright/test';

import { lookAgain } from './support/home/home-intake';
import { documentHeight, pickBusiness } from './support/home/home-page';
import { exactly, grouped, items, sourceOf } from './support/home/recount';
import { openResults, RESULT_TILES, tile, toggleOf } from './support/result-board/page';
import { inSpan } from './support/result-board/recount';
import { fetchRoute } from './support/fetch-route';

test.use({ viewport: { width: 1366, height: 633 } });

/** `월별 낙찰`은 고른 기간과 상관없이 열두 달을 보인다. */
const PERIOD_TILES = RESULT_TILES.map(({ id }) => id).filter((id) => id !== 'trend');
const COUNT = /\d[\d,]*\s*건/u;

const opened = (prefix: string) =>
  inSpan(sourceOf(10), prefix).filter(({ stage }) => stage !== 'before-opening');

/** 고른 조건의 답을 풀어 줄 때까지 잡아 둔다. */
async function hold(page: Page, isHeld: (query: URLSearchParams) => boolean) {
  let release = () => {};
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/v1/me/**', async (route) => {
    if (isHeld(new URL(route.request().url()).searchParams)) await released;
    await route.continue();
  });
  return () => release();
}

const pickYear = (page: Page) => page.getByRole('button', { name: '연', exact: true }).click();
const holdYear = (page: Page) => hold(page, (query) => query.get('fromMonth') === '2026-01');

/** 칸 제목과 펼친 판의 자료가 시작하는 높이다. 숫자를 받는 동안과 받은 뒤에 같아야 화면이 밀리지 않는다. */
const topsOf = (page: Page) =>
  page
    .locator('#main-content')
    .locator('[data-slot="tile-title"], [data-slot="tile-sheet-scroll"]')
    .evaluateAll((all) => all.map((element) => Math.round(element.getBoundingClientRect().top)));

test('기간을 바꾸면 새 답이 올 때까지 접은 칸에 앞 기간의 숫자가 없다', async ({ page }) => {
  await openResults(page);
  const height = await documentHeight(page);
  const release = await holdYear(page);
  await pickYear(page);
  await expect(toggleOf(page, 'wins')).toHaveAccessibleName('2026년 낙찰');
  for (const id of PERIOD_TILES) {
    await expect(tile(page, id).locator('[data-slot="skeleton"]').first(), id).toBeVisible();
    expect(await tile(page, id).innerText(), id).not.toMatch(COUNT);
  }
  expect(await documentHeight(page)).toBe(height);
  release();
  await expect(tile(page, 'mylist').locator('[data-slot="tile-number"]')).toHaveText(
    items(opened('2026').length)
  );
  expect(await documentHeight(page)).toBe(height);
});

for (const id of PERIOD_TILES) {
  test(`${id} 칸을 펼친 채 기간을 바꾸면 펼친 판과 작은 칸에 앞 기간의 숫자가 없고 칸이 접히지 않는다`, async ({
    page
  }) => {
    await openResults(page, { search: `?open=${id}` });
    const release = await holdYear(page);
    await pickYear(page);
    await expect(toggleOf(page, 'wins')).toHaveAccessibleName('2026년 낙찰');
    await expect(tile(page, id).locator('[data-slot="skeleton"]').first()).toBeVisible();
    for (const each of PERIOD_TILES)
      expect(await tile(page, each).innerText(), each).not.toMatch(COUNT);
    await expect(toggleOf(page, id)).toHaveAttribute('aria-expanded', 'true');
    const waiting = await topsOf(page);
    release();
    await expect(tile(page, id).getByText(COUNT).first()).toBeVisible();
    await expect(page.locator('#main-content [data-slot="skeleton"]')).toHaveCount(0);
    expect(await topsOf(page), '받는 동안과 받은 뒤의 자리').toEqual(waiting);
    await expect(toggleOf(page, id)).toHaveAttribute('aria-expanded', 'true');
  });
}

test('사업장을 바꿔도 새 답이 올 때까지 앞 사업장의 숫자가 없다', async ({ page }) => {
  await openResults(page);
  const release = await hold(page, (query) => query.has('businessId'));
  await pickBusiness(page, /해오름푸드/);
  await expect(page).toHaveURL(/biz=301/);
  for (const { id } of RESULT_TILES)
    expect(await tile(page, id).innerText(), id).not.toMatch(COUNT);
  release();
  await expect(tile(page, 'mylist').locator('[data-slot="tile-number"]')).toHaveText(/\d/);
});

test('같은 기간에서 거름만 바꾸면 앞 목록을 흐리게 둔 채 기다린다', async ({ page }) => {
  await openResults(page, { search: '?open=mylist' });
  const list = tile(page, 'mylist');
  const release = await hold(page, (query) => query.get('result') === 'won');
  await list.getByRole('button', { name: /^낙찰/ }).click();
  await expect(list.locator('[aria-busy="true"]').first()).toBeAttached();
  await expect(list.locator('[data-row-pick]').first()).toBeVisible();
  release();
  await expect(list.locator('[aria-busy="true"]')).toHaveCount(0);
});

test('찾기를 바꾸면 새 답이 올 때까지 칩에 앞 찾기의 건수가 없고, 목록을 내리면 받은 줄과 다음 쪽이 이어 붙는다', async ({
  page
}) => {
  await openResults(page, { search: '?open=mylist' });
  const list = tile(page, 'mylist');
  const all = list.getByRole('group', { name: '결과' }).getByRole('button', { name: /^전체/ });
  await expect(all).toHaveText(/\d/);
  // 첫 쪽 50줄은 끝이 가까워질 때 나눠 붙고, 다 붙은 뒤에는 다음 쪽을 이어 읽는다.
  const rows = list.locator('[data-row-pick]');
  await expect(rows.first()).toBeVisible();
  expect(await rows.count()).toBeLessThan(50);
  await expect
    .poll(async () => {
      await rows.last().evaluate((row) => row.scrollIntoView());
      return rows.count();
    })
    .toBeGreaterThan(50);
  const release = await hold(page, (query) => query.get('q') === '중학교');
  await list.getByPlaceholder('학교 이름').fill('중학교');
  await expect(list.locator('[aria-busy="true"]').first()).toBeAttached();
  await expect(all).not.toHaveText(/\d/);
  release();
  await expect(all).toHaveText(/\d/);
});

test('build 번호가 같아도 화면을 읽은 뒤에 끝난 수집이 있으면 한 번만 다시 읽는다', async ({
  page
}) => {
  let resultsThrough: string | null = null;
  let reads = 0;
  await page.route('**/api/v1/intake/status*', async (route) => {
    const response = await fetchRoute(route);
    const status = await response.json();
    const visible = { ...status.visible, roundSummaryBuildId: '40', resultsThrough };
    await route.fulfill({ response, json: { ...status, visible } });
  });
  page.on('request', (request) => {
    if (request.url().includes('/result-periods')) reads += 1;
  });
  await openResults(page);
  await lookAgain(page);
  const before = reads;
  // 시험 자료의 답은 2026-12-23에 읽은 것이다. 그보다 늦게 끝난 수집을 알린다.
  resultsThrough = '2026-12-31T00:00:00Z';
  await lookAgain(page);
  await expect.poll(() => reads).toBeGreaterThan(before);
  await expect(page.locator('#main-content [aria-busy="true"]')).toHaveCount(0);
  const after = reads;
  await lookAgain(page);
  await page.waitForTimeout(500);
  expect(reads).toBe(after);
});

test.describe('결과 갈래의 합', () => {
  const PREFIX = '2026-12';
  const sum = (texts: readonly string[]) =>
    texts.reduce((total, text) => total + Number(text.replaceAll(/\D/gu, '')), 0);

  test('낙찰 칸의 범례와 펼친 줄, 넣은 공고의 칩을 더하면 저마다 넣은 공고 수다', async ({
    page
  }) => {
    const auctions = opened(PREFIX);
    const failed = auctions.filter(({ stage }) => stage === 'failed').length;
    expect(failed, '유찰이 있는 달로 본다').toBeGreaterThan(0);
    await openResults(page);
    const legend = tile(page, 'wins').locator('[data-slot="legend-mark"]');
    expect(sum(await legend.allInnerTexts())).toBe(auctions.length);
    await expect(legend.filter({ hasText: '유찰' })).toContainText(exactly(failed));

    await toggleOf(page, 'wins').click();
    const lines = tile(page, 'wins').locator('[data-slot="result-lines"]');
    await expect(lines).toBeVisible();
    const counts = await lines.getByText(/^[\d,]+건$/u).allInnerTexts();
    expect(sum(counts)).toBe(auctions.length);

    await page.goto('/results?open=mylist');
    const chips = tile(page, 'mylist').getByRole('group', { name: '결과' }).getByRole('button');
    await expect(chips.first()).toContainText(grouped(auctions.length));
    const [, ...rest] = await chips.allInnerTexts();
    const results = rest.filter((text) => !text.includes('결과가 달라진 공고'));
    expect(results.length, '비교 칩 하나만 뺀다').toBe(rest.length - 1);
    expect(sum(results)).toBe(auctions.length);
    await chips.filter({ hasText: '유찰' }).click();
    await expect(tile(page, 'mylist').locator('[data-row-pick]')).toHaveCount(failed);
  });

  test('사업장별 표의 줄마다 결과를 더하면 그 사업장이 넣은 공고 수다', async ({ page }) => {
    await openResults(page, { search: '?open=wins' });
    const table = tile(page, 'wins').getByRole('table');
    await expect(table).toBeVisible();
    const { heads, rows } = await table.evaluate((element) => {
      const read = (row: Element) => [...row.children].map((cell) => cell.textContent ?? '');
      const [head, ...body] = [...element.querySelectorAll('tr')].map(read);
      return { heads: head!, rows: body };
    });
    const results = ['낙찰', '하한 위', '하한미달', '그 외'];
    expect(rows.length).toBeGreaterThan(1);
    for (const row of rows) {
      const parts = results.flatMap((name) => row[heads.indexOf(name)] ?? []);
      expect(sum(parts), row[0]).toBe(sum([row[heads.indexOf('넣은 공고')]!]));
    }
  });
});
