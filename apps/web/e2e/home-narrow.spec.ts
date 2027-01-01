/**
 * @module 책임: 새 홈(`/home`, #1179)의 칸이 좁고 낮아질 때를 확인한다 — 다섯 칸을 함께 놓은 창의 칸 크기에서 누적 곡선의 수와 달 이름이 닿거나 갈라지지 않는지, 크롬을 크게 확대한
 * 노트북의 낮은 창에서 펼친 칸이 좌우로 나뉘어 다 보이는지, 그 사이 폭에서 표의 열·달 이름·달력의 글·밀려난 칸의 제목이 잘리거나 닿지 않는지.
 */
import { expect, test, type Page } from '@playwright/test';

import { frame, HOME_TILES, openHome, settled, sheet, toggle } from './support/home/home-page';
import { expectWindowFit } from './support/window-fit';

test.use({ viewport: { width: 1366, height: 700 } });

/** 접은 칸의 누적 곡선이 서로 다른 폭과 높이를 갖는 창이다. */
const FACE_WINDOWS = [
  { width: 3440, height: 1305 },
  { width: 2560, height: 1305 },
  { width: 1920, height: 945 },
  { width: 1440, height: 810 },
  { width: 1366, height: 633 },
  { width: 1280, height: 585 },
  { width: 1180, height: 750 },
  { width: 1024, height: 700 },
  { width: 390, height: 664 }
] as const;

/** 누적 곡선에 보이는 수와 달 이름의 자리를 읽는다. `more`면 수를 한 자리씩 늘린다(중간은 세 자리, 끝은 네 자리). */
const readRise = (page: Page, more: boolean) =>
  frame(page, 'missed').evaluate((tile, isMore) => {
    const rise = tile.querySelector<HTMLElement>('[data-slot="rise"]')!;
    const counts = [...rise.querySelectorAll<HTMLElement>('[data-slot="rise-count"]')];
    const totals = [...rise.querySelectorAll<HTMLElement>('[data-slot="rise-totals"] > b')];
    if (isMore) {
      for (const [index, count] of counts.entries()) count.textContent = String(320 + index);
      for (const [index, total] of totals.entries()) total.textContent = `1,23${index}`;
    }
    const box = tile.getBoundingClientRect();
    const range = document.createRange();
    const placeOf = (text: HTMLElement) => {
      range.selectNodeContents(text);
      const { left, right, top, bottom } = range.getBoundingClientRect();
      // 글을 감싼 상자도 네모 하나로 나오므로 네모가 아니라 줄의 자리를 센다.
      const tops = [...range.getClientRects()].map((line) => Math.round(line.top));
      return { text: text.textContent, left, right, top, bottom, lines: new Set(tops).size };
    };
    const seen = (all: HTMLElement[]) =>
      all.filter((text) => text.checkVisibility({ visibilityProperty: true })).map(placeOf);
    const months = seen([...rise.querySelectorAll<HTMLElement>('[data-slot="rise-name"]')]);
    const numbers = seen([...counts, ...totals]);
    const texts = [...months, ...numbers];
    return {
      months: months.map(({ text }) => text),
      numbers: numbers.length,
      lines: Math.max(...texts.map(({ lines }) => lines)),
      touching: texts.flatMap((one, index) =>
        texts
          .slice(index + 1)
          .filter(
            (other) =>
              Math.min(one.right, other.right) - Math.max(one.left, other.left) > -1 &&
              Math.min(one.bottom, other.bottom) - Math.max(one.top, other.top) > 1
          )
          .map((other) => `${one.text} ${other.text}`)
      ),
      inside: texts.every(({ left, right }) => left >= box.left && right <= box.right),
      height: rise.getBoundingClientRect().height,
      font: Math.min(
        ...[...rise.querySelectorAll('[data-slot]')].map((text) =>
          Number.parseFloat(getComputedStyle(text).fontSize)
        )
      )
    };
  }, more);

test('접은 칸의 누적 곡선은 창이 좁아도 열두 달을 모두 적고, 수와 달 이름은 한 줄이며 서로 닿지 않는다', async ({
  page
}) => {
  await openHome(page);
  // 자릿수를 늘린 글은 창을 바꿔도 남으므로 있는 그대로를 모두 잰 뒤에 늘린다.
  for (const more of [false, true])
    for (const size of FACE_WINDOWS) {
      const window = `${size.width}×${size.height}${more ? ' 한 자리 늘림' : ''}`;
      await page.setViewportSize(size);
      await settled(page);
      const rise = await readRise(page, more);
      expect(rise.months, window).toEqual(
        Array.from({ length: 12 }, (_, index) => (index === 0 ? '1월' : String(index + 1)))
      );
      expect(rise.numbers, window).toBeGreaterThanOrEqual(4);
      expect(rise.lines, window).toBe(1);
      expect(rise.touching, window).toEqual([]);
      expect(rise.inside, window).toBe(true);
      expect(rise.height, window).toBeGreaterThanOrEqual(48);
      expect(rise.font, window).toBeGreaterThanOrEqual(12);
    }
});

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
  // 칸마다 홈을 새로 연다.
  test.slow();
  await page.setViewportSize({ width: 390, height: 664 });
  for (const { id } of HOME_TILES) {
    await openHome(page, { search: `?open=${id}` });
    const { side, data } = await halves(page);
    expect(data.y, id).toBeGreaterThanOrEqual(side.y + side.height - 0.5);
    // 칸의 색이 판의 둘레에 10px씩 보인다.
    expect(data.width, id).toBeGreaterThanOrEqual(side.width - 20.5);
  }
});

