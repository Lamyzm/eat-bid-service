/**
 * @module 책임: 랜딩을 휴대폰 폭으로 볼 때 읽는 글이 화면이나 칸 밖으로 잘리거나 그림에 덮이지 않고, 단추 글이 한 줄이며, 묶음 탭이 보이는 방향의 화살표로 옮겨 가고,
 * 어둡게를 고른 사람에게도 바닥글이 읽히는지 검사한다(#1272). 화면이 정적이라 `landing-static.spec.ts`와 같은 프로덕션 build에서 돈다.
 */
import { expect, test, type Browser, type Page } from '@playwright/test';

import { signedInStorageState } from './support/session-fixture';

const PHONE_WIDTHS = [360, 390, 430] as const;
const VISITORS = [
  { name: '처음 온 사람', cookies: [] },
  { name: '로그인한 사람', cookies: signedInStorageState('127.0.0.1').cookies }
] as const;

/**
 * 낮은 창이다. 붙는 구역은 창 높이만큼만 그려서 좁은 폭보다 낮은 높이에서 먼저 무너진다. 주소 막대가 펴진 휴대폰 셋, 노트북에서 반으로 접은 창과
 * 아래위로 줄인 창, 가로로 든 휴대폰 둘을 둔다.
 */
const LOW_WINDOWS = [
  { width: 375, height: 553 },
  { width: 360, height: 640 },
  { width: 390, height: 664 },
  { width: 683, height: 641 },
  { width: 1024, height: 600 },
  { width: 667, height: 375 },
  { width: 844, height: 390 }
] as const;

/**
 * 붙는 구역에서 움직임이 멎어 글을 읽는 자리다. `at`은 구역이 붙어 있는 동안의 진행(0~1)이고 `reads`는 거기서 꼭 읽혀야 하는 글이다. `draws`는 그림 안에서
 * 잘리면 뜻이 사라지는 칸이다.
 */
const RESTING_PLACES = [
  { name: '여는 칸', section: '.open', at: 0, reads: '얼마에 넣을지 고민될 때' },
  { name: '세 단계의 첫째', section: '.stage', at: 0.12, reads: '오늘 넣을 공고만' },
  { name: '세 단계의 둘째', section: '.stage', at: 0.5, reads: '우리 업체에 맞춘' },
  {
    name: '세 단계의 셋째',
    section: '.stage',
    at: 0.86,
    reads: '버튼 한 번이면 채워지는',
    draws: ['.live .amt span', '.live .fillbtn']
  },
  { name: '여러 사업장', section: '.seats', at: 0.95, reads: '이용권은 하나' },
  { name: '입찰금액 확인', section: '.daily', at: 0.43, reads: '확인만 하세요' },
  { name: '끝 구역', section: '.daily', at: 1, reads: 'AI 추천값으로 넣어 보세요' }
] satisfies ReadonlyArray<{
  name: string;
  section: string;
  at: number;
  reads: string;
  draws?: readonly string[];
}>;

