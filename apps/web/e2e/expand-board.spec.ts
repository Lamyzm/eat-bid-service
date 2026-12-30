/**
 * @module 책임: 펼침판(`shared/ui/expand-board`)을 부품 미리보기의 세 판(홈 여섯 칸·상세 다섯 칸·상태)으로 열어, 여닫기 네 가지·주소·초점·흔들림과
 * 실제 창 크기 열한 가지에서의 넘침을 확인한다(#1236). 함께 쓰는 창 크기 검사(`support/window-fit`)가 정말 잡아내는지도 여기서 본다.
 */
import { expect, test, type Page } from '@playwright/test';

import { BREAKPOINT_PX } from '../src/shared/lib/breakpoints';
import { hydrated } from './support/hydrated';
import { expectWindowFit, measureWindowFit, WINDOW_SIZES } from './support/window-fit';

const HOME = '/preview/parts/expand-board';
const DETAIL = '/preview/parts/expand-board/detail';
const STATES = '/preview/parts/expand-board/states';
const LAPTOP = { width: 1366, height: 633 } as const;

/** 칸 안의 링크가 넣을 공고로 간다. 개발 서버가 그 화면을 처음 컴파일하는 시간이 주소를 기다리는 시간에 섞이지 않게 먼저 한 번 연다. */
test.beforeAll(async ({ request }) => {
  await expect(await request.get('/work')).toBeOK();
});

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

/** 누를 수 있을 때까지 기다린다. 글쇠 듣기는 hydration 뒤에 붙으므로, 그 전에 친 Esc는 아무도 듣지 않는다. */
async function boardReady(page: Page): Promise<void> {
  const toggle = page.locator('[data-slot="tile-toggle"]').first();
  await expect(toggle).toBeVisible();
  await hydrated(toggle);
  await page.evaluate(() => document.fonts.ready.then(() => true));
  await settled(page);
}

