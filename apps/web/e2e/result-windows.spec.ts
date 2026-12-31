/** @module 책임: 결과 펼침판(`/results`, #1180)의 접은 판과 펼친 칸 여섯을 실제 창 크기 열한 가지에서 재어 넘침·겹침·잘림·작은 글자가 없는지 확인한다. */
import { expect, test, type Page } from '@playwright/test';

import { fetchRoute } from './support/fetch-route';
import { openHome, settled } from './support/home/home-page';
import {
  openResults,
  RESULT_TILES,
  resultsReady,
  tile,
  type ResultTileId
} from './support/result-board/page';
import { expectWindowFit, WINDOW_SIZES } from './support/window-fit';

test.describe.configure({ mode: 'parallel' });

const FULLS = [...RESULT_TILES.map(({ id }) => id), 'mylist&s=dots'];

async function expectEveryWindowFit(page: Page): Promise<void> {
  for (const size of WINDOW_SIZES) {
    await page.setViewportSize(size);
    await settled(page);
    await expectWindowFit(page, `${size.width}×${size.height}`);
  }
}

for (const account of ['10', '3']) {
  for (const open of ['', ...FULLS]) {
    test(`사업장 ${account}곳 계정의 ${open === '' ? '접은 판' : `펼친 ${open} 칸`}이 창 열한 가지에서 넘치거나 겹치거나 잘리지 않는다`, async ({
      page
    }) => {
      await openResults(page, { account, search: open === '' ? '' : `?open=${open}` });
      await expectEveryWindowFit(page);
    });
  }
}

async function expectTestNow(page: Page): Promise<void> {
  await page.goto('about:blank');
  const seen = await page.evaluate(() => [Date.now(), performance.timeOrigin + performance.now()]);
  for (const now of seen) expect(Math.abs(now - Date.now())).toBeLessThan(20_000);
}

// 결과 화면의 이번 달은 시험이 정한 지금을 따른다(`test-clock.ts`). 브라우저만 다른 시각이면 다른 시험이 까닭을 알 수 없는 곳에서 실패한다.
test('시험이 받은 화면과 따로 연 화면의 지금이 모두 시험의 지금과 같다', async ({
  page,
  browser
}) => {
  await expectTestNow(page);
  const other = await browser.newContext();
  await expectTestNow(await other.newPage());
  await other.close();
});

/**
 * 이번 달은 2027년 1월인데 목록은 2026년 12월인 결과 화면을 연다. 시험의 지금은 12월에 고정돼 있어(`test-clock.ts`) 서버가 화면에 넘기는 이번 달만 바꾼다. 결과를 곧바로 열면
 * 서버가 12월로 그려 둔 글과 어긋나므로, 홈에서 넘어가 브라우저가 처음부터 그리게 한다.
 */
async function openInNewYear(page: Page, id: ResultTileId): Promise<void> {
  await openHome(page);
  await page.route(
    ({ pathname }) => pathname === '/results',
    async (route) => {
      const response = await fetchRoute(route);
      const body = (await response.text()).replaceAll(
        '"thisMonth":"2026-12"',
        '"thisMonth":"2027-01"'
      );
      await route.fulfill({ response, body });
    }
  );
  await page.evaluate((href) => {
    const { next } = window as unknown as { next: { router: { push(href: string): void } } };
    next.router.push(href);
  }, `/results?open=${id}`);
  await expect(tile(page, id)).toHaveAttribute('data-expanded', 'true');
  await resultsReady(page);
}

// 올해 날짜는 `12.23`이고 다른 해는 `26.12.23`이다. 1월에는 목록이 모두 지난해라, 그때만 길어진 날짜가 이름과 겹쳤다(#1597).
for (const id of ['wins', 'near', 'model', 'taker', 'mylist'] as const)
  test(`해가 막 바뀌어 목록이 모두 지난해여도 펼친 ${id} 칸이 창 열한 가지에서 넘치거나 겹치거나 잘리지 않는다`, async ({
    page
  }) => {
    await openInNewYear(page, id);
    await expect(tile(page, id)).toContainText(/26\.12\.\d|2026년 12월 \d+일/);
    await expectEveryWindowFit(page);
  });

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
