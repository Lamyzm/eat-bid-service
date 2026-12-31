/**
 * @module 책임: 홈(`/home`)을 켜 둔 동안 자료나 시각이 바뀐 자리만 움직이고, 바뀐 것이 없으면 멈춰 있는지를 실제 브라우저에서 확인한다(#1289).
 */
import { expect, test, type Page } from '@playwright/test';

import type { MyWinnerRankingV1Response } from '@eatbid/contracts/api/v1/me';

import { moreWon, stopRewriting, watchAnswers } from './support/home/home-intake';
import {
  FIRST_ROLL,
  looksDuring,
  movementFromStart,
  movementOf,
  MOVING,
  slowly,
  still,
  watchShifts
} from './support/home/home-motion';
import {
  homeReady,
  openHome,
  pressTile,
  settled,
  TILE_CORNER,
  toggle
} from './support/home/home-page';

const ACCOUNT = '10-usual';
const DIGITS = 'number-flow-react';
const SECOND = 1_000;
const BIG_DIGITS = `[data-slot="tile-number"] ${DIGITS}`;
const LINES = '[data-tile="rank"] [data-slot="home-rank-lines"]';
/** 결과 화면의 숫자도 같은 방식으로 구르므로 홈의 판 안에서만 본다. */
const HOME_ROLL = {
  ...FIRST_ROLL,
  selector: `[data-slot="expand-board"]:has([data-tile="rank"]) ${FIRST_ROLL.selector}`
};

test.use({ viewport: { width: 1366, height: 768 } });

test.afterEach(stopRewriting);

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

/** `rank`위와 바로 아래 업체가 자리를 바꾼 순위다. */
const passedAt =
  (rank: number) =>
  (answer: MyWinnerRankingV1Response): MyWinnerRankingV1Response => {
    const [was, next] = answer.top.slice(rank - 1, rank + 1);
    if (!was || !next) throw new Error(`${rank}위와 그 아래가 없다`);
    const passed = { ...next, rank: was.rank, auctionCount: was.auctionCount + 1 };
    const pair = [passed, { ...was, rank: next.rank }];
    return { ...answer, top: answer.top.toSpliced(rank - 1, 2, ...pair) };
  };

const DAY_BARS = '[data-tile="results"] [data-slot="day-bars"] [data-slot="column-fill"]';

test('새 낙찰이 들어오면 그날의 막대와 낙찰 수만 이어 바뀌고 다른 칸은 그대로다', async ({
  page
}) => {
  const answers = await watchAnswers(page);
  await openHome(page, { account: ACCOUNT });
  await still(page);
  const lastDay = page.locator('[data-slot="day-bars"] > li').last();
  // 낙찰이 없던 날에는 막대 위에 수를 쓰지 않는다.
  const [wonText = '0'] = await lastDay.locator('[data-slot="day-count"]').allTextContents();
  const seen = await movementOf(
    page,
    {
      막대: { selector: DAY_BARS, read: 'translate' },
      낙찰: { selector: `[data-tile="results"] ${BIG_DIGITS}`, read: 'digits' }
    },
    () => answers.arrive({ home: moreWon(1) })
  );
  expect(seen.막대).toBeGreaterThanOrEqual(MOVING);
  expect(seen.낙찰).toBeGreaterThanOrEqual(MOVING);
  await expect(lastDay.locator('[data-slot="day-count"]')).toHaveText(String(Number(wonText) + 1));
  await expect(page.locator('[data-tile="missed"]').locator(DIGITS)).toHaveCount(0);
});

test('하루에 낙찰이 몰려 가장 높은 날이 바뀌면 나머지 막대가 이어 줄고 화면은 밀리지 않는다', async ({
  page
}) => {
  const answers = await watchAnswers(page);
  await openHome(page, { account: ACCOUNT });
  await still(page);
  const shifted = await watchShifts(page);
  const others = page.locator('[data-slot="day-bars"] > li:not(:last-child)');
  const heights = () =>
    others
      .locator('[data-slot="column-fill"]')
      .evaluateAll((bars) => bars.map((bar) => getComputedStyle(bar).translate));
  const before = await heights();
  const seen = await movementOf(page, { 막대: { selector: DAY_BARS, read: 'translate' } }, () =>
    answers.arrive({ home: moreWon(60) })
  );
  await still(page);
  expect(await heights()).not.toEqual(before);
  expect(seen.막대).toBeGreaterThanOrEqual(MOVING);
  expect(await shifted()).toBe(0);
});