async function openBoard(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await boardReady(page);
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
    // 마우스로 누르면 자리를 잰 뒤 누르기까지 칸이 움직여, 누름이 옆 칸이나 칸 사이의 빈 바탕에 떨어지기도 한다. 빈 바탕을 누르면 판이 닫힌다(#1381).
    // 글쇠는 칸이 움직이는 중에도 초점이 있는 단추로 들어간다.
    for (let round = 0; round < 3; round += 1)
      for (const name of names) await tile(page, name).press('Enter');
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

  test('새로고침하거나 다른 화면에 다녀온 뒤에 닫아도 뒤로 가기 한 번이면 앞 화면으로 돌아간다', async ({
    page
  }) => {
    await openBoard(page, DETAIL);
    await openBoard(page, HOME);
    await tile(page, '이번 달 낙찰').click();
    await expect(page).toHaveURL(/\?open=results$/);
    await page.reload();
    await boardReady(page);
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(new RegExp(`${HOME}$`));

    await page.goForward();
    await expect(tile(page, '이번 달 낙찰')).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(new RegExp(`${HOME}$`));
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`${DETAIL}$`));
  });

  test('여닫고 나면 떠오르는 움직임이 하나도 남지 않는다', async ({ page }) => {
    await openBoard(page, HOME);
    await page.evaluate(() => {
      const seen = { started: 0 };
      Object.assign(window, { appearances: seen });
      document.addEventListener('animationstart', ({ animationName }) => {
        if (animationName === 'tile-appear') seen.started += 1;
      });
    });
    // 끝난 뒤에도 쥐고 있으면 그 자리가 따로 떼어 그린 층으로 남고, 드물게 투명한 채 굳어 펼친 칸이 비어 보인다.
    const appearances = () =>
      page.evaluate(() => ({
        hasStarted:
          (window as unknown as { appearances: { started: number } }).appearances.started > 0,
        left: document
          .getAnimations()
          .filter(
            (motion) => motion instanceof CSSAnimation && motion.animationName === 'tile-appear'
          ).length
      }));
    await tile(page, '이번 달 낙찰').click();
    await expect.poll(appearances).toEqual({ hasStarted: true, left: 0 });
    await page.keyboard.press('Escape');
    await expect(expanded(page)).toHaveCount(0);
    await settled(page);
    await expect.poll(appearances).toEqual({ hasStarted: true, left: 0 });
  });

  test('여닫는 동안 옆 칸의 숫자는 사라지지 않고 자리만 옮긴다', async ({ page }) => {
    await openBoard(page, HOME);
    for (const act of ['연다', '닫는다'])
      expect(
        await page.evaluate(async () => {
          const button = document.querySelector<HTMLElement>('[data-tile="map"] button');
          button?.click();
          let faintest = 1;
          for (let frame = 0; frame < 30; frame += 1) {
            await new Promise(requestAnimationFrame);
            for (const number of document.querySelectorAll('[data-slot="tile-number"]')) {
              if (number.closest('[data-tile="map"], [data-aside-only]') !== null) continue;
              let shown = 1;
              for (let node: Element | null = number; node !== null; node = node.parentElement)
                shown *= Number(getComputedStyle(node).opacity);
              faintest = Math.min(faintest, shown);
            }
          }
          return faintest;
        }),
        act
      ).toBe(1);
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

test.describe('펼칠 수 없는 칸과 칸 안의 단추', () => {
  const frame = (page: Page, id: string) => page.locator(`[data-tile="${id}"]`);

  test('펼쳐 볼 것이 없는 칸은 + 단추가 없고, 눌러도 주소로 열어도 커지지 않는다', async ({
    page
  }) => {
    await openBoard(page, `${STATES}?open=no-value`);
    await expect(expanded(page)).toHaveCount(0);
    await openBoard(page, STATES);
    for (const id of ['start', 'no-value']) {
      await expect(
        frame(page, id).locator('[data-slot="tile-toggle"], [data-slot="tile-mark"]')
      ).toHaveCount(0);
      await frame(page, id).click({ position: { x: 20, y: 20 } });
      await expect(expanded(page)).toHaveCount(0);
      await expect(page).toHaveURL(new RegExp(`${STATES}$`));
    }
  });

  test('칸 안의 입력칸에 적고 Enter를 치면 그 칸의 일만 하고 판은 그대로다', async ({ page }) => {
    await openBoard(page, STATES);
    const number = page.getByRole('textbox', { name: '사업자등록번호' });
    await number.click();
    await expect(number).toBeFocused();
    await page.keyboard.type('1234567890');
    const before = await number.boundingBox();
    await page.keyboard.press('Enter');
    await expect(frame(page, 'start').getByText('미리 보기라')).toBeVisible();
    // 알림이 뒤늦게 끼어들어 적던 입력칸을 밀면 안 된다.
    expect(await number.boundingBox()).toEqual(before);
    // 번호를 고치면 앞서 보낸 번호의 알림은 사라진다.
    await number.fill('12345');
    await expect(frame(page, 'start').getByText('미리 보기라')).toHaveCount(0);
    await expect(expanded(page)).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`${STATES}$`));
  });

  test('칸 안의 입력칸에 틀린 번호를 적으면 오류 글이 칸 글자색으로 서고, 적던 자리는 밀리지 않는다', async ({
    page
  }) => {
    await openBoard(page, STATES);
    const number = page.getByRole('textbox', { name: '사업자등록번호' });
    await number.fill('123');
    const before = await number.boundingBox();
    await number.press('Enter');
    await expect(number).toHaveAccessibleDescription(/사업자등록번호를 확인해/);
    await expect(number).toHaveAttribute('aria-invalid', 'true');
    expect(await number.boundingBox()).toEqual(before);
    const ink = await frame(page, 'start').evaluate((element) => getComputedStyle(element).color);
    await expect(frame(page, 'start').locator('[data-slot="field-error"]')).toHaveCSS('color', ink);
  });

  test('펼칠 수 있는 칸 안의 단추는 누르거나 Tab과 Enter로 제 일만 하고, 그 옆 빈 곳을 누르면 칸이 펼쳐진다', async ({
    page
  }) => {
    const action = page.getByRole('link', { name: '넣을 공고 보기' });
    await openBoard(page, STATES);
    await action.click();
    await expect(page).toHaveURL(/\/work$/);

    await openBoard(page, STATES);
    await tile(page, '이번 달 낙찰').focus();
    await page.keyboard.press('Tab');
    await expect(action).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/work$/);

    await openBoard(page, STATES);
    const beside = await action.boundingBox();
    await page.mouse.click((beside?.x ?? 0) + (beside?.width ?? 0) + 24, (beside?.y ?? 0) + 8);
    await expect(tile(page, '이번 달 낙찰')).toHaveAttribute('aria-expanded', 'true');
  });

  test('다른 칸이 열려 옆으로 비키면 제목만 남고, 그 칸을 누르면 판이 닫혀 입력칸이 돌아온다', async ({
    page
  }) => {
    await openBoard(page, STATES);
    await tile(page, '이번 달 낙찰').click();
    await settled(page);
    await expect(page.getByRole('textbox', { name: '사업자등록번호' })).toBeHidden();
    await expect(frame(page, 'start').getByRole('heading', { name: '내 사업장' })).toBeVisible();
    await frame(page, 'start').click();
    await expect(expanded(page)).toHaveCount(0);
    await expect(page.getByRole('textbox', { name: '사업자등록번호' })).toBeVisible();
  });

  test('칸을 두 번 누르면 둘째 누름이 비켜난 펼칠 수 없는 칸에 떨어져도 방금 연 칸은 그대로 열려 있다', async ({
    page
  }) => {
    await openBoard(page, STATES);
    const box = await tile(page, '이번 달 낙찰').boundingBox();
    if (box === null) throw new Error('이번 달 낙찰 칸이 보이지 않는다');
    for (const gap of [90, 160, 250, 350]) {
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down({ clickCount: 1 });
      await page.mouse.up({ clickCount: 1 });
      await page.waitForTimeout(gap);
      await page.mouse.down({ clickCount: 2 });
      await page.mouse.up({ clickCount: 2 });
      await settled(page);
      await expect(tile(page, '이번 달 낙찰'), `${gap}ms`).toHaveAttribute('aria-expanded', 'true');
      await page.keyboard.press('Escape');
      await expect(expanded(page)).toHaveCount(0);
      await settled(page);
    }
  });

  test('누를 수 있는 것은 모두 손 모양 커서이고, 펼칠 수 없는 칸의 바탕은 아니다', async ({
    page
  }) => {
    const cursors = () =>
      page
        .locator('[data-slot="expand-board"]')
        .locator('button, a')
        .evaluateAll((all) => [...new Set(all.map((element) => getComputedStyle(element).cursor))]);
    await openBoard(page, STATES);
    await expect(
      frame(page, 'failed-face').getByRole('button', { name: '다시 시도' })
    ).toBeVisible();
    expect(await cursors()).toEqual(['pointer']);
    await expect(frame(page, 'no-value')).toHaveCSS('cursor', 'auto');
    await tile(page, '이번 달 낙찰').click();
    await settled(page);
    expect(await cursors()).toEqual(['pointer']);
  });

  test('상태 판도 창 열한 가지에서 닫힌 모습과 비킨 모습에 넘침·겹침·잘림이 없다', async ({
    page
  }) => {
    test.slow();
    await openBoard(page, STATES);
    for (const size of WINDOW_SIZES) {
      await page.setViewportSize(size);
      await settled(page);
      await expectWindowFit(page, `${size.width}×${size.height} 상태`);
      await tile(page, '이번 달 낙찰').click();
      await settled(page);
      await expectWindowFit(page, `${size.width}×${size.height} 상태 · 비킨 칸`);
      await page.keyboard.press('Escape');
      await expect(expanded(page)).toHaveCount(0);
      await settled(page);
    }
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
    await expect(tile(page, '놓쳤지만 eatbid면 낙찰')).toBeVisible();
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
    // 흰 자료 판이 없으므로 `✕`는 칸 색 위에 선다. 동그라미가 불투명해야 파란 칸에서도 `✕`가 보인다.
    const close = expanded(page).locator('[data-slot="tile-mark"]');
    await expect(close).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await failure.getByRole('button', { name: '다시 시도' }).click();
    await expect(expanded(page).getByRole('heading', { name: '공고' })).toBeVisible();
    await expect(close).not.toHaveCSS('background-color', 'rgb(255, 255, 255)');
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

  for (const viewport of [LAPTOP, { width: 390, height: 664 }]) {
    test(`자료 판이 넓은 칸도 받는 동안의 뼈대와 받은 내용의 자리가 같다(폭 ${viewport.width})`, async ({
      page
    }) => {
      await page.setViewportSize(viewport);
      await openBoard(page, DETAIL);
      await page.waitForLoadState('networkidle');
      const arrival = Promise.withResolvers<void>();
      await page.route('**/*.js*', async (route) => {
        await arrival.promise;
        await route.continue();
      });
      const skeleton = expanded(page).locator('[data-slot="full-skeleton"]');
      const sheet = expanded(page).locator('[data-slot="tile-sheet"]');
      await tile(page, '이 학교 지난 낙찰').click();
      await settled(page);
      await expect(skeleton).toHaveCount(1);
      const waiting = await sheet.boundingBox();
      arrival.resolve();
      await expect(skeleton).toHaveCount(0);
      expect(waiting).not.toBeNull();
      expect(await sheet.boundingBox()).toEqual(waiting);
    });
  }
});

test.describe('휴대폰', () => {
  test('펼친 칸이 화면을 덮은 동안 Tab은 그 칸 안에만 머물고, 닫으면 다시 밖으로 나간다', async ({
    page
  }) => {
    await page.setViewportSize({ width: 390, height: 664 });
    await openBoard(page, HOME);
    await tile(page, '낙찰 1위 업체').click();
    await expect(expanded(page).getByRole('heading', { level: 3 })).toBeVisible();
    // 개발 서버에만 있는 조회 도구(TanStack Query)는 늦게 붙어 막히지 않을 수 있다. 제품에는 없으므로 세지 않는다.
    const behind = () =>
      page.evaluate(() => {
        const focused = document.activeElement;
        if (focused === null || focused === document.body) return null;
        if (focused.closest('[data-expanded], .tsqd-parent-container') !== null) return null;
        return focused.outerHTML.slice(0, 120);
      });
    for (let press = 0; press < 6; press += 1) {
      await page.keyboard.press('Tab');
      expect(await behind(), `Tab ${press + 1}번`).toBeNull();
    }
    await tile(page, '낙찰 1위 업체').click();
    await expect(expanded(page)).toHaveCount(0);
    await expect(page.locator('[inert]')).toHaveCount(0);
  });

  test('반 폭 칸이 실패해도 다시 시도 단추가 칸 안에 다 보인다', async ({ page }) => {
    for (const width of [390, 360]) {
      await page.setViewportSize({ width, height: 664 });
      await openBoard(page, STATES);
      const failed = page.locator('[data-tile="failed-face"]');
      const retry = failed.getByRole('button', { name: '다시 시도' });
      await expect(retry).toBeVisible();
      const [tileBox, retryBox] = [await failed.boundingBox(), await retry.boundingBox()];
      expect(
        (tileBox?.y ?? 0) + (tileBox?.height ?? 0) - (retryBox?.y ?? 0) - (retryBox?.height ?? 0),
        `${width} 폭에서 단추 아래 남은 자리`
      ).toBeGreaterThanOrEqual(8);
    }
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
  const CLEAN = { overflowX: 0, overlaps: [], cuts: [], small: [], splits: [] };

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

    // 말줄임으로 통째로 숨은 줄은 바깥 칸의 끝에 걸쳐도 잘림이 아니다.
    await page.setContent(
      box(
        '<div style="height:50px;overflow:hidden"><p style="display:-webkit-box;margin:0;width:160px;line-height:20px;overflow:hidden;-webkit-box-orient:vertical;-webkit-line-clamp:1">한 줄만 보이고 나머지 두 줄은 말줄임으로 숨은 아주 긴 안내 글입니다</p></div>'
      )
    );
    expect((await measureWindowFit(page)).cuts).toEqual([]);

    // 글이 다 보여도 단추나 입력칸의 네모가 칸 밖으로 나가면 잘림이다. 스크롤 자리 안의 것은 내려서 볼 수 있다.
    const frame = (overflow: string, inner: string) =>
      box(`<div style="width:200px;height:60px;overflow:${overflow}">${inner}</div>`);
    await page.setContent(
      frame('hidden', '<button style="height:80px;padding:0 0 60px">아래가 잘린 단추</button>')
    );
    expect((await measureWindowFit(page)).cuts).toEqual(['아래가 잘린 단추']);
    await page.setContent(
      frame('hidden', '<button style="margin-top:100px">칸 밖의 단추</button>')
    );
    expect((await measureWindowFit(page)).cuts).toEqual(['칸 밖의 단추']);
    await page.setContent(frame('hidden', '<input style="width:300px" placeholder="번호" />'));
    expect((await measureWindowFit(page)).cuts).toEqual(['번호']);
    await page.setContent(frame('auto', '<button style="margin-top:100px">아래의 단추</button>'));
    expect((await measureWindowFit(page)).cuts).toEqual([]);

    await page.setContent(
      box(
        '<small style="font-size:11px">작은 글</small><svg viewBox="0 0 100 100" width="50" height="50"><text y="50" font-size="16">절반</text></svg>'
      )
    );
    expect((await measureWindowFit(page)).small).toEqual(['11.0px 작은 글', '8.0px 절반']);
  });

  test('자릿수 사이나 숫자와 단위 사이에서 줄이 바뀐 글을 잡아내고, 숫자 앞뒤에서 바뀐 줄은 지나간다', async ({
    page
  }) => {
    const inWidth = (width: number, inner: string) =>
      box(`<p style="width:${width}px;margin:0;overflow-wrap:anywhere">${inner}</p>`);
    await page.setContent(inWidth(44, '1,234,567원'));
    expect((await measureWindowFit(page)).splits).toEqual(['1,234,567원']);
    const amount = '<b>12,34</b><!-- --><small style="font-size:14px">건</small>';
    await page.setContent(inWidth(44, amount));
    expect((await measureWindowFit(page)).splits).toEqual(['12,34건']);
    for (const oneLine of [amount, '3<b>.</b>5%']) {
      await page.setContent(inWidth(120, oneLine));
      expect(await measureWindowFit(page)).toEqual(CLEAN);
    }
    await page.setContent(inWidth(44, '낙찰 12건 개찰 34건'));
    expect(await measureWindowFit(page)).toEqual(CLEAN);
  });
});
