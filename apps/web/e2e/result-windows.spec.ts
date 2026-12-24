/** @module 책임: 결과 펼침판(`/results`, #1180)의 접은 판과 펼친 칸 여섯을 실제 창 크기 열한 가지에서 재어 넘침·겹침·잘림·작은 글자가 없는지 확인한다. */
import { expect, test } from '@playwright/test';

import { settled } from './support/home/home-page';
import { openResults, RESULT_TILES, tile } from './support/result-board/page';
import { expectWindowFit, WINDOW_SIZES } from './support/window-fit';

test.describe.configure({ mode: 'parallel' });

const FULLS = [...RESULT_TILES.map(({ id }) => id), 'mylist&s=dots'];

for (const account of ['10', '3']) {
  for (const open of ['', ...FULLS]) {
    test(`사업장 ${account}곳 계정의 ${open === '' ? '접은 판' : `펼친 ${open} 칸`}이 창 열한 가지에서 넘치거나 겹치거나 잘리지 않는다`, async ({
      page
    }) => {
      await openResults(page, { account, search: open === '' ? '' : `?open=${open}` });
      for (const size of WINDOW_SIZES) {
        await page.setViewportSize(size);
        await settled(page);
        await expectWindowFit(page, `${size.width}×${size.height}`);
      }
    });
  }
}

test('접은 낙찰 칸의 설명이 창 열한 가지에서 막대에 가리지 않는다', async ({ page }) => {
  await openResults(page);
  for (const size of WINDOW_SIZES) {
    await page.setViewportSize(size);
    await settled(page);
    const gap = await tile(page, 'wins').evaluate((element) => {
      const caption = element.querySelector('[data-slot="tile-caption"]')!.getBoundingClientRect();
      const stack = element.querySelector('[data-slot="result-stack"]')!.getBoundingClientRect();
      return Math.round(stack.top - caption.bottom);
    });
    expect(gap, `${size.width}×${size.height}`).toBeGreaterThanOrEqual(0);
  }
});

test('누를 수 있는 것은 모두 손 모양 커서다', async ({ page }) => {
  for (const { id } of RESULT_TILES) {
    await openResults(page, { search: `?open=${id}` });
    const cursors = await page
      .locator('[data-slot="expand-board"]')
      .locator('button:not(:disabled, [aria-disabled="true"]), a')
      .evaluateAll((all) =>
        all
          .map((element) => [getComputedStyle(element).cursor, element.textContent?.trim()])
          .filter(([cursor]) => cursor !== 'pointer')
      );
    expect(cursors, id).toEqual([]);
  }
});
