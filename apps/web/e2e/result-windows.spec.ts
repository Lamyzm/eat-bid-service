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

// 창을 줄이면 표가 첫 달에 머물지만, 휴대폰에서 바로 열면 고른 달이 보이게 옆으로 넘어가 있다. 그때 이름 열 옆의 달과 숫자가 반쯤 가려지지 않아야 한다.
for (const [name, account, search] of [
  ['월별', '10', '&m=2026-12'],
  ['연도별', '10', '&m=2026'],
  ['고른 방식이 하나인 계정의 월별', '10-solo', '&m=2026-12'],
  ['두 자리 건수뿐인 연도별', '3', '&m=2026']
] as const)
  test(`휴대폰에서 바로 연 ${name} 낙찰 표는 고른 열까지 넘어가도 겹치거나 잘리지 않는다`, async ({
    page
  }) => {
    for (const width of [360, 390, 430, 600]) {
      await page.setViewportSize({ width, height: 844 });
      await openResults(page, { account, search: `?open=trend${search}` });
      await expectWindowFit(page, `${width}`);
    }
  });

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
