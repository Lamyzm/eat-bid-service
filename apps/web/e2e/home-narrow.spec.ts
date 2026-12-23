/**
 * @module 책임: 새 홈(`/home`, #1179)의 칸이 좁고 낮아질 때를 확인한다 — 여섯 칸을 함께 놓은 창의 칸 크기에서 막대 위 건수가 붙거나 갈라지지 않는지, 크롬을 크게 확대한
 * 노트북의 낮은 창에서 펼친 칸이 좌우로 나뉘어 다 보이는지.
 */
import { expect, test, type Page } from '@playwright/test';

import { frame, HOME_TILES, openHome, sheet, toggle } from './support/home/home-page';
import { expectWindowFit } from './support/window-fit';

test.use({ viewport: { width: 1366, height: 700 } });

/** 칸 안쪽의 폭과 높이(rem)다. 여섯 칸을 함께 놓고 창마다 잰 값이다. */
const TILE_SIZES = [
  { window: 1920, width: 20.44, height: 22.69 },
  { window: 1440, width: 14.94, height: 18.13 },
  { window: 1366, width: 13.94, height: 14.25 },
  { window: 1280, width: 12.81, height: 12.81 },
  { window: 1180, width: 11.5, height: 17.69 },
  { window: 1024, width: 9.5, height: 13.25 },
  { window: 390, width: 8.63, height: 11.25 }
] as const;

/** `놓쳤지만` 칸을 그 크기로 만들고, 보이는 건수와 달 이름의 자리를 읽는다. `hundred`면 건수를 모두 세 자리로 바꾼다. */
const readBars = (
  page: Page,
  size: { readonly width: number; readonly height: number },
  hundred: boolean
) =>
  frame(page, 'missed').evaluate(
    (tile, { width, height, hundred: more }) => {
      const body = tile.querySelector<HTMLElement>('[data-slot="tile-body"]')!;
      const { paddingLeft, paddingTop } = getComputedStyle(body);
      Object.assign((tile as HTMLElement).style, {
        position: 'fixed',
        inset: '0 auto auto 0',
        width: `calc(${width}rem + 2 * ${paddingLeft})`,
        height: `calc(${height}rem + 2 * ${paddingTop})`
      });
      const bars = tile.querySelector<HTMLElement>('[data-slot="month-bars"]')!;
      if (more) {
        bars.dataset.digits = '3';
        for (const [index, count] of bars.querySelectorAll('[data-slot="month-count"]').entries())
          count.textContent = String(120 + index);
      }
      const box = tile.getBoundingClientRect();
      const range = document.createRange();
      const seen = (slot: string) =>
        [...bars.querySelectorAll(`[data-slot="${slot}"]`)]
          .filter(({ textContent }) => textContent !== '')
          .filter((text) => getComputedStyle(text).visibility === 'visible')
          .map((text) => {
            range.selectNodeContents(text);
            const { left, right } = range.getBoundingClientRect();
            return { left, right, lines: range.getClientRects().length };
          });
      const texts = [seen('month-count'), seen('month-label')];
      return {
        counts: texts[0]!.length,
        lines: Math.max(...texts.flat().map(({ lines }) => lines)),
        gap: Math.min(
          ...texts.flatMap((row) => row.slice(1).map(({ left }, index) => left - row[index]!.right))
        ),
        inside: texts.flat().every(({ left, right }) => left >= box.left && right <= box.right),
        tallest: Math.max(
          ...[...bars.querySelectorAll('.bg-tile-mark')].map(
            (bar) => bar.getBoundingClientRect().height
          )
        ),
        font: parseFloat(getComputedStyle(bars).fontSize)
      };
    },
    { ...size, hundred }
  );

for (const { window, ...size } of TILE_SIZES) {
  test(`${window} 창의 칸 크기에서 막대 위 건수는 한 줄이고 이웃한 수와 떨어져 있다`, async ({
    page
  }) => {
    await openHome(page);
    for (const hundred of [false, true]) {
      const bars = await readBars(page, size, hundred);
      expect(bars.counts).toBeGreaterThan(0);
      expect(bars.lines).toBe(1);
      expect(bars.gap).toBeGreaterThanOrEqual(2);
      expect(bars.inside).toBe(true);
      expect(bars.tallest).toBeGreaterThanOrEqual(24);
      expect(bars.font).toBeGreaterThanOrEqual(12);
    }
  });
}

/** 1366×633 창을 크롬에서 150%와 200%로 확대한 크기다. */
const ZOOMED_LAPTOPS = [
  { width: 911, height: 422 },
  { width: 683, height: 316 }
] as const;

/** 펼친 칸의 왼쪽과 자료 판이 차지한 네모다. */
async function halves(page: Page) {
  const side = await page.locator('[data-expanded] [data-slot="tile-side"]').boundingBox();
  const data = await sheet(page).boundingBox();
  return { side: side!, data: data! };
}

for (const viewport of ZOOMED_LAPTOPS) {
  test.describe(`확대한 노트북 ${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport });

    for (const { id, name } of HOME_TILES) {
      test(`${name} 칸을 펼치면 그림과 자료 판이 좌우로 나란히 창 안에 들고, 닫기로 닫힌다`, async ({
        page
      }) => {
        await openHome(page, { search: `?open=${id}` });
        await expectWindowFit(page, id);
        const { side, data } = await halves(page);
        expect(side.x + side.width).toBeLessThanOrEqual(data.x + 0.5);
        for (const half of [side, data]) {
          expect(half.y).toBeGreaterThanOrEqual(0);
          expect(half.y + half.height).toBeLessThanOrEqual(viewport.height);
          expect(half.height).toBeGreaterThan(viewport.height * 0.85);
        }
        await toggle(page, id).click();
        await expect(page.locator('[data-expanded]')).toHaveCount(0);
        await expect(toggle(page, id)).toBeFocused();
      });
    }
  });
}

test('휴대폰을 세워 들면 그림 아래에 자료 판이 선다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  for (const { id } of HOME_TILES) {
    await openHome(page, { search: `?open=${id}` });
    const { side, data } = await halves(page);
    expect(data.y, id).toBeGreaterThanOrEqual(side.y + side.height - 0.5);
    expect(data.width, id).toBeGreaterThanOrEqual(side.width - 0.5);
  }
});
