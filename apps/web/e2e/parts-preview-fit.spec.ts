/**
 * @module 책임: 재설계 공용 부품 미리보기(`/preview/parts/**`)를 PC 1366 폭·긴 상호·사업장 12곳으로 열어, 목록 줄·머리의 이름이 잘리지 않고
 * 판 밖으로 넘치는 것이 없는지 scrollWidth로 잰다(#1177). 부품이 화면에 들어가기 전에 막아 홈·결과·공고 상세가 같은 결함을 물려받지 않게 한다.
 */
import { expect, test, type Page } from '@playwright/test';

const VIEWPORT = { width: 1366, height: 768 } as const;
/** 글자 폭 반올림으로 1px 차이가 나는 것은 넘침이 아니다. */
const TOLERANCE_PIXELS = 1;

/** 판처럼 내용을 담는 상자다. 안의 것이 이 상자 폭을 넘으면 판 밖 넘침이다. */
const PANEL_SELECTOR = [
  '[data-slot="card"]',
  '[data-slot="stat-cards"]',
  '[data-slot="stat-card"]',
  '[data-slot="panel-heading"]',
  '[data-slot="day-heading"]',
  '[data-slot="empty-state"]',
  '[role="dialog"]'
].join(', ');

/** 잘리면 안 되는 이름 글이다 — 펼침 목록 줄의 이름, 판 머리·날짜 머리의 제목. */
const NAME_SELECTOR = [
  '[role="option"] > .truncate',
  '[data-slot="panel-heading"] > :is(h2, h3)',
  '[data-slot="day-heading"] > :is(h2, h3, h4)'
].join(', ');

interface Overflow {
  readonly kind: 'page' | 'panel' | 'name';
  readonly what: string;
  readonly scrollWidth: number;
  readonly clientWidth: number;
}

async function overflows(page: Page): Promise<readonly Overflow[]> {
  return page.evaluate(
    ({ panels, names, tolerance }) => {
      const found: Overflow[] = [];
      const root = document.documentElement;
      if (root.scrollWidth > window.innerWidth + tolerance)
        found.push({
          kind: 'page',
          what: 'html',
          scrollWidth: root.scrollWidth,
          clientWidth: window.innerWidth
        });
      const check = (kind: 'panel' | 'name', selector: string) => {
        for (const element of document.querySelectorAll<HTMLElement>(selector)) {
          if (element.clientWidth === 0) continue;
          if (element.scrollWidth > element.clientWidth + tolerance)
            found.push({
              kind,
              what: `${element.tagName.toLowerCase()} ${(element.textContent ?? '').trim().slice(0, 40)}`,
              scrollWidth: element.scrollWidth,
              clientWidth: element.clientWidth
            });
        }
      };
      check('panel', panels);
      check('name', names);
      // 숫자 카드는 자리가 높이를 정하므로 아래로 넘쳐 잘리거나 이름표가 숫자 위에 겹치면 안 된다.
      for (const card of document.querySelectorAll<HTMLElement>('[data-slot="stat-card"]')) {
        if (card.clientHeight === 0) continue;
        if (card.scrollHeight > card.clientHeight + tolerance)
          found.push({
            kind: 'panel',
            what: `stat-card 세로 ${(card.textContent ?? '').trim().slice(0, 30)}`,
            scrollWidth: card.scrollHeight,
            clientWidth: card.clientHeight
          });
        const body = card.querySelector(':scope > span.relative');
        const label = body?.firstElementChild;
        const value = body?.children.item(1);
        if (
          label &&
          value &&
          label.getBoundingClientRect().bottom > value.getBoundingClientRect().top + tolerance
        )
          found.push({
            kind: 'panel',
            what: `stat-card 겹침 ${(label.textContent ?? '').trim().slice(0, 30)}`,
            scrollWidth: Math.round(label.getBoundingClientRect().bottom),
            clientWidth: Math.round(value.getBoundingClientRect().top)
          });
      }
      return found;
    },
    { panels: PANEL_SELECTOR, names: NAME_SELECTOR, tolerance: TOLERANCE_PIXELS }
  );
}

async function open(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState('networkidle');
  // 글꼴이 늦게 들어오면 글 폭·줄 수가 바뀐다. 다 들어온 뒤에 잰다.
  await page.evaluate(() => document.fonts.ready.then(() => true));
}

/** 같은 줄 값끼리 1px 안에 있는지 본다(소수 반올림 경계에서 흔들리지 않게). */
function withinOnePixel(values: readonly number[]): boolean {
  return Math.max(...values) - Math.min(...values) <= TOLERANCE_PIXELS;
}

test.use({ viewport: VIEWPORT });

const PAGES = [
  '/preview/parts/stat-cards?long=1&nf=12',
  '/preview/parts/stat-cards?long=1&nf=12&state=failed',
  '/preview/parts/stat-cards?long=1&nf=12&fig=0&tile=auto',
  '/preview/parts/stat-cards?long=1&nf=12&tile=136',
  '/preview/parts/panel-heading?long=1',
  '/preview/parts/day-heading?long=1',
  '/preview/parts/empty-state?long=1',
  '/preview/parts/tooltip?long=1&nf=12',
  '/preview/parts/business-picker?long=1&nf=12',
  '/preview/parts/chip-select?long=1&nf=12'
] as const;

for (const path of PAGES) {
  test(`1366 폭 긴 이름: ${path}에서 판 밖 넘침과 이름 잘림이 없다`, async ({ page }) => {
    await open(page, path);
    expect(await overflows(page)).toEqual([]);
  });
}