test('순위가 바뀌면 두 줄이 자리를 바꾸고 나머지 줄은 그대로다', async ({ page }) => {
  const answers = await watchAnswers(page);
  await openHome(page, { account: ACCOUNT });
  await still(page);
  const lines = page.locator(`${LINES} > li`);
  const [second, third] = [await lines.nth(0).innerText(), await lines.nth(1).innerText()];
  const seen = await movementOf(
    page,
    {
      '바뀐 줄': {
        selector:
          '[data-tile="rank"] [data-slot="home-rank-lines"] > li:nth-child(-n + 2) > :last-child',
        read: 'translate'
      }
    },
    () => answers.arrive({ ranking: passedAt(2) })
  );
  expect(seen['바뀐 줄']).toBeGreaterThanOrEqual(MOVING);
  const nameOf = (line: string) => line.replace(/^\d+위\s*/, '').split('\n')[0] ?? '';
  await expect(lines.nth(0)).toContainText(nameOf(third));
  await expect(lines.nth(1)).toContainText(nameOf(second));
});

for (const [which, ranksOf] of [
  ['보이는 두 줄이 엇갈려도', () => [2]],
  ['맨 아래 줄이 보이지 않던 업체에 밀려나도', (shownLines: number) => [shownLines + 1]],
  ['옮기는 도중에 순위가 또 바뀌어도', () => [2, 3]]
] as const)
  test(`순위가 바뀌는 동안 ${which} 빈 줄이 보이지 않는다`, async ({ page }) => {
    const answers = await watchAnswers(page);
    await openHome(page, { account: ACCOUNT });
    await still(page);
    const shownLines = await page
      .locator(`${LINES} > li:not([data-pinned])`)
      .filter({ visible: true })
      .count();
    const covered = await watchCover(page);
    await slowly(page, async () => {
      const ranks = ranksOf(shownLines);
      for (const [index, rank] of ranks.entries()) {
        // 목록은 2위부터다. 순위는 홈보다 늦게 읽으므로 바뀐 것을 보고 나서 다음으로 간다.
        const line = page
          .locator(`${LINES} > li`)
          .nth(rank - 2)
          .locator('> :last-child');
        const before = (await line.textContent()) ?? '';
        const passes = ranks.slice(0, index + 1).map(passedAt);
        await answers.arrive({
          ranking: (answer) => passes.reduce((passed, pass) => pass(passed), answer)
        });
        await expect(line).not.toHaveText(before);
      }
      await still(page);
    });
    const { least, movingFrames } = await covered();
    expect(movingFrames).toBeGreaterThanOrEqual(MOVING);
    expect(least).toBeGreaterThan(0.95);
    await expect(page.locator(`${LINES} li li`)).toHaveCount(0);
  });

