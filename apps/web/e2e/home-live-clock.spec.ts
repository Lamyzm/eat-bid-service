/**
 * @module 책임: 켜 둔 홈의 `오늘 넣을 공고` 칸이 시각을 따라가되 되풀이해 움직이지 않는지를 실제 브라우저에서 확인한다. 초는 움직임이 아니라 시각 표시라는
 * 전제(PDR-0038)로 `움직임 멈춤` 단추를 두지 않으므로, 초가 굴러가면 이 시험이 실패한다(#1289).
 */
import { expect, test, type Page } from '@playwright/test';

import type { MyHomeV2Response } from '@eatbid/contracts/api/v2/me';

import { hideTab, stopRewriting, watchAnswers } from './support/home/home-intake';
import {
  countTurns,
  framesInMotion,
  looksDuring,
  movementOf,
  MOVING
} from './support/home/home-motion';
import { frame, openHome, pressTile } from './support/home/home-page';
import { items, recountDay, sourceOf } from './support/home/recount';

const ACCOUNT = '10-usual';
const SECOND = 1_000;
const MINUTE = 60 * SECOND;
/** 가운데에 가리키는 시각을 크게 쓰는 것은 펼친 다이얼이다. */
const DIAL = '?open=clock';
const HAND = '[data-expanded] [data-slot="dial-hand"]';
const DIAL_HOUR = '[data-expanded] [data-slot="dial-hour"]';
/** 시와 분은 한 칸만 밀려 바뀐다. */
const MINUTE_STEP = '[data-tile="clock"] [data-slot="dial-left"] [data-slot="flow-step"]';

test.use({ viewport: { width: 1366, height: 768 } });

test.afterEach(stopRewriting);

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

type Change = (home: MyHomeV2Response) => MyHomeV2Response;

const instantText = (milliseconds: number) =>
  new Date(milliseconds).toISOString().replace('.000Z', 'Z');

/** 지금 뒤의 첫 마감(12:00)이다. 그다음 시각마다 마감이 하나 이상 있다. */
const NEXT_CLOSING = '2026-12-23T03:00:00Z';

/** 다음 마감이 `left` 뒤에 있는 답이다. */
const nextClosingIn =
  (left: number): Change =>
  (home) => ({
    ...home,
    basis: { ...home.basis, asOf: instantText(Date.parse(NEXT_CLOSING) - left) }
  });

/** 오늘 마감하는 공고가 모두 마감한 뒤의 시각(17:30)이다. */
const AFTER_CLOSINGS = '2026-12-23T08:30:00Z';

/** 이 계정이 넣은 공고 가운데 가장 늦게 개찰하는 공고의 마감 시각이다. */
const LAST_HOUR = '14시';

/** 오늘의 공고가 모두 마감했고, 내가 넣은 공고의 마지막 개찰만 `left` 뒤에 있는 답이다. */
const lastOpeningIn =
  (left: number): Change =>
  (home) => {
    const { openingDay } = home;
    if (openingDay.kind !== 'rows' || openingDay.next === null) throw new Error('다음 개찰이 없다');
    const last = openingDay.rows
      .map((row) => row.openedAt)
      .toSorted()
      .at(-1);
    if (last === undefined) throw new Error('오늘 넣은 공고가 없다');
    const later = <Row extends { readonly openedAt: string }>(row: Row): Row =>
      row.openedAt === last ? { ...row, openedAt: AFTER_CLOSINGS } : row;
    return {
      ...home,
      basis: { ...home.basis, asOf: instantText(Date.parse(AFTER_CLOSINGS) - left) },
      openingDay: {
        ...openingDay,
        next: { ...openingDay.next, openedAt: AFTER_CLOSINGS, auctionCount: 1 },
        rows: openingDay.rows.map(later)
      },
      closingToday: home.closingToday?.map(later)
    };
  };

async function openClock(page: Page, change: Change, search = '') {
  const answers = await watchAnswers(page);
  await openHome(page, { account: ACCOUNT, search });
  await answers.arrive({ home: change });
  return frame(page, 'clock');
}