test('1366 폭 긴 이름: 사업장 고르기 두 꼴과 칩 펼침을 펼쳐도 목록 줄 이름이 잘리지 않는다', async ({
  page
}) => {
  await open(page, '/preview/parts/business-picker?long=1&nf=12');
  await page.getByRole('button', { name: /사업장 고르기, 전체 사업장/ }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(await overflows(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: /기준 사업장/ }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(await overflows(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await open(page, '/preview/parts/chip-select?long=1&nf=12');
  await page.getByRole('button', { name: /^업체:/ }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(await overflows(page)).toEqual([]);
});

test('숫자 카드: 이름표가 두 줄로 꺾인 카드가 있어도 같은 줄 카드의 숫자 기준선이 한 줄에 선다', async ({
  page
}) => {
  for (const tile of ['150', '136', 'auto'] as const) {
    await open(page, `/preview/parts/stat-cards?long=1&nf=12&tile=${tile}`);
    const bottoms = await page
      .locator('[data-slot="stat-cards"][data-layout="tiles"] .text-stat.font-extrabold')
      .evaluateAll((elements) => elements.map((element) => element.getBoundingClientRect().bottom));
    expect(bottoms.length).toBeGreaterThan(1);
    expect(withinOnePixel(bottoms)).toBe(true);
  }
  const joined = await page
    .locator('[data-slot="stat-cards"][data-layout="joined"] .text-stat.font-extrabold')
    .evaluateAll((elements) => elements.map((element) => element.getBoundingClientRect().bottom));
  expect(withinOnePixel(joined)).toBe(true);
});

test('숫자 카드: 그림이 없으면 1366에서 긴 업체 이름이 두 줄 안에 다 보인다', async ({ page }) => {
  await open(page, '/preview/parts/stat-cards?long=1&nf=12&fig=0&tile=150');
  const clipped = await page
    .locator('.text-stat-name')
    .evaluateAll(
      (elements) =>
        elements.filter((element) => element.scrollHeight > element.clientHeight + 1).length
    );
  expect(clipped).toBe(0);
});

test('숫자 카드: 읽는 중·다 읽음·빈 칸·실패의 카드 높이가 같다(흔들림 0)', async ({ page }) => {
  for (const tile of ['150', '136'] as const) {
    const heights: Record<string, number[]> = {};
    for (const state of ['loading', 'ready', 'empty', 'failed'] as const) {
      await open(page, `/preview/parts/stat-cards?nf=12&tile=${tile}&state=${state}`);
      heights[state] = await page
        .locator('[data-slot="stat-cards"]')
        .evaluateAll((elements) =>
          elements.map((element) => element.getBoundingClientRect().height)
        );
    }
    const [joined, tiles] = [0, 1].map((index) =>
      Object.values(heights).map((values) => values[index] ?? 0)
    );
    expect(withinOnePixel(joined ?? [])).toBe(true);
    expect(withinOnePixel(tiles ?? [])).toBe(true);
  }
});

test('펼침 판 폭은 찾는 동안 그대로다(찾기 칸이 손 밑에서 움직이지 않는다)', async ({ page }) => {
  const cases = [
    ['/preview/parts/chip-select?long=1&nf=12', /^업체:/, '동원'],
    ['/preview/parts/business-picker?long=1&nf=12', /사업장 고르기, 전체 사업장/, '농']
  ] as const;
  for (const [path, trigger, query] of cases) {
    await open(page, path);
    await page.getByRole('button', { name: trigger }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    const before = await dialog.evaluate((element) => element.getBoundingClientRect().width);
    await page.keyboard.type(query);
    await expect(page.getByRole('option').first()).toBeVisible();
    const after = await dialog.evaluate((element) => element.getBoundingClientRect().width);
    expect(Math.abs(after - before)).toBeLessThanOrEqual(TOLERANCE_PIXELS);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  }
});

test('키보드 초점: 칩·고르기 단추·숫자 칸 링크·판 머리 링크에 초점 고리가 그려진다', async ({
  page
}) => {
  const cases = [
    ['/preview/parts/chip-select?nf=12', page.getByRole('button', { name: /^품목:/ })],
    ['/preview/parts/business-picker?nf=12', page.getByRole('button', { name: /사업장 고르기, / })],
    [
      '/preview/parts/stat-cards?nf=12',
      page.locator('[data-slot="stat-cards"][data-layout="joined"] a').first()
    ],
    ['/preview/parts/panel-heading', page.locator('[data-slot="panel-heading"] a').first()]
  ] as const;
  for (const [path, target] of cases) {
    await open(page, path);
    await target.focus();
    const ring = await target.evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        visible: element.matches(':focus-visible'),
        style: style.outlineStyle,
        width: style.outlineWidth
      };
    });
    expect(ring.visible, path).toBe(true);
    expect(ring.style, path).not.toBe('none');
    expect(ring.width, path).not.toBe('0px');
  }
});

test('칩 펼침: Esc로 닫은 직후나 열린 채로 다른 칩을 한 번 누르면 그 칩이 바로 열린다', async ({
  page
}) => {
  // 부품 목록에서 링크로 들어오는 길(조정 세션이 누른 길)과 같게 연다.
  await open(page, '/preview/parts');
  await page.getByRole('link', { name: /칩 펼침/ }).click();
  await page.waitForURL(/\/preview\/parts\/chip-select/);
  await page.evaluate(() => document.fonts.ready.then(() => true));
  const item = page.getByRole('button', { name: /^품목:/ });
  const firms = page.getByRole('button', { name: /^업체:/ });
  const openDialog = (name: string) =>
    page.locator(`[role="dialog"][data-open][aria-label="${name}"]`);

  await item.click();
  await expect(openDialog('품목')).toBeVisible();
  await page.keyboard.press('Escape');
  await firms.click();
  await expect(openDialog('업체')).toBeVisible();

  await item.click();
  await expect(openDialog('품목')).toBeVisible();
  await expect(openDialog('업체')).toHaveCount(0);
});
