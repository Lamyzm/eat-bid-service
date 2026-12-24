/**
 * @module 책임: 홈(`/home`)을 켜 둔 동안 자료나 시각이 바뀐 자리만 움직이고, 바뀐 것이 없으면 멈춰 있는지를 실제 브라우저에서 확인한다(#1289).
 */
import { expect, test, type Page } from '@playwright/test';

import type { MyHomeV2Response } from '@eatbid/contracts/api/v2/me';

import { moreWon, watchAnswers } from './support/home/home-intake';
import {
  FIRST_ROLL,
  looksDuring,
  movementFromStart,
  movementOf,
  MOVING,
  watchShifts
} from './support/home/home-motion';
import { frame, homeReady, openHome, settled, toggle } from './support/home/home-page';

const ACCOUNT = '10-usual';
const DIGITS = 'number-flow-react';
const BIG_DIGITS = `[data-slot="tile-number"] ${DIGITS}`;
const SECOND = 1_000;
const MINUTE = 60 * SECOND;

test.use({ viewport: { width: 1366, height: 768 } });

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

/** 다음 개찰이 `left` 뒤에 있는 답이다. */
const nextOpeningIn =
  (left: number) =>
  (home: MyHomeV2Response): MyHomeV2Response => {
    const { openingDay } = home;
    if (openingDay.kind !== 'rows' || openingDay.next === null) throw new Error('다음 개찰이 없다');
    const asOf = new Date(Date.parse(openingDay.next.openedAt) - left)
      .toISOString()
      .replace('.000Z', 'Z');
    return { ...home, basis: { ...home.basis, asOf } };
  };

const oneMoreWon = moreWon(1);

/** 끝이 있는 움직임이 모두 끝날 때까지 기다린다. */
async function still(page: Page): Promise<void> {
  await expect
    .poll(() =>
      page.evaluate(
        () => document.getAnimations().filter((it) => it.playState === 'running').length
      )
    )
    .toBe(0);
}

test.describe('다음 개찰까지', () => {
  test('개찰 10분 전부터 초까지 보여 초마다 바뀌고, 칸과 둘레 글은 밀리지 않는다', async ({
    page
  }) => {
    const answers = await watchAnswers(page);
    await openHome(page, { account: ACCOUNT });
    await answers.arrive({ home: nextOpeningIn(10 * MINUTE + 2 * SECOND) });
    const clock = frame(page, 'clock');
    await expect(clock).toContainText('10분 00초');
    const seen = await looksDuring(
      page,
      {
        칸: { selector: '[data-slot="board-tile"]', read: 'box' },
        '둘레 글': { selector: '[data-tile="clock"] [data-slot="tile-title"]', read: 'box' },
        '시계 그림': { selector: '[data-tile="clock"] svg', read: 'box' }
      },
      async () => await expect(clock).toContainText('9분 57초')
    );
    expect(seen).toEqual({ 칸: 1, '둘레 글': 1, '시계 그림': 1 });
  });

  test('개찰 시각이 지나면 바늘이 다음 시각으로 돌고 지난 구슬의 색이 서서히 바뀐다', async ({
    page
  }) => {
    const answers = await watchAnswers(page);
    await openHome(page, { account: ACCOUNT });
    await answers.arrive({ home: nextOpeningIn(3 * SECOND) });
    const clock = frame(page, 'clock');
    await expect(clock).toContainText('초');
    const seen = await movementOf(
      page,
      {
        바늘: { selector: '[data-tile="clock"] [data-slot="dial-hand"]', read: 'rotate' },
        구슬: { selector: '[data-tile="clock"] [data-slot="dial-bead"]', read: 'fill' }
      },
      async () => await expect(clock).not.toContainText('초', { timeout: 6 * SECOND })
    );
    expect(seen.바늘).toBeGreaterThanOrEqual(MOVING);
    expect(seen.구슬).toBeGreaterThanOrEqual(MOVING);
  });

  test('창이 가려진 동안에는 멈춰 있다가 돌아오면 지금으로 한 번에 바뀐다', async ({ page }) => {
    const answers = await watchAnswers(page);
    await openHome(page, { account: ACCOUNT });
    await answers.arrive({ home: nextOpeningIn(9 * MINUTE + 30 * SECOND) });
    const clock = frame(page, 'clock');
    await expect(clock).toContainText('9분 2');
    const hide = (hidden: boolean) =>
      page.evaluate((isHidden) => {
        Object.defineProperty(document, 'hidden', { configurable: true, value: isHidden });
        document.dispatchEvent(new Event('visibilitychange'));
      }, hidden);
    await hide(true);
    const whenHidden = await clock.textContent();
    await page.waitForTimeout(3 * SECOND);
    expect(await clock.textContent()).toBe(whenHidden);
    await hide(false);
    await expect(clock).not.toHaveText(whenHidden ?? '');
  });
});

