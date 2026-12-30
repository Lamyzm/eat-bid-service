/**
 * @module 책임: 홈 `놓쳤지만` 칸에서 고른 달이 공고 목록과 결과 화면으로 이어지는지, 결과의 달마다 막대가 왼쪽 표와 같은 수를 말하는지(#1508) 실제 브라우저에서
 * 확인한다. 숫자는 원천 줄에서 다시 세어 견준다.
 */
import { expect, test, type Page, type Request } from '@playwright/test';

import { frame, homeReady, openHome, pickBusiness, watchShifts } from './support/home/home-page';
import { enteredBy, exactly, items, recountMethod, sourceOf } from './support/home/recount';
import { openResults, resultsReady, tile } from './support/result-board/page';

test.use({ viewport: { width: 1366, height: 633 } });

const WINS = '**/api/v1/me/value-method-wins*';
const monthOfRequest = (request: Request) => new URL(request.url()).searchParams.get('fromMonth');
const inMonth = (auctions: ReturnType<typeof sourceOf>, month: string) =>
  recountMethod(
    auctions.filter(({ day }) => day.startsWith(month)),
    'selected'
  );

const side = (page: Page) => frame(page, 'missed').locator('[data-slot="tile-side"]');
const monthButton = (page: Page, month: number) =>
  side(page).getByRole('button', { name: new RegExp(`^${month}월 `) });
const listed = (page: Page) => frame(page, 'missed').locator('[data-slot="tile-sheet"] tbody tr');
const listedDays = (page: Page) =>
  listed(page).evaluateAll((rows) => [
    ...new Set(rows.map((row) => /(\d+)\.\d+/.exec(row.querySelector('th')!.textContent!)![1]))
  ]);

test.describe('홈에서 고른 달', () => {
  test('막대를 누르면 큰 숫자와 목록이 그달의 것이 되고, 자세히 보기로 간 결과도 같은 달과 사업장이다', async ({
    page
  }) => {
    const october = inMonth(enteredBy(sourceOf(10), ['304', '310']), '2026-10');
    await openHome(page, { search: '?open=missed&biz=304,310' });
    await monthButton(page, 10).click();
    await expect(listed(page)).toHaveCount(october.missedWon);
    expect(await listedDays(page)).toEqual(['10']);
    await expect(side(page).locator('[data-slot="tile-number"]')).toHaveText(
      items(october.missedWon)
    );
    await expect(side(page)).toContainText(`10월, 내가 넣은 공고 ${items(october.compared)} 기준`);

    await side(page).getByRole('link', { name: '결과 화면에서 자세히 보기' }).click();
    await expect(page).toHaveURL(/\/results\?m=2026-10&open=model&biz=304,310$/);
    await resultsReady(page);
    await expect(
      tile(page, 'model').getByRole('button', { name: /^eatbid 값만 낙찰/ })
    ).toContainText(exactly(october.missedWon));

    await page.goBack();
    await homeReady(page);
    await expect(monthButton(page, 10)).toHaveAttribute('aria-pressed', 'true');
    await expect(listed(page)).toHaveCount(october.missedWon);
  });

  test('고른 달을 다시 누르면 1년으로 돌아오고, 달을 고르지 않은 요청에는 구간이 없다', async ({
    page
  }) => {
    const asked: (string | null)[] = [];
    page.on('request', (request) => {
      if (request.url().includes('value-method-wins')) asked.push(monthOfRequest(request));
    });
    const year = recountMethod(sourceOf(10), 'selected');
    await openHome(page, { search: '?open=missed' });
    expect(asked).toEqual([null]);
    await monthButton(page, 9).click();
    await expect(page).toHaveURL(/m=2026-09/);
    await expect.poll(() => asked).toEqual([null, '2026-09']);
    await monthButton(page, 9).click();
    await expect(side(page).locator('[data-slot="tile-number"]')).toHaveText(items(year.missedWon));
    await expect(page).not.toHaveURL(/m=/);
    expect(asked).toEqual([null, '2026-09']);
  });

  test('여러 달을 빠르게 누르면 답이 늦게 온 앞 달이 아니라 마지막에 고른 달의 목록이 남는다', async ({
    page
  }) => {
    const { promise: held, resolve: release } = Promise.withResolvers<void>();
    await page.route(WINS, async (route) => {
      // 먼저 고른 두 달의 답이 마지막 달보다 늦게 온다.
      if (['2026-07', '2026-08'].includes(monthOfRequest(route.request()) ?? '')) await held;
      await route.continue().catch(() => undefined);
    });
    await openHome(page, { search: '?open=missed' });
    for (const month of [7, 8, 10]) await monthButton(page, month).click();
    const october = inMonth(sourceOf(10), '2026-10');
    await expect.poll(() => listedDays(page)).toEqual(['10']);
    release();
    await homeReady(page);
    expect(await listedDays(page)).toEqual(['10']);
    await expect(side(page).locator('[data-slot="tile-number"]')).toHaveText(
      items(october.missedWon)
    );
  });

  test('새 달의 목록을 받는 동안 앞 목록이 그대로 있고 칸이 밀리지 않는다', async ({ page }) => {
    const { promise: held, resolve: release } = Promise.withResolvers<void>();
    await page.route(WINS, async (route) => {
      if (monthOfRequest(route.request()) !== null) await held;
      await route.continue();
    });
    await openHome(page, { search: '?open=missed' });
    const shifted = await watchShifts(page);
    const amount = side(page).locator('[data-slot="missed-total"] > p');
    const before = await amount.boundingBox();
    const rows = await listed(page).count();
    await monthButton(page, 2).click();
    await page.mouse.move(2, 2);
    await expect(side(page).locator('[data-slot="tile-number"]')).toHaveText(
      items(inMonth(sourceOf(10), '2026-02').missedWon)
    );
    await expect(listed(page)).toHaveCount(rows);
    release();
    await expect.poll(() => listedDays(page)).toEqual(['2']);
    await homeReady(page);
    expect((await amount.boundingBox())!.x).toBe(before!.x);
    expect(await shifted()).toBeLessThan(0.001);
  });

  test('비교한 공고가 없는 달은 누를 수 없고 0건이라고 말하지 않는다', async ({ page }) => {
    await openHome(page, { account: '10-away', search: '?open=missed&m=2026-12' });
    const december = side(page).getByRole('button', { name: '12월 비교한 공고 없음' });
    await expect(december).toBeDisabled();
    await expect(december).toHaveText('–12월');
    // 그런 달을 적은 주소는 1년으로 읽는다.
    await expect(side(page)).toContainText('최근 1년, 내가 넣은 공고');
  });
});