/** 지금 화면에 보이는 글 가운데 창이나 칸(넘친 내용을 자르는 조상) 밖으로 나간 것과 두 줄이 된 단추 글을 적는다. */
async function brokenTexts(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const broken: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const text = walker.currentNode as Text;
      const parent = text.parentElement;
      const words = text.data.trim();
      if (!parent || !words || parent.closest('[aria-hidden="true"], [class*="sr-only"], .vh'))
        continue;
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

/**
 * 움직임이 멎은 자리에서 창 안에 온전히 보이는 글(`read`)과, 위아래로 잘렸거나 다른 그림이 덮은 글(`hidden`)을 나눠 적는다. 장식 그림 안 글과 떠 있는
 * 멈춤 단추는 보지 않는다.
 */
async function textsAtRest(page: Page): Promise<{ read: string[]; hidden: string[] }> {
  return page.evaluate(() => {
    const read: string[] = [];
    const hidden: string[] = [];
    const walker = document.createTreeWalker(document.querySelector('main')!, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const text = walker.currentNode as Text;
      const parent = text.parentElement;
      const words = text.data.trim();
      if (!parent || !words || parent.closest('[aria-hidden="true"], [class*="sr-only"], .vh'))
        continue;
      if (!parent.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      const range = document.createRange();
      range.selectNodeContents(text);
      let top = -Infinity;
      let bottom = Infinity;
      for (let box: Element | null = parent; box?.closest('main'); box = box.parentElement) {
        const style = getComputedStyle(box);
        if (style.overflowY === 'visible' && style.clipPath === 'none') continue;
        const edge = box.getBoundingClientRect();
        top = Math.max(top, edge.top);
        bottom = Math.min(bottom, edge.bottom);
      }
      for (const line of range.getClientRects()) {
        if (line.width <= 1 || line.bottom <= 0 || line.top >= innerHeight) continue;
        const cut = line.top < top - 1 || line.bottom > bottom + 1;
        if (cut) hidden.push(`위아래 잘림: ${words}`);
        const covered = [0.1, 0.5, 0.9].some((part) => {
          const hit = document.elementFromPoint(
            line.left + line.width * part,
            (line.top + line.bottom) / 2
          );
          return (
            hit !== null && !hit.contains(parent) && !parent.contains(hit) && !hit.closest('.pause')
          );
        });
        if (covered) hidden.push(`덮임: ${words}`);
        if (!cut && !covered && line.top >= 0 && line.bottom <= innerHeight) read.push(words);
      }
    }
    return { read, hidden: [...new Set(hidden)] };
  });
}

/** 그림 안 칸 가운데 창이나 넘친 내용을 자르는 조상에 위아래가 잘린 것을 적는다. */
async function cutDrawings(page: Page, selectors: readonly string[]): Promise<string[]> {
  return page.evaluate(
    (all) =>
      all.filter((selector) => {
        const drawing = document.querySelector(selector)!;
        const { top, bottom } = drawing.getBoundingClientRect();
        if (top < 0 || bottom > innerHeight) return true;
        for (let box = drawing.parentElement; box; box = box.parentElement) {
          if (getComputedStyle(box).overflowY === 'visible') continue;
          const edge = box.getBoundingClientRect();
          if (top < edge.top - 1 || bottom > edge.bottom + 1) return true;
        }
        return false;
      }),
    selectors
  );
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

async function openLanding(browser: Browser, visitor: (typeof VISITORS)[number]): Promise<Page> {
  const context = await browser.newContext({
    storageState: { cookies: [...visitor.cookies], origins: [] }
  });
  return context.newPage();
}

for (const visitor of VISITORS) {
  test(`휴대폰 폭에서 ${visitor.name}의 랜딩은 끝까지 내려도 글이 잘리지 않고 단추가 한 줄이다`, async ({
    browser
  }) => {
    const page = await openLanding(browser, visitor);
    for (const width of PHONE_WIDTHS) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto('/');
      await page.evaluate(() => document.fonts.ready);
      const { length, overflow } = await page.evaluate(() => ({
        length: document.documentElement.scrollHeight,
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
      }));
      // 본문은 넘친 것을 잘라 늘 0이다. 이 단언은 머리와 바닥글이 창보다 넓어지는 것을 막는다.
      expect([width, '가로 넘침', overflow]).toEqual([width, '가로 넘침', 0]);
      for (let top = 0; top < length; top += 400) {
        await scrollTo(page, top);
        expect([width, top, await brokenTexts(page)]).toEqual([width, top, []]);
      }
    }
    await page.context().close();
  });
}

for (const { width, height } of LOW_WINDOWS) {
  test(`${width}×${height}처럼 낮은 창에서도 붙는 구역의 글이 위아래로 잘리거나 그림에 덮이지 않는다`, async ({
    browser
  }) => {
    for (const visitor of VISITORS) {
      const page = await openLanding(browser, visitor);
      await page.setViewportSize({ width, height });
      await page.goto('/');
      await page.evaluate(() => document.fonts.ready);
      for (const { name, section, at, reads, draws = [] } of RESTING_PLACES) {
        const top = await page.locator(section).evaluate((element, progress) => {
          const header = document.querySelector('header')!.getBoundingClientRect().height;
          const box = element.getBoundingClientRect();
          return box.top + scrollY - header + progress * (box.height - (innerHeight - header));
        }, at);
        await scrollTo(page, top);
        const { read, hidden } = await textsAtRest(page);
        const broken = [...hidden, ...(await brokenTexts(page))];
        expect([visitor.name, name, broken]).toEqual([visitor.name, name, []]);
        // 글이 통째로 사라지면 위 목록도 비어 저절로 통과한다. 꼭 읽혀야 하는 글이 보이는지 함께 본다.
        expect([visitor.name, name, read]).toEqual([
          visitor.name,
          name,
          expect.arrayContaining([reads])
        ]);
        expect([visitor.name, name, await cutDrawings(page, draws)]).toEqual([
          visitor.name,
          name,
          []
        ]);
      }
      await page.context().close();
    }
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
