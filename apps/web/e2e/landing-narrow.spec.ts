/**
 * @module 책임: 랜딩을 휴대폰 폭으로 볼 때 읽는 글이 화면이나 칸 밖으로 잘리지 않고, 단추 글이 한 줄이며, 묶음 탭이 보이는 방향의 화살표로 옮겨 가고,
 * 어둡게를 고른 사람에게도 바닥글이 읽히는지 검사한다(#1272). 화면이 정적이라 `landing-static.spec.ts`와 같은 프로덕션 build에서 돈다.
 */
import { expect, test, type Page } from '@playwright/test';

import { signedInStorageState } from './support/session-fixture';

const PHONE_WIDTHS = [360, 390, 430] as const;
const VISITORS = [
  { name: '처음 온 사람', cookies: [] },
  { name: '로그인한 사람', cookies: signedInStorageState('127.0.0.1').cookies }
] as const;

/** 지금 화면에 보이는 글 가운데 창이나 칸(넘친 내용을 자르는 조상) 밖으로 나간 것과 두 줄이 된 단추 글을 적는다. */
async function brokenTexts(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const broken: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const text = walker.currentNode as Text;
      const parent = text.parentElement;
      const words = text.data.trim();
      if (!parent || !words || parent.closest('[aria-hidden="true"], .sr-only, .vh')) continue;
      if (!parent.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      const range = document.createRange();
      range.selectNodeContents(text);
      const lines = [...range.getClientRects()].filter(
        (line) => line.width > 1 && line.bottom > 0 && line.top < innerHeight
      );
      if (lines.length === 0) continue;
      let left = 0;
      let right = document.documentElement.clientWidth;
      for (let box: Element | null = parent; box; box = box.parentElement) {
        if (getComputedStyle(box).overflowX === 'visible') continue;
        const edge = box.getBoundingClientRect();
        left = Math.max(left, edge.left);
        right = Math.min(right, edge.right);
      }
      if (lines.some((line) => line.left < left - 1 || line.right > right + 1)) {
        broken.push(`잘림: ${words}`);
      }
      if (parent.closest('.btn') && new Set(lines.map((line) => Math.round(line.top))).size > 1) {
        broken.push(`두 줄 단추: ${words}`);
      }
    }
    return broken;
  });
}

/** 스크롤에 물린 움직임은 다음 그림에서 선다. 정해진 시간을 기다리지 않고 두 번 그릴 때까지만 기다린다. */
async function scrollTo(page: Page, top: number): Promise<void> {
  await page.evaluate(
    (y) =>
      new Promise<void>((done) => {
        window.scrollTo(0, y);
        requestAnimationFrame(() => requestAnimationFrame(() => done()));
      }),
    top
  );
}

for (const visitor of VISITORS) {
  test(`휴대폰 폭에서 ${visitor.name}의 랜딩은 끝까지 내려도 글이 잘리지 않고 단추가 한 줄이다`, async ({
    browser
  }) => {
    const context = await browser.newContext({
      storageState: { cookies: [...visitor.cookies], origins: [] }
    });
    const page = await context.newPage();
    for (const width of PHONE_WIDTHS) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto('/');
      await page.evaluate(() => document.fonts.ready);
      const { length, overflow } = await page.evaluate(() => ({
        length: document.documentElement.scrollHeight,
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
      }));
      expect([width, '가로 넘침', overflow]).toEqual([width, '가로 넘침', 0]);
      for (let top = 0; top < length; top += 400) {
        await scrollTo(page, top);
        expect([width, top, await brokenTexts(page)]).toEqual([width, top, []]);
      }
    }
    await context.close();
  });
}

test('휴대폰 폭에서 질문 묶음은 한 줄로 서고 좌우 화살표로 옮겨 간다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const tabs = page.getByRole('tablist', { name: '질문 묶음' }).getByRole('tab');
  const tops = await tabs.evaluateAll((all) =>
    all.map((tab) => Math.round(tab.getBoundingClientRect().top))
  );
  expect(new Set(tops).size).toBe(1);

  await tabs.first().click();
  await page.keyboard.press('ArrowRight');
  await expect(tabs.nth(1)).toBeFocused();
  await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowLeft');
  await expect(tabs.first()).toBeFocused();
});

test('어둡게를 고른 사람에게도 랜딩 바닥글의 글은 바탕과 4.5:1 넘게 차이 난다', async ({
  page
}) => {
  await page.addInitScript(() => localStorage.setItem('theme', 'dark'));
  await page.goto('/');
  await expect(page.locator('html')).toHaveClass(/dark/);
  const ratios = await page.locator('[data-slot="site-footer"]').evaluate((footer) => {
    const canvas = document.createElement('canvas').getContext('2d')!;
    const luminance = (color: string) => {
      canvas.fillStyle = color;
      canvas.fillRect(0, 0, 1, 1);
      const [red, green, blue] = [...canvas.getImageData(0, 0, 1, 1).data].map((channel) => {
        const part = channel / 255;
        return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!;
    };
    // 바탕은 흰색에서 옅은 파랑으로 이어지는 색 띠다. 모든 색을 재서 가장 낮은 대비로 판정한다.
    const stops = getComputedStyle(footer).backgroundImage.match(/rgba?\([^)]+\)/g) ?? [];
    return [...footer.querySelectorAll('a, p, dt, dd')].map((element) => ({
      text: element.textContent,
      ratio: Math.min(
        ...stops.map((stop) => {
          const pair = [luminance(getComputedStyle(element).color), luminance(stop)];
          return (Math.max(...pair) + 0.05) / (Math.min(...pair) + 0.05);
        })
      )
    }));
  });
  expect(ratios.length).toBeGreaterThan(0);
  // 바탕 색을 하나도 못 찾으면 최솟값이 무한대라 저절로 통과한다. 유한한 값인지 함께 본다.
  expect(ratios.filter(({ ratio }) => !Number.isFinite(ratio) || ratio < 4.5)).toEqual([]);
});
