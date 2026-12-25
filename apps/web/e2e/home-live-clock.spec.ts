/**
 * @module 책임: 켜 둔 홈의 `다음 개찰까지` 칸이 시각을 따라가되 되풀이해 움직이지 않는지를 실제 브라우저에서 확인한다. 초는 움직임이 아니라 시각 표시라는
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
import { frame, openHome, sheet } from './support/home/home-page';

const ACCOUNT = '10-usual';
const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const HAND = '[data-tile="clock"] [data-slot="dial-hand"]';
const MAIN_DIGITS = '[data-tile="clock"] [data-slot="tile-figure"] number-flow-react';

test.use({ viewport: { width: 1366, height: 768 } });

test.afterEach(stopRewriting);

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

type Change = (home: MyHomeV2Response) => MyHomeV2Response;

const instantText = (milliseconds: number) =>
  new Date(milliseconds).toISOString().replace('.000Z', 'Z');

/** 다음 개찰이 `left` 뒤에 있는 답이다. */
const nextOpeningIn =
  (left: number): Change =>
  (home) => {
    const { openingDay } = home;
    if (openingDay.kind !== 'rows' || openingDay.next === null) throw new Error('다음 개찰이 없다');
    const asOf = instantText(Date.parse(openingDay.next.openedAt) - left);
    return { ...home, basis: { ...home.basis, asOf } };
  };

/** 오늘의 마지막 개찰이 `left` 뒤에 있는 답이다. */
const lastOpeningIn =
  (left: number): Change =>
  (home) => {
    const { openingDay } = home;
    if (openingDay.kind !== 'rows' || openingDay.next === null) throw new Error('다음 개찰이 없다');
    const openedAt = openingDay.rows
      .map((row) => row.openedAt)
      .toSorted()
      .at(-1);
    if (openedAt === undefined) throw new Error('오늘 넣은 공고가 없다');
    const auctions = openingDay.rows.filter((row) => row.openedAt === openedAt);
    const auctionCount = new Set(auctions.map((row) => row.auctionId)).size;
    return {
      ...home,
      basis: { ...home.basis, asOf: instantText(Date.parse(openedAt) - left) },
      openingDay: { ...openingDay, next: { ...openingDay.next, openedAt, auctionCount } }
    };
  };

async function openClock(page: Page, change: Change, search = '') {
  const answers = await watchAnswers(page);
  await openHome(page, { account: ACCOUNT, search });
  await answers.arrive({ home: change });
  return frame(page, 'clock');
}

test('개찰 10분 전부터 초까지 보여 초마다 바뀌고, 초는 굴리지 않아 되풀이되는 움직임이 없다', async ({
  page
}) => {
  const clock = await openClock(page, nextOpeningIn(9 * MINUTE + 40 * SECOND));
  await expect(clock).toContainText('9분 36초');
  const moved = await framesInMotion(page, '[data-tile="clock"]', async () => {
    await expect(clock).toContainText('9분 33초');
  });
  expect(moved).toBe(0);
});

test('10분에서 9분으로 자릿수가 줄어도 칸과 둘레 글은 밀리지 않고, 분은 한 번만 굴러 바뀐다', async ({
  page
}) => {
  const clock = await openClock(page, nextOpeningIn(10 * MINUTE + 3 * SECOND));
  // `10분 00초`는 1초만 보인다. 프레임마다 봐야 놓치지 않는다.
  await page.waitForFunction(() =>
    document.querySelector('[data-tile="clock"]')?.textContent?.includes('분 00초')
  );
  const seen = await looksDuring(
    page,
    {
      칸: { selector: '[data-slot="board-tile"]', read: 'box' },
      '둘레 글': { selector: '[data-tile="clock"] [data-slot="tile-title"]', read: 'box' },
      '시계 그림': { selector: '[data-tile="clock"] svg', read: 'box' },
      분: { selector: MAIN_DIGITS, read: 'digits' }
    },
    async () => await expect(clock).toContainText('9분 57초')
  );
  expect({ ...seen, 분: 0 }).toEqual({ 칸: 1, '둘레 글': 1, '시계 그림': 1, 분: 0 });
  expect(seen.분).toBeGreaterThanOrEqual(MOVING);
  await expect(page.locator(MAIN_DIGITS)).toHaveCount(0);
});