test('새 낙찰이 들어오면 늘어난 네모만 제 색으로 채워지고 다른 칸은 그대로다', async ({ page }) => {
  const answers = await watchAnswers(page);
  await openHome(page, { account: ACCOUNT });
  await still(page);
  const seen = await movementOf(
    page,
    {
      '늘어난 네모': { selector: '[data-tile="results"] [data-filling]', read: 'scale' },
      낙찰: { selector: `[data-tile="results"] ${BIG_DIGITS}`, read: 'digits' }
    },
    () => answers.arrive({ home: oneMoreWon })
  );
  expect(seen['늘어난 네모']).toBeGreaterThanOrEqual(MOVING);
  expect(seen.낙찰).toBeGreaterThanOrEqual(MOVING);
  await expect(page.locator('[data-tile="missed"]').locator(DIGITS)).toHaveCount(0);
  await expect(page.locator('[data-filling]')).toHaveCount(0);
});

test('줄이 다 차 네모를 모두 다시 놓을 때는 그림이 서서히 바뀌고 화면은 밀리지 않는다', async ({
  page
}) => {
  const answers = await watchAnswers(page);
  await openHome(page, { account: ACCOUNT });
  await still(page);
  const shifted = await watchShifts(page);
  const waffle = '[data-tile="results"] [data-slot="waffle"]';
  const columns = () =>
    page.locator(`${waffle} > *`).evaluateAll((dots) => {
      const [first] = dots.map((dot) => dot.getBoundingClientRect().y);
      return dots.filter((dot) => dot.getBoundingClientRect().y === first).length;
    });
  const before = await columns();
  const seen = await movementOf(page, { 그림: { selector: waffle, read: 'opacity' } }, () =>
    answers.arrive({ home: moreWon(60) })
  );
  await still(page);
  expect(await columns()).not.toBe(before);
  expect(seen.그림).toBeGreaterThanOrEqual(MOVING);
  expect(await shifted()).toBe(0);
});

test('순위가 바뀌면 두 줄이 자리를 바꾸고 나머지 줄은 그대로다', async ({ page }) => {
  const answers = await watchAnswers(page);
  await openHome(page, { account: ACCOUNT });
  await still(page);
  const lines = page.locator('[data-tile="rank"] [data-slot="rank-lines"] li');
  const [second, third] = [await lines.nth(0).innerText(), await lines.nth(1).innerText()];
  const seen = await movementOf(
    page,
    {
      '바뀐 줄': {
        selector: '[data-tile="rank"] [data-slot="rank-lines"] li:nth-child(-n + 2)',
        read: 'translate'
      }
    },
    () =>
      answers.arrive({
        ranking: (answer) => {
          const [first, was, next, ...rest] = answer.top;
          if (!first || !was || !next) throw new Error('순위 세 줄이 없다');
          const passed = { ...next, rank: was.rank, auctionCount: was.auctionCount + 1 };
          return { ...answer, top: [first, passed, { ...was, rank: next.rank }, ...rest] };
        }
      })
  );
  expect(seen['바뀐 줄']).toBeGreaterThanOrEqual(MOVING);
  const nameOf = (line: string) => line.replace(/^\d+위\s*/, '').split('\n')[0] ?? '';
  await expect(lines.nth(0)).toContainText(nameOf(third));
  await expect(lines.nth(1)).toContainText(nameOf(second));
});