/** 막대 아래 달 이름과 그 아래 한 줄이 가장 빠듯한 창이다. */
const TIGHT_WINDOWS = [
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
/** 막대 위에 건수까지 서는 창이다. */
const ROOMY_WINDOWS = [
  { width: 1920, height: 945 },
  { width: 2560, height: 1305 }
] as const;

test('펼친 eatbid 값이었다면 낙찰 칸의 막대는 창이 좁거나 낮아도 서고, 달 이름은 이웃과 닿지 않고, 아래 단추는 다 보인다', async ({
  page
}) => {
  await openHome(page, { search: '?open=missed' });
  const side = frame(page, 'missed').locator('[data-slot="tile-side"]');
  for (const size of [...TIGHT_WINDOWS, ...LOW_WINDOWS, { width: 390, height: 664 }]) {
    const window = `${size.width}×${size.height}`;
    await page.setViewportSize(size);
    await settled(page);
    const read = await side.evaluate((node) => {
      const range = document.createRange();
      const months = [...node.querySelectorAll('[data-slot="pair-month"]')]
        .filter((text) => text.checkVisibility({ visibilityProperty: true }))
        .map((text) => {
          range.selectNodeContents(text);
          return range.getBoundingClientRect();
        });
      return {
        gap: Math.min(...months.slice(1).map(({ left }, index) => left - months[index]!.right)),
        tallest: Math.max(
          ...[...node.querySelectorAll('[data-slot="column-fill"].bg-tile-mark')].map(
            (bar) => bar.getBoundingClientRect().height
          )
        ),
        wide: node.scrollWidth - node.clientWidth,
        below:
          node.querySelector('a')!.getBoundingClientRect().bottom -
          node.getBoundingClientRect().bottom
      };
    });
    expect(read.gap, window).toBeGreaterThanOrEqual(1.5);
    expect(read.tallest, window).toBeGreaterThanOrEqual(24);
    expect(read.wide, window).toBeLessThanOrEqual(0);
    expect(read.below, window).toBeLessThanOrEqual(0);
  }
});

test('모니터에서는 막대 위에 건수가 서고, 세 자리가 되어도 이웃한 수와 닿지 않는다', async ({
  page
}) => {
  await openHome(page, { search: '?open=missed' });
  const bars = frame(page, 'missed').locator('[data-slot="year-pairs"]');
  // 세 자리로 바꾼 글은 창을 바꿔도 남으므로 두 자리를 모두 잰 뒤에 바꾼다.
  for (const hundred of [false, true]) {
    for (const size of ROOMY_WINDOWS) {
      await page.setViewportSize(size);
      await settled(page);
      const { seen, gap } = await bars.evaluate((node, more) => {
        const range = document.createRange();
        const counts = [...node.querySelectorAll<HTMLElement>('[data-slot="pair-over"]')];
        if (more) {
          (node as HTMLElement).dataset.digits = '3';
          for (const [index, count] of counts.entries()) count.textContent = String(120 + index);
        }
        const boxes = counts
          .filter((count) => count.checkVisibility())
          .map((count) => {
            range.selectNodeContents(count);
            return range.getBoundingClientRect();
          });
        return {
          seen: boxes.length,
          gap: Math.min(...boxes.slice(1).map(({ left }, index) => left - boxes[index]!.right))
        };
      }, hundred);
      const window = `${size.width} ${hundred ? '세 자리' : '두 자리'}`;
      if (!hundred) expect(seen, window).toBe(24);
      if (seen > 0) expect(gap, window).toBeGreaterThanOrEqual(1.5);
    }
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

test('휴대폰의 접힌 파란 칸은 어느 날이나 마지막 줄까지 칸의 안쪽 여백 안에 든다', async ({
  page
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const account of ['10-usual', '10-tomorrow', '10-done', '10-nopass', '0-usual']) {
    await openHome(page, { account });
    const left = await frame(page, 'clock').evaluate((tile) => {
      const body = tile.querySelector('[data-slot="tile-body"]')!;
      const inner =
        body.getBoundingClientRect().bottom -
        Number.parseFloat(getComputedStyle(body).paddingBottom);
      const texts = [
        '[data-slot="dial-label"]',
        '[data-slot="register-face"] :is(p, dd, label, button)'
      ];
      const rows = [...tile.querySelectorAll(texts.join())]
        .filter((row) => row.checkVisibility())
        .map((row) => row.getBoundingClientRect().bottom);
      return inner - Math.max(...rows);
    });
    expect(left, account).toBeGreaterThanOrEqual(-0.5);
  }
});