test('마감 10분 전부터 초까지 보여 초마다 바뀌고, 초는 굴리지 않아 되풀이되는 움직임이 없다', async ({
  page
}) => {
  const clock = await openClock(page, nextClosingIn(9 * MINUTE + 40 * SECOND));
  await expect(clock).toContainText('9분 36초');
  const moved = await framesInMotion(page, '[data-tile="clock"]', async () => {
    await expect(clock).toContainText('9분 33초');
  });
  expect(moved).toBe(0);
});

test('10분에서 9분으로 자릿수가 줄어도 칸과 가운데 글은 밀리지 않고, 분은 한 칸만 밀려 바뀐다', async ({
  page
}) => {
  const clock = await openClock(page, nextClosingIn(10 * MINUTE + 3 * SECOND));
  // `10분 00초`는 1초만 보인다. 프레임마다 봐야 놓치지 않는다.
  await page.waitForFunction(() =>
    document.querySelector('[data-tile="clock"]')?.textContent?.includes('분 00초')
  );
  const seen = await looksDuring(
    page,
    {
      칸: { selector: '[data-slot="board-tile"]', read: 'box' },
      '가운데 글': {
        selector: '[data-tile="clock"] [data-slot="dial-center"] > p:first-child',
        read: 'box'
      },
      '시각과 구슬': {
        selector: '[data-tile="clock"] :is([data-slot="dial-label"], [data-slot="dial-bead"])',
        read: 'box'
      },
      분: { selector: `${MINUTE_STEP}::before`, read: 'transform' }
    },
    async () => await expect(clock).toContainText('9분 57초')
  );
  expect({ ...seen, 분: 0 }).toEqual({ 칸: 1, '가운데 글': 1, '시각과 구슬': 1, 분: 0 });
  expect(seen.분).toBeGreaterThanOrEqual(MOVING);
  await expect(page.locator(MINUTE_STEP)).toHaveCount(0);
});

test('초를 세는 동안 읽기 도구에 알리는 자리가 없고, 누르는 것의 이름에도 초가 들어가지 않는다', async ({
  page
}) => {
  const clock = await openClock(page, nextClosingIn(5 * MINUTE));
  await expect(clock).toContainText('4분 5');
  const announcing = await clock.evaluate(
    (tile) =>
      [tile, ...tile.querySelectorAll('*')].filter(
        (element) =>
          element.textContent?.includes('초') &&
          element.closest('[aria-live], output, [role=status], [role=alert], [role=log]')
      ).length
  );
  expect(announcing).toBe(0);
  for (const role of ['button', 'link', 'region'] as const)
    await expect(page.getByRole(role, { name: /\d초/ })).toHaveCount(0);
});

test('마감 시각이 지나면 접힌 시계의 바늘이 다음 시각으로 돌고 지난 구슬의 색이 서서히 바뀐다', async ({
  page
}) => {
  const clock = await openClock(page, nextClosingIn(3 * SECOND));
  await expect(clock).toContainText('초');
  const seen = await movementOf(
    page,
    {
      바늘: { selector: '[data-tile="clock"] [data-slot="dial-hand"]', read: 'rotate' },
      구슬: { selector: '[data-tile="clock"] [data-slot="dial-bead"]', read: 'background-color' }
    },
    async () => await expect(clock).not.toContainText('초', { timeout: 6 * SECOND })
  );
  expect(seen.바늘).toBeGreaterThanOrEqual(MOVING);
  expect(seen.구슬).toBeGreaterThanOrEqual(MOVING);
});

test('마감 시각이 지나면 펼친 시계의 바늘이 다음 시각으로 돌고 지난 구슬의 색이 서서히 바뀐다', async ({
  page
}) => {
  await openClock(page, nextClosingIn(4 * SECOND), DIAL);
  await expect(page.locator(DIAL_HOUR)).toHaveText('12시');
  const seen = await movementOf(
    page,
    {
      바늘: { selector: HAND, read: 'rotate' },
      구슬: { selector: '[data-expanded] [data-slot="dial-bead"]', read: 'background-color' }
    },
    async () => await expect(page.locator(DIAL_HOUR)).toHaveText('13시', { timeout: 6 * SECOND })
  );
  expect(seen.바늘).toBeGreaterThanOrEqual(MOVING);
  expect(seen.구슬).toBeGreaterThanOrEqual(MOVING);
});