test('펼친 시계의 남은 시간은 시가 바뀔 때도 자리마다 구르지 않아 지나가는 숫자가 남은 시간처럼 보이지 않는다', async ({
  page
}) => {
  await openClock(page, nextOpeningIn(60 * MINUTE + 3 * SECOND), '?open=clock');
  await expect(sheet(page)).toContainText('1시간 0분 0');
  const seen = await looksDuring(
    page,
    {
      '자리마다 구른 숫자': {
        selector: '[data-expanded] [data-slot="tile-sheet"] number-flow-react',
        read: 'opacity'
      }
    },
    async () => await expect(sheet(page)).toContainText('59분 5')
  );
  expect(seen).toEqual({ '자리마다 구른 숫자': 0 });
});

test('초를 세는 동안 읽기 도구에 알리는 자리가 없고, 누르는 것의 이름에도 초가 들어가지 않는다', async ({
  page
}) => {
  const clock = await openClock(page, nextOpeningIn(5 * MINUTE));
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

test('개찰 시각이 지나면 바늘이 다음 시각으로 돌고 지난 구슬의 색이 서서히 바뀐다', async ({
  page
}) => {
  const clock = await openClock(page, nextOpeningIn(3 * SECOND));
  await expect(clock).toContainText('초');
  const seen = await movementOf(
    page,
    {
      바늘: { selector: HAND, read: 'rotate' },
      구슬: { selector: '[data-tile="clock"] [data-slot="dial-bead"]', read: 'fill' }
    },
    async () => await expect(clock).not.toContainText('초', { timeout: 6 * SECOND })
  );
  expect(seen.바늘).toBeGreaterThanOrEqual(MOVING);
  expect(seen.구슬).toBeGreaterThanOrEqual(MOVING);
});

test('오늘의 마지막 개찰이 지나면 바늘은 돌지 않고 사라지며 `오늘은 끝`이 선다', async ({
  page
}) => {
  const clock = await openClock(page, lastOpeningIn(4 * SECOND));
  await expect(clock).toContainText('0분 0');
  const turns = await countTurns(page, HAND);
  await expect(clock).toContainText('오늘은 끝', { timeout: 8 * SECOND });
  await expect(page.locator(HAND)).toHaveCount(0);
  await expect(clock).toContainText(/오늘 \d+건/);
  expect(await turns()).toBe(0);
});

test('창이 가려진 동안에는 멈춰 있다가 돌아오면 지금으로 한 번에 바뀐다', async ({ page }) => {
  const clock = await openClock(page, nextOpeningIn(9 * MINUTE + 30 * SECOND));
  await expect(clock).toContainText('9분 2');
  await hideTab(page, true);
  const whenHidden = await clock.textContent();
  await page.waitForTimeout(3 * SECOND);
  expect(await clock.textContent()).toBe(whenHidden);
  await hideTab(page, false);
  await expect(clock).not.toHaveText(whenHidden ?? '');
});

test('개찰이 두 번 지나도록 창을 가려 두었다 돌아와도 바늘은 지금 자리로 한 번만 돈다', async ({
  page
}) => {
  await page.clock.install();
  const clock = await openClock(page, nextOpeningIn(20 * MINUTE));
  await expect(clock).toContainText('20분');
  await page.clock.runFor(2 * SECOND);
  const before = await page.locator(HAND).evaluate((hand) => getComputedStyle(hand).rotate);
  await hideTab(page, true);
  await page.clock.fastForward(90 * MINUTE);
  const turns = await countTurns(page, HAND);
  await hideTab(page, false);
  await expect(clock).toContainText('15:00에');
  await expect.poll(turns).toBe(1);
  await page.clock.runFor(2 * SECOND);
  expect(await turns()).toBe(1);
  expect(await page.locator(HAND).evaluate((hand) => getComputedStyle(hand).rotate)).not.toBe(
    before
  );
});