test('값이 그대로인 답이 다시 오면 아무것도 움직이지 않는다', async ({ page }) => {
  const answers = await watchAnswers(page);
  await openHome(page, { account: ACCOUNT });
  await still(page);
  await page.evaluate(() => {
    const moved: string[] = [];
    Object.assign(window, { homeMoved: moved });
    const look = () => {
      for (const it of document.getAnimations()) {
        const target = it.effect instanceof KeyframeEffect ? it.effect.target : null;
        moved.push(target?.outerHTML.slice(0, 80) ?? '');
      }
      requestAnimationFrame(look);
    };
    look();
  });
  await answers.arrive();
  await page.waitForTimeout(SECOND);
  expect(
    await page.evaluate(() => (window as unknown as { homeMoved: string[] }).homeMoved)
  ).toEqual([]);
});

test('뒤로 가기로 돌아온 홈과 칸을 닫은 홈에서는 큰 숫자가 다시 구르지 않는다', async ({
  page
}) => {
  await openHome(page, { account: ACCOUNT });
  await still(page);

  await toggle(page, 'results').click();
  await homeReady(page);
  const closed = await looksDuring(page, { 숫자: FIRST_ROLL }, async () => {
    await page.keyboard.press('Escape');
    await settled(page);
  });
  expect(closed.숫자).toBe(0);

  await page.getByRole('link', { name: '결과', exact: true }).first().click();
  await page.waitForURL(/\/results/);
  const inApp = await looksDuring(
    page,
    {
      숫자: FIRST_ROLL,
      막대: { selector: '[data-tile="rank"] [data-slot="row-fill"]', read: 'translate' }
    },
    async () => {
      await page.goBack();
      await homeReady(page);
    }
  );
  expect(inApp.숫자).toBe(0);
  expect(inApp.막대).toBeLessThanOrEqual(2);
});

test('다른 문서에서 뒤로 돌아와 홈을 새로 받아도 큰 숫자와 막대가 다시 움직이지 않는다', async ({
  page
}) => {
  await openHome(page, { account: ACCOUNT });
  await page.goto('/robots.txt');
  const seen = await movementFromStart(
    page,
    {
      숫자: FIRST_ROLL,
      '시계 고리': { selector: '[data-slot="dial-fill"]', read: 'stroke-dashoffset' },
      막대: { selector: '[data-tile="rank"] [data-slot="row-fill"]', read: 'translate' }
    },
    async () => {
      await page.goBack();
      await homeReady(page);
    }
  );
  // 보이기 전(서버가 보낸 글이 숨어 있을 때)의 모습 하나와 다 선 모습 하나뿐이다.
  expect(Math.max(...Object.values(seen))).toBeLessThanOrEqual(2);

  const opened = await movementOf(
    page,
    { '펼친 숫자': { selector: '[data-expanded] [data-digit]::before', read: 'transform' } },
    () => toggle(page, 'results').click()
  );
  expect(opened['펼친 숫자']).toBeGreaterThanOrEqual(MOVING);
});

test('칸은 마우스를 올리면 살짝 떠오르고, 누르고 있으면 살짝 눌린다', async ({ page }) => {
  await openHome(page, { account: ACCOUNT });
  await still(page);
  const tile = page.locator('[data-slot="board-tile"][data-tile="results"]');
  const at = () =>
    tile.evaluate((node) => [getComputedStyle(node).translate, getComputedStyle(node).scale]);
  expect(await at()).toEqual(['none', 'none']);
  await tile.hover();
  await expect.poll(at).toEqual(['0px -3px', 'none']);
  await page.mouse.down();
  await expect.poll(at).toEqual(['0px', '0.985']);
  await page.mouse.up();
  await homeReady(page);
  await page.keyboard.press('Escape');
  await page.mouse.move(2, 2);
  await settled(page);
  await expect.poll(at).toEqual(['none', 'none']);
});
