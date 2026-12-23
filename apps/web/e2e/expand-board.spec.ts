/**
 * @module 책임: 펼침판(`shared/ui/expand-board`)을 부품 미리보기의 세 판(홈 여섯 칸·상세 다섯 칸·상태)으로 열어, 여닫기 네 가지·주소·초점·흔들림과
 * 실제 창 크기 열한 가지에서의 넘침을 확인한다(#1236). 함께 쓰는 창 크기 검사(`support/window-fit`)가 정말 잡아내는지도 여기서 본다.
 */
import { expect, test, type Page } from '@playwright/test';

import { BREAKPOINT_PX } from '../src/shared/lib/breakpoints';
import { expectWindowFit, measureWindowFit, WINDOW_SIZES } from './support/window-fit';

const HOME = '/preview/parts/expand-board';
const DETAIL = '/preview/parts/expand-board/detail';
const STATES = '/preview/parts/expand-board/states';
const LAPTOP = { width: 1366, height: 633 } as const;

const tile = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const expanded = (page: Page) => page.locator('[data-expanded]');

/** 칸이 자리를 다 잡을 때까지 기다린다. 칸 움직임은 CSS가 아니라 Motion이 그리므로 네모가 몇 장 동안 그대로인지로 안다. */
async function settled(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const STILL_FRAMES = 6;
        let last = '';
        let still = 0;
        const look = () => {
          const now = [...document.querySelectorAll('[data-slot="board-tile"]')]
            .map((element) => Object.values(element.getBoundingClientRect().toJSON()).join())
            .join('|');
          still = now === last ? still + 1 : 0;
          last = now;
          if (still >= STILL_FRAMES) resolve();
          else requestAnimationFrame(look);
        };
        look();
      })
  );
}

async function openBoard(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await expect(page.locator('[data-slot="board-tile"]').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => true));
  await settled(page);
}

/** 이 뒤로 생긴 흔들림을 모은다. 사용자가 누른 직후의 것(`hadRecentInput`)은 CLS 정의대로 뺀다. */
async function watchShifts(page: Page): Promise<() => Promise<number>> {
  await page.evaluate(() => {
    const seen = { value: 0 };
    Object.assign(window, { boardShift: seen });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as (PerformanceEntry & {
        value: number;
        hadRecentInput: boolean;
      })[])
        if (!entry.hadRecentInput) seen.value += entry.value;
    }).observe({ type: 'layout-shift' });
  });
  return () =>
    page.evaluate(() => (window as unknown as { boardShift: { value: number } }).boardShift.value);
}

const documentHeight = (page: Page) => page.evaluate(() => document.documentElement.scrollHeight);

test.use({ viewport: LAPTOP });