/** 지금부터 프레임마다 순위 줄의 자리가 얼마나 덮여 있는지 재 가장 비었던 때의 몫을 준다. 비친 줄은 비친 만큼만 덮은 것으로 센다. */
async function watchCover(page: Page) {
  await page.evaluate((lines) => {
    const seen = { least: 1, movingFrames: 0 };
    Object.assign(window, { homeCover: seen });
    const look = () => {
      const rows = [...document.querySelectorAll(`${lines} > li`)].filter(
        (row) => row.getBoundingClientRect().height > 0
      );
      const looks = rows
        .flatMap((row) => [...row.children])
        .map((it) => ({
          ...it.getBoundingClientRect().toJSON(),
          opacity: getComputedStyle(it).opacity
        }));
      if (looks.some(({ opacity }) => opacity !== '1') || looks.length > rows.length)
        seen.movingFrames += 1;
      for (const row of rows) {
        // 줄 사이의 틈은 늘 비어 있다. 줄이 놓이는 높이만 본다.
        const { top } = row.getBoundingClientRect();
        const { height } = row.lastElementChild!.getBoundingClientRect();
        const STEPS = 20;
        const filled = Array.from({ length: STEPS }, (_, step) => {
          const at = top + ((step + 0.5) / STEPS) * height;
          return Math.max(
            0,
            ...looks.filter((it) => it.top <= at && at <= it.bottom).map((it) => Number(it.opacity))
          );
        });
        const share = filled.reduce((sum, each) => sum + each, 0) / STEPS;
        seen.least = Math.min(seen.least, share);
      }
      requestAnimationFrame(look);
    };
    look();
  }, LINES);
  return () =>
    page.evaluate(
      () => (window as unknown as { homeCover: { least: number; movingFrames: number } }).homeCover
    );
}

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

  await pressTile(page, 'results');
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
      숫자: HOME_ROLL,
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

test('들어오자마자 떠났다가 뒤로 가기로 돌아온 홈에서도 큰 숫자가 다시 구르지 않는다', async ({
  page
}) => {
  await openHome(page, { account: ACCOUNT });
  // 첫 굴림을 마치기 전에 떠나면 숫자 띠가 남은 채 숨는다.
  await page.getByRole('link', { name: '결과', exact: true }).first().click();
  await page.waitForURL(/\/results/);
  const seen = await looksDuring(page, { 숫자: HOME_ROLL }, async () => {
    await page.goBack();
    await homeReady(page);
  });
  // 숨어 있을 때의 모습 하나와 다 선 모습 하나뿐이다.
  expect(seen.숫자).toBeLessThanOrEqual(2);
});

test('다른 문서에서 뒤로 돌아와 홈을 새로 받아도 큰 숫자와 막대가 다시 움직이지 않고, 펼친 칸은 움직인다', async ({
  page
}) => {
  // 홈을 두 번 받고, 칸 둘의 움직임을 느린 재생으로 본다.
  test.slow();
  await openHome(page, { account: ACCOUNT });
  await page.goto('/robots.txt');
  const seen = await movementFromStart(
    page,
    {
      숫자: FIRST_ROLL,
      '시각 줄': { selector: '[data-tile="clock"] [data-slot="row-fill"]', read: 'translate' },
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
    () => pressTile(page, 'results')
  );
  expect(opened['펼친 숫자']).toBeGreaterThanOrEqual(MOVING);
  await page.keyboard.press('Escape');
  await still(page);

  // 마우스를 올려 미리 받은 내용은 칸이 열리는 것과 같은 때에 붙는다.
  // 칸의 가운데에는 시각 구슬이 있다.
  await toggle(page, 'clock').hover(TILE_CORNER);
  await page.waitForTimeout(SECOND);
  const clock = await movementOf(
    page,
    { '펼친 바늘': { selector: '[data-expanded] [data-slot="dial-hand"]', read: 'rotate' } },
    () => pressTile(page, 'clock')
  );
  expect(clock['펼친 바늘']).toBeGreaterThanOrEqual(MOVING);
});

test('칸은 마우스를 올리면 살짝 떠오르고, 누르고 있으면 살짝 눌린다', async ({ page }) => {
  await openHome(page, { account: ACCOUNT });
  await still(page);
  const tile = page.locator('[data-slot="board-tile"][data-tile="results"]');
  const at = () =>
    tile.evaluate((node) => [getComputedStyle(node).translate, getComputedStyle(node).scale]);
  expect(await at()).toEqual(['none', '1']);
  await tile.hover();
  await expect.poll(at).toEqual(['0px -3px', '1']);
  await page.mouse.down();
  await expect.poll(at).toEqual(['0px', '0.985']);
  await page.mouse.up();
  await homeReady(page);
  await page.keyboard.press('Escape');
  await page.mouse.move(2, 2);
  await settled(page);
  await expect.poll(at).toEqual(['none', '1']);
});
