/**
 * @module 책임: `eatbid 추천`과 그 기간에 고른 방식을 한 줄·한 단추로 합치는 규칙(#1406)을 실제 브라우저에서 확인한다. 고른 방식이 늘 K2인 계정, 달마다 바뀐
 * 계정, 같은 달에도 사업장마다 다른 계정에서 결과 화면의 단추와 줄 수를 세고, 합쳐지는 동안 화면이 밀리지 않는지 잰다.
 */
import { expect, test, type Page } from '@playwright/test';

import { pickBusiness, settled, watchShifts } from './support/home/home-page';
import { openResults, resultsReady, tile } from './support/result-board/page';

test.use({ viewport: { width: 1366, height: 633 } });

const MERGED = ['eatbid 추천 K2', 'B0', 'V6'];
const ALL = ['eatbid 추천', 'K2', 'B0', 'V6'];

const methodButtons = (page: Page, id: 'mylist' | 'trend') =>
  tile(page, id).getByRole('group', { name: '값 방식' }).getByRole('button');
const modelLines = (page: Page) =>
  tile(page, 'model').locator('[data-slot="method-table"] tbody th');

test.describe('결과', () => {
  for (const { name, account, month, buttons } of [
    { name: '늘 K2인 계정의 1년', account: '10-solo', month: '2026', buttons: MERGED },
    { name: '달마다 바뀐 계정의 1년', account: '10', month: '2026', buttons: ALL },
    { name: '달마다 바뀐 계정의 12월', account: '10', month: '2026-12', buttons: MERGED },
    { name: '사업장마다 다른 계정의 12월', account: '10-varied', month: '2026-12', buttons: ALL }
  ]) {
    test(`${name}은 방식 단추와 표의 줄이 ${buttons.length}개다`, async ({ page }) => {
      await openResults(page, { account, search: `?open=mylist&m=${month}` });
      await expect(methodButtons(page, 'mylist')).toHaveText(buttons);
      await openResults(page, { account, search: `?open=model&m=${month}` });
      // 첫 줄은 `내가 넣은 값`이다.
      await expect(modelLines(page)).toHaveCount(buttons.length + 1);
      await expect(modelLines(page).nth(1)).toContainText(buttons[0]!);
    });
  }

  test('방식이 섞인 1년에는 어느 달이 어느 방식인지 eatbid 추천 줄이 말한다', async ({ page }) => {
    await openResults(page, { search: '?open=model&m=2026' });
    await expect(modelLines(page).nth(1)).toContainText('1~5월 B0, 6~9월 V6, 10~12월 K2');
  });

  test('사업장마다 다른 계정에서 한 곳을 고르면 그 사업장의 방식으로 합쳐지고 화면이 밀리지 않는다', async ({
    page
  }) => {
    await openResults(page, { account: '10-varied', search: '?open=mylist' });
    await expect(methodButtons(page, 'mylist')).toHaveText(ALL);
    const shifted = await watchShifts(page);
    await pickBusiness(page, /들꽃축산/);
    await expect(methodButtons(page, 'mylist')).toHaveText(['eatbid 추천 V6', 'K2', 'B0']);
    await resultsReady(page);
    expect(await shifted()).toBeLessThan(0.001);
  });

  for (const width of [390, 1366])
    test(`연도별 표는 폭 ${width}에서 합친 이름과 막대 위 숫자를 다 담는다`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await openResults(page, { account: '10-solo', search: '?open=trend&m=2026' });
      const names = tile(page, 'trend').locator('[data-slot="trend-table"] tr > :first-child');
      await expect(names.filter({ hasText: 'eatbid 추천 K2' })).toHaveCount(2);
      const over = await names.evaluateAll((cells) =>
        cells.map((cell) => {
          const text = document.createRange();
          text.selectNodeContents(cell);
          return text.getBoundingClientRect().right - cell.getBoundingClientRect().right;
        })
      );
      expect(Math.max(...over)).toBeLessThanOrEqual(0);

      const lastBar = tile(page, 'trend')
        .locator('thead th')
        .last()
        .locator('button > span')
        .first();
      const outside = await lastBar.evaluate((bars) => {
        const room = bars.closest('[data-slot="trend-room"]')?.getBoundingClientRect().right ?? 0;
        const text = document.createRange();
        text.selectNodeContents(bars);
        return text.getBoundingClientRect().right - room;
      });
      expect(outside).toBeLessThanOrEqual(0);
    });

  for (const width of [390, 1366, 2560])
    test(`접은 칸의 막대 이름은 폭 ${width}에서 한 줄에 선다`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await openResults(page, { account: '10-solo', search: '?m=2026-12' });
      // 좁은 폭의 접은 칸은 막대를 둘만 보인다.
      const names = tile(page, 'model')
        .locator('[data-slot="method-bars"] > li > span:first-child')
        .filter({ visible: true });
      await expect(names.nth(1)).toHaveText('eatbid 추천 K2');
      const lines = await names.evaluateAll((all) =>
        all.map((name) => {
          const text = document.createRange();
          text.selectNodeContents(name);
          return {
            tops: new Set([...text.getClientRects()].map(({ bottom }) => Math.round(bottom / 4)))
              .size,
            spare: name.getBoundingClientRect().right - text.getBoundingClientRect().right
          };
        })
      );
      for (const { tops, spare } of lines) {
        expect(tops).toBe(1);
        expect(spare).toBeGreaterThanOrEqual(0);
      }
    });

  test('다른 방식을 쓴 달로 옮기는 동안 고른 공고의 값에 앞 달의 방식을 붙이지 않는다', async ({
    page
  }) => {
    const { promise: held, resolve: release } = Promise.withResolvers<void>();
    await page.route('**/api/v1/me/value-method-wins*', async (route) => {
      await held;
      await route.continue();
    });
    // 결과가 달라진 공고에는 늘 값이 있다.
    await openResults(page, { search: '?open=mylist&m=2026-10&f=differs' });
    const card = tile(page, 'mylist').getByRole('region', { name: '고른 공고' });
    const recommended = card.locator('li > span[title^="eatbid 추천"]');
    await expect(recommended).toHaveAttribute('title', /^eatbid 추천 K2/);
    await page.getByRole('button', { name: '이전 달' }).click();
    await expect(
      tile(page, 'mylist').getByRole('heading', { name: /9월 넣은 공고/ })
    ).toBeVisible();
    await expect(card.getByRole('link', { name: '공고 상세 보기' })).toBeVisible();
    await expect(recommended).toHaveCount(0);
    const place = await card.getByRole('link', { name: '공고 상세 보기' }).boundingBox();
    release();
    await expect(recommended).toHaveAttribute('title', /^eatbid 추천 V6/);
    expect(await card.getByRole('link', { name: '공고 상세 보기' }).boundingBox()).toEqual(place);
  });

  test('합친 방식을 가리키는 옛 주소로 열면 eatbid 추천이 골라져 있다', async ({ page }) => {
    await openResults(page, { account: '10-solo', search: '?open=mylist&v=k2' });
    await expect(methodButtons(page, 'mylist').first()).toHaveAttribute('aria-pressed', 'true');
  });
});