/** 합계 표의 `내가 넣은 값`과 고른 방식의 건수다. */
const totals = async (page: Page) => {
  const table = tile(page, 'model').locator('[data-slot="method-table"]');
  const count = async (row: string) =>
    Number((await table.locator(row).locator('td').first().textContent())!.replaceAll(',', ''));
  return [await count('tbody tr:first-child'), await count('tr[data-picked]')];
};
const strip = (page: Page) => tile(page, 'model').getByRole('table', { name: '달마다 낙찰 건수' });
const stripSums = (page: Page) =>
  strip(page)
    .locator('tbody tr')
    .evaluateAll((rows) =>
      rows
        .slice(0, 2)
        .map((row) =>
          [...row.querySelectorAll('td')].reduce(
            (sum, { textContent }) =>
              sum + (textContent === '–' ? 0 : Number(textContent!.replaceAll(',', ''))),
            0
          )
        )
    );

test.describe('결과의 달마다 막대', () => {
  for (const period of ['2026', 'all'])
    test(`${period} 기간의 달을 모두 더하면 합계 표와 같고, 방식과 사업장을 바꿔도 같은 자리에서 함께 바뀐다`, async ({
      page
    }) => {
      await openResults(page, { search: `?open=model&m=${period}` });
      const shifted = await watchShifts(page);
      const seen = [await stripSums(page)];
      expect(seen[0]).toEqual(await totals(page));
      const box = await strip(page).boundingBox();

      await tile(page, 'model').getByRole('button', { name: /^V6/ }).click();
      await resultsReady(page);
      seen.push(await stripSums(page));
      expect(seen[1]).toEqual(await totals(page));

      await pickBusiness(page, /들꽃축산/);
      await resultsReady(page);
      await expect.poll(async () => (await totals(page))[0]).toBeLessThan(seen[1]![0]!);
      seen.push(await stripSums(page));
      expect(seen[2]).toEqual(await totals(page));

      expect(new Set(seen.map(String)).size).toBe(3);
      expect(await strip(page).boundingBox()).toEqual(box);
      expect(await shifted()).toBeLessThan(0.001);
    });

  test('비교한 공고가 없는 달은 막대가 없고 0건이라고 말하지 않는다', async ({ page }) => {
    await openResults(page, { account: '10-away', search: '?open=model&m=2026' });
    const cells = strip(page).locator('tbody td:last-child');
    await expect(cells).toHaveText(['–', '–', '–']);
    await expect(
      strip(page).getByRole('columnheader', { name: '12월' }).locator('[data-slot="column-lane"]')
    ).toHaveCount(0);
  });

  test('달 하나를 보면 왼쪽 표가 곧 그달이라 막대를 세우지 않는다', async ({ page }) => {
    await openResults(page, { search: '?open=model&m=2026-10' });
    await expect(tile(page, 'model').locator('[data-slot="method-table"]')).toBeVisible();
    await expect(strip(page)).toHaveCount(0);
  });
});