test.describe('여닫기', () => {
  test('칸을 누르면 펼쳐지고 ✕·Esc·바깥 누르기·뒤로 가기로 닫히며, 문서 높이와 흔들림은 그대로다', async ({
    page
  }) => {
    await openBoard(page, HOME);
    const height = await documentHeight(page);
    const shifts = await watchShifts(page);
    const ways: readonly (readonly [string, () => Promise<unknown>])[] = [
      ['✕', () => tile(page, '이번 달 낙찰').click()],
      ['Esc', () => page.keyboard.press('Escape')],
      ['바깥', () => page.mouse.click(5, 300)],
      ['뒤로 가기', () => page.goBack()]
    ];
    for (const [way, close] of ways) {
      await tile(page, '이번 달 낙찰').click();
      await expect(tile(page, '이번 달 낙찰'), way).toHaveAttribute('aria-expanded', 'true');
      await expect(page).toHaveURL(/\?open=results$/);
      await settled(page);
      expect(await documentHeight(page), way).toBe(height);
      await close();
      await expect(tile(page, '이번 달 낙찰'), way).toHaveAttribute('aria-expanded', 'false');
      await expect(page).toHaveURL(new RegExp(`${HOME}$`));
      await settled(page);
      await expect(tile(page, '이번 달 낙찰'), way).toBeFocused();
      expect(await documentHeight(page), way).toBe(height);
    }
    expect(await shifts()).toBe(0);
  });

  test('열린 채 옆 칸을 누르면 그 칸으로 바뀌고, 뒤로 가기 한 번으로 닫힌 판에 돌아온다', async ({
    page
  }) => {
    await openBoard(page, HOME);
    await tile(page, '이번 달 낙찰').click();
    await settled(page);
    await tile(page, '오늘 전국 개찰').click();
    await expect(page).toHaveURL(/\?open=map$/);
    await expect(expanded(page)).toHaveCount(1);
    await page.goBack();
    await expect(expanded(page)).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`${HOME}$`));
  });

  test('쉬지 않고 여러 칸을 눌러도 마지막에 누른 칸 하나만 열려 있고 닫힌다', async ({ page }) => {
    await openBoard(page, HOME);
    const names = ['다음 개찰까지', '이번 달 낙찰', '오늘 전국 개찰', '낙찰 1위 업체'];
    for (let round = 0; round < 3; round += 1)
      for (const name of names) await tile(page, name).click({ force: true });
    await expect(tile(page, '낙찰 1위 업체')).toHaveAttribute('aria-expanded', 'true');
    await expect(page).toHaveURL(/\?open=rank$/);
    await expect(expanded(page)).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(expanded(page)).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`${HOME}$`));
  });

  test('링크와 새로고침으로 같은 칸이 다시 열리고, 모르는 칸 이름이면 닫힌 판이 선다', async ({
    page
  }) => {
    await openBoard(page, `${HOME}?open=results`);
    await expect(tile(page, '이번 달 낙찰')).toHaveAttribute('aria-expanded', 'true');
    await page.reload();
    await expect(tile(page, '이번 달 낙찰')).toHaveAttribute('aria-expanded', 'true');
    await openBoard(page, `${HOME}?open=nope`);
    await expect(expanded(page)).toHaveCount(0);
    await expectWindowFit(page, '모르는 칸 이름');
  });

  test('키보드로 칸을 옮겨 열면 다음 Tab이 펼친 내용으로 들어가고, 안에서 Esc를 누르면 그 칸으로 돌아온다', async ({
    page
  }) => {
    await openBoard(page, HOME);
    await tile(page, '다음 개찰까지').focus();
    await page.keyboard.press('Tab');
    await expect(tile(page, '이번 달 낙찰')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: '날짜별 내 결과' })).toBeVisible();
    await expect(tile(page, '이번 달 낙찰')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.locator('[data-expanded] [data-slot="tile-full"] :focus')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(tile(page, '이번 달 낙찰')).toBeFocused();
  });
});

test('펼친 내용은 처음 화면에 실리지 않고, 칸에 손이 갈 때 받는다', async ({ page }) => {
  const scripts: string[] = [];
  page.on('request', (request) => {
    if (request.resourceType() === 'script') scripts.push(request.url());
  });
  await openBoard(page, DETAIL);
  await page.waitForLoadState('networkidle');
  await expect(page.getByRole('heading', { name: '낙찰률 구간' })).toHaveCount(0);
  const first = scripts.length;
  await tile(page, '경남 육류 낙찰률').click();
  await expect(page.getByRole('heading', { name: '낙찰률 구간' })).toBeVisible();
  expect(scripts.length).toBeGreaterThan(first);
});

test.describe('늦음과 실패', () => {
  test('한 칸의 기본 내용이 늦거나 실패해도 다른 칸은 열린다', async ({ page }) => {
    await openBoard(page, STATES);
    await expect(tile(page, '불러오지 못한 칸')).toBeVisible();
    await expect(
      page.locator('[data-tile="failed-face"]').getByRole('button', { name: '다시 시도' })
    ).toBeVisible();
    await tile(page, '이번 달 낙찰').click();
    await expect(tile(page, '이번 달 낙찰')).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByRole('heading', { name: '낙찰', exact: true })).toBeVisible();
  });

  test('펼친 내용을 받지 못하면 그 칸이 실패를 말하고, 다시 시도하면 내용이 온다', async ({
    page
  }) => {
    await openBoard(page, STATES);
    await tile(page, '펼친 내용을 받지 못한 칸').click();
    const failure = expanded(page).getByRole('alert');
    await expect(failure).toBeVisible();
    await expect(expanded(page).getByRole('heading', { name: '공고' })).toHaveCount(0);
    await failure.getByRole('button', { name: '다시 시도' }).click();
    await expect(expanded(page).getByRole('heading', { name: '공고' })).toBeVisible();
  });

  test('펼친 내용이 늦는 동안 뼈대가 자리를 지키고 판 높이는 그대로다', async ({ page }) => {
    await openBoard(page, STATES);
    const height = await documentHeight(page);
    await tile(page, '늦게 펼쳐지는 칸').click();
    await settled(page);
    await expect(expanded(page).locator('[data-slot="tile-sheet"]')).toBeVisible();
    await expect(expanded(page).getByRole('heading', { name: '공고' })).toHaveCount(0);
    expect(await documentHeight(page)).toBe(height);
    await expect(expanded(page).getByRole('heading', { name: '공고' })).toBeVisible();
    expect(await documentHeight(page)).toBe(height);
  });
});

