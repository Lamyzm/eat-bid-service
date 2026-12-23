/**
 * @module 책임: 새 홈(`/home`, #1179)의 칸이 좁고 낮아질 때를 확인한다 — 여섯 칸을 함께 놓은 창의 칸 크기에서 막대 위 건수가 붙거나 갈라지지 않는지, 크롬을 크게 확대한
 * 노트북의 낮은 창에서 펼친 칸이 좌우로 나뉘어 다 보이는지, 그 사이 폭에서 표의 열·달 이름·달력의 글·밀려난 칸의 제목이 잘리거나 닿지 않는지.
 */
import { expect, test, type Page } from '@playwright/test';

import { frame, HOME_TILES, openHome, settled, sheet, toggle } from './support/home/home-page';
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
            // 글을 감싼 상자도 네모 하나로 나오므로 네모가 아니라 줄의 자리를 센다.
            const tops = [...range.getClientRects()].map(({ top }) => Math.round(top));
            return { left, right, lines: new Set(tops).size };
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

/** 방식 표의 열이나 막대 아래 달 이름이 가장 빠듯한 창이다. 앞의 넷에는 달마다 막대가 서고, 뒤의 넷은 낮아서 표만 선다. */
const BAR_WINDOWS = [
  { width: 1280, height: 700 },
  { width: 1024, height: 750 },
  { width: 1000, height: 560 },
  { width: 768, height: 560 }
] as const;
const LOW_WINDOWS = [
  { width: 731, height: 334 },
  { width: 683, height: 316 },
  { width: 667, height: 331 },
  { width: 640, height: 360 }
] as const;

test('놓쳤지만 칸의 방식 표는 창이 좁거나 낮아도 열이 잘리지 않고, 첫 방식부터 마지막 방식까지 눌러 고른다', async ({
  page
}) => {
  await openHome(page, { search: '?open=missed' });
  const side = frame(page, 'missed').locator('[data-slot="tile-side"]');
  for (const size of [...BAR_WINDOWS, ...LOW_WINDOWS]) {
    const window = `${size.width}×${size.height}`;
    await page.setViewportSize(size);
    await settled(page);
    const hidden = await side
      .getByRole('table')
      .evaluate(({ parentElement }) => parentElement!.scrollWidth - parentElement!.clientWidth);
    expect(hidden, window).toBeLessThanOrEqual(1);
    for (const name of ['eatbid V6', 'eatbid 추천']) {
      const row = side.getByRole('row', { name });
      await row.getByRole('button').click();
      await expect(row.getByRole('button'), `${window} ${name}`).toHaveAttribute(
        'aria-pressed',
        'true'
      );
      const [line, area] = [await row.boundingBox(), await side.boundingBox()];
      expect(line!.y + line!.height, `${window} ${name}`).toBeLessThanOrEqual(
        area!.y + area!.height
      );
    }
    // 설명 자리는 스크롤하지 않는다. 누르느라 밀렸다면 위의 제목이 가려진 것이다.
    expect(await side.evaluate(({ scrollTop }) => scrollTop), window).toBe(0);
  }
});

test('펼친 놓쳤지만 칸의 막대 위 숫자와 아래 달 이름은 이웃과 닿지 않는다', async ({ page }) => {
  await openHome(page, { search: '?open=missed' });
  const bars = frame(page, 'missed').locator('[data-slot="pair-bars"]');
  for (const size of BAR_WINDOWS) {
    await page.setViewportSize(size);
    await settled(page);
    await expect(bars).toBeVisible();
    const gaps = await bars.evaluate((node) =>
      ['pair-stack', 'pair-month'].map((slot) => {
        const range = document.createRange();
        const texts = [...node.querySelectorAll(`[data-slot="${slot}"]`)]
          .filter((text) => text.checkVisibility({ visibilityProperty: true }))
          .map((text) => {
            range.selectNodeContents(text);
            return range.getBoundingClientRect();
          });
        return Math.min(...texts.slice(1).map(({ left }, index) => left - texts[index]!.right));
      })
    );
    for (const gap of gaps) expect(gap, `${size.width}×${size.height}`).toBeGreaterThanOrEqual(1.5);
  }
});

test('좁은 달력에서도 날짜와 건수와 새 결과 점이 서로 닿지 않는다', async ({ page }) => {
  await openHome(page, {
    account: `10-usual-${crypto.randomUUID().slice(0, 8)}`,
    search: '?open=results'
  });
  const days = frame(page, 'results').locator('button[data-slot="calendar-day"]');
  await expect(days.and(page.getByRole('button', { name: /새 결과/ })).first()).toBeVisible();
  for (const size of [{ width: 1024, height: 750 }, { width: 641, height: 540 }, ...LOW_WINDOWS]) {
    await page.setViewportSize(size);
    await settled(page);
    const touching = await days.evaluateAll((all) =>
      all.flatMap((day) => {
        const range = document.createRange();
        const texts: { readonly text: string; readonly of: Node | null; readonly box: DOMRect }[] =
          [];
        const walker = document.createTreeWalker(day, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
          range.selectNodeContents(walker.currentNode);
          const box = range.getBoundingClientRect();
          if (box.width > 1)
            texts.push({
              text: walker.currentNode.textContent ?? '',
              of: walker.currentNode.parentNode,
              box
            });
        }
        for (const dot of day.querySelectorAll('[data-slot$="-dot"]'))
          if (dot.checkVisibility())
            texts.push({ text: '점', of: dot, box: dot.getBoundingClientRect() });
        // 글 네모의 위아래에는 글꼴의 여백이 있어 3px까지는 겹쳐도 글은 떨어져 있다.
        return texts.flatMap((one, index) =>
          texts
            .slice(index + 1)
            .filter(
              ({ box, of }) =>
                of !== one.of &&
                box.top < one.box.bottom - 3 &&
                box.bottom > one.box.top + 3 &&
                box.left < one.box.right + 1.5 &&
                box.right > one.box.left - 1.5
            )
            .map(({ text }) => `${one.text}/${text}`)
        );
      })
    );
    expect(touching, `${size.width}×${size.height}`).toEqual([]);
  }
});

test('칸 하나를 펼쳐 밀려난 칸의 제목은 폭 1024에서도 잘리지 않는다', async ({ page }) => {
  await openHome(page, { search: '?open=results' });
  for (const size of [
    { width: 1024, height: 614 },
    { width: 1093, height: 614 },
    { width: 1180, height: 750 }
  ]) {
    await page.setViewportSize(size);
    await settled(page);
    const cut = await page
      .locator('[data-slot="board-tile"]:not([data-expanded]) [data-slot="tile-title"]')
      .evaluateAll((all) =>
        all
          .filter(({ scrollHeight, clientHeight }) => scrollHeight > clientHeight + 1)
          .map(({ textContent }) => textContent)
      );
    expect(cut, `${size.width}×${size.height}`).toEqual([]);
  }
});