test('시각이 지나면 내가 넣은 공고만 남아 `개찰 전`이라고 적고, 남은 시각의 수를 더하면 오늘 넣을 공고 수다', async ({
  page
}) => {
  const clock = await openClock(page, nextClosingIn(-10 * MINUTE));
  const { at, hours } = recountDay(10);
  const left = hours.filter((hour) => hour > 12);
  const total = left.reduce((sum, hour) => sum + at(hour), 0);
  const count = clock.locator('[data-slot="day-head"] [data-slot="tile-number"]');
  await expect(count).toHaveText(items(total));
  const mine = sourceOf(10).filter(({ closesAt }) => closesAt === NEXT_CLOSING).length;
  const passed = clock.getByRole('button', { name: /^12시/ });
  await expect(passed).toHaveAccessibleName(new RegExp(`^12시 ${items(mine)}, 개찰 전$`));
});

test('오늘의 마지막 개찰이 지나면 접힌 칸은 뼈대로 돌아가지 않고 오늘 결과와 다음 마감을 말한다', async ({
  page
}) => {
  const clock = await openClock(page, lastOpeningIn(4 * SECOND));
  await expect(clock).toContainText('다음 개찰까지');
  await expect(clock).toContainText('0분 0');
  const seen = await looksDuring(
    page,
    { 뼈대: { selector: '[data-tile="clock"] [data-slot="skeleton"]', read: 'opacity' } },
    async () => await expect(clock).toContainText('오늘 결과', { timeout: 8 * SECOND })
  );
  expect(seen).toEqual({ 뼈대: 0 });
  await expect(clock.locator('[data-slot="dial-center"]')).toHaveText(/^다음 마감내일 \d+시/);
  await pressTile(page, 'clock');
  await expect(clock.locator('[data-slot="day-lines"]')).toContainText(/명단 나오기 전\d+건/);
});

test('오늘의 마지막 개찰이 지나도 펼친 시계의 바늘은 결과를 기다리는 그 시각에 머문다', async ({
  page
}) => {
  await openClock(page, lastOpeningIn(4 * SECOND), DIAL);
  await expect(page.locator(DIAL_HOUR)).toHaveText(LAST_HOUR);
  const turns = await countTurns(page, HAND);
  await expect(page.locator('[data-expanded] [data-slot="tile-title"]')).toContainText(
    '오늘 결과',
    {
      timeout: 8 * SECOND
    }
  );
  await expect(page.locator(DIAL_HOUR)).toHaveText(LAST_HOUR);
  expect(await turns()).toBe(0);
});

test('창이 가려진 동안에는 멈춰 있다가 돌아오면 지금으로 한 번에 바뀐다', async ({ page }) => {
  const clock = await openClock(page, nextClosingIn(9 * MINUTE + 30 * SECOND));
  await expect(clock).toContainText('9분 2');
  await hideTab(page, true);
  const whenHidden = await clock.textContent();
  await page.waitForTimeout(3 * SECOND);
  expect(await clock.textContent()).toBe(whenHidden);
  await hideTab(page, false);
  await expect(clock).not.toHaveText(whenHidden ?? '');
});

test('마감이 두 번 지나도록 창을 가려 두었다 돌아와도 바늘은 지금 자리로 한 번만 돈다', async ({
  page
}) => {
  await page.clock.install();
  const clock = await openClock(page, nextClosingIn(20 * MINUTE), DIAL);
  await expect(clock).toContainText('20분');
  await page.clock.runFor(2 * SECOND);
  const before = await page.locator(HAND).evaluate((hand) => getComputedStyle(hand).rotate);
  await hideTab(page, true);
  await page.clock.fastForward(90 * MINUTE);
  const turns = await countTurns(page, HAND);
  await hideTab(page, false);
  await expect(page.locator(DIAL_HOUR)).toHaveText('14시');
  await expect.poll(turns).toBe(1);
  await page.clock.runFor(2 * SECOND);
  expect(await turns()).toBe(1);
  expect(await page.locator(HAND).evaluate((hand) => getComputedStyle(hand).rotate)).not.toBe(
    before
  );
});