test.describe('창 크기', () => {
  for (const [board, path] of [
    ['홈', HOME],
    ['상세', DETAIL]
  ] as const) {
    test(`${board} 판은 창 열한 가지에서 닫힌 모습과 모든 칸의 펼친 모습에 넘침·겹침·잘림이 없다`, async ({
      page
    }) => {
      test.slow();
      await openBoard(page, path);
      const names = await page
        .locator('[data-slot="tile-toggle"]')
        .evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label') ?? ''));
      for (const size of WINDOW_SIZES) {
        const where = `${size.width}×${size.height} ${board}`;
        await page.setViewportSize(size);
        await settled(page);
        await expectWindowFit(page, where);
        // 휴대폰·좁은 창은 두 칸 폭 목록이라 아래로 내려 본다. 큰 창은 판 전체가 창 하나에 들어간다.
        if (size.width >= BREAKPOINT_PX.lg) {
          const bottom = await page
            .locator('[data-slot="expand-board"]')
            .evaluate((element) => element.getBoundingClientRect().bottom);
          expect(bottom, `${where} 판의 아래 끝`).toBeLessThanOrEqual(size.height);
        }
        for (const name of names) {
          await tile(page, name).click();
          await expect(expanded(page).locator('[data-slot="tile-sheet"] h3')).not.toBeEmpty();
          await settled(page);
          await expectWindowFit(page, `${where} · ${name}`);
          // 휴대폰에서는 펼친 칸이 화면을 다 덮어 옆 칸을 바로 누를 수 없다.
          if (size.width < BREAKPOINT_PX.lg) await page.keyboard.press('Escape');
        }
        if (size.width >= BREAKPOINT_PX.lg) await page.keyboard.press('Escape');
        await expect(expanded(page)).toHaveCount(0);
        await settled(page);
      }
    });
  }
});

const box = (inner: string) =>
  `<body style="margin:0;font:16px sans-serif"><section data-slot="board-tile" style="width:300px;height:200px;position:relative">${inner}</section></body>`;

test.describe('창 크기 검사 함수', () => {
  const CLEAN = { overflowX: 0, overlaps: [], cuts: [], small: [] };

  test('문제가 없는 화면과 말줄임한 글은 지나간다', async ({ page }) => {
    await page.setContent(
      box(
        '<p>이번 달 낙찰</p><p style="width:80px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis">아주 긴 업체 이름입니다</p>'
      )
    );
    expect(await measureWindowFit(page)).toEqual(CLEAN);
  });

  test('가로 넘침·겹친 글·잘린 글·작은 글자를 저마다 잡아낸다', async ({ page }) => {
    await page.setContent(box('<div style="width:3000px">넓은 줄</div>'));
    expect((await measureWindowFit(page)).overflowX).toBeGreaterThan(0);

    await page.setContent(
      box(
        '<span style="position:absolute;top:0">낙찰 건수</span><b style="position:absolute;top:4px">42건</b>'
      )
    );
    expect((await measureWindowFit(page)).overlaps).toEqual(['낙찰 건수 ✕ 42건']);

    await page.setContent(
      box('<p style="width:60px;overflow:hidden;white-space:nowrap">잘려서 안 보이는 글</p>')
    );
    expect((await measureWindowFit(page)).cuts).toEqual(['잘려서 안 보이는 글']);

    await page.setContent(
      box(
        '<div style="height:30px;overflow:hidden;line-height:20px">첫 줄<br />반만 보이는 줄</div>'
      )
    );
    expect((await measureWindowFit(page)).cuts).toEqual(['반만 보이는 줄']);

    await page.setContent(
      box(
        '<small style="font-size:11px">작은 글</small><svg viewBox="0 0 100 100" width="50" height="50"><text y="50" font-size="16">절반</text></svg>'
      )
    );
    expect((await measureWindowFit(page)).small).toEqual(['11.0px 작은 글', '8.0px 절반']);
  });
});
