/**
 * @module 책임: 켜 둔 `전국 현황판`(#1182)에 새 소식이 들어올 때의 움직임을 실제 브라우저에서 확인한다 — 합계와 늘어난 시도, 위에서 들어오는 목록, 읽는 중과 창이
 * 가려진 동안 움직이지 않는지(#1289).
 */
import { expect, test, type Page } from '@playwright/test';

import { addResults, hideTab, resultsArrive } from './support/home/home-intake';
import {
  countRuns,
  looksDuring,
  movementOf,
  MOVING,
  still,
  watchShifts
} from './support/home/home-motion';
import { frame, homeReady, openHome, sheet, toggle } from './support/home/home-page';
import {
  board,
  countsOf,
  groups,
  newsButton,
  numberIn,
  regionOf,
  rows,
  sidoLabels
} from './support/home/national-board';

const OPEN = '?open=national';
const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const BOARD = '[data-tile="national"]';
const LIST = '[data-slot="arriving-list"]';
const FLASH = `${BOARD} [data-slot="sido-flash"] g`;
const COUNTS = `${BOARD} [data-slot="national-counts"] number-flow-react`;
/** 뒤늦게 들어온 소식을 다른 시험과 나누지 않는 계정이다. */
const ownAccount = () => `3-usual-${crypto.randomUUID().slice(0, 8)}`;
const waiting = (page: Page) => sheet(page).getByRole('button', { name: /^새로 들어온/ });

test.use({ viewport: { width: 1366, height: 768 } });

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

/** 켜 둔 현황판이다. 처음 구르는 숫자까지 다 멈춘 뒤에 돌려준다. */
async function openBoard(page: Page, search = ''): Promise<void> {
  await openHome(page, { account: ownAccount(), search });
  if (search !== '') {
    await expect(rows(page).first()).toBeVisible();
    // 목록은 몇 줄씩 나눠 붙는다. 다 붙기 전에 묶음을 세면 새 소식이 없어도 수가 늘어난다(#1577).
    await expect(sheet(page).locator('[data-live-region]')).toHaveAttribute('aria-busy', 'false');
  }
  await page.mouse.move(2, 2);
  await still(page);
}

test('접힌 칸에 새 결과가 들어오면 합계가 구르고, 건수가 늘어난 시도만 한 번씩 짙어졌다 돌아온다', async ({
  page
}) => {
  await openBoard(page);
  const counts = board(page).locator('[data-slot="national-counts"] .sr-only');
  const before = await counts.allTextContents();
  const runs = await countRuns(page, FLASH);
  const seen = await movementOf(
    page,
    {
      합계: { selector: COUNTS, read: 'digits' },
      시도: { selector: FLASH, read: 'opacity' }
    },
    async () => {
      await resultsArrive(page);
      await expect.poll(() => counts.allTextContents()).not.toEqual(before);
    }
  );
  expect(seen.합계).toBeGreaterThanOrEqual(MOVING);
  expect(seen.시도).toBeGreaterThanOrEqual(MOVING);
  const flashed = await runs();
  await still(page);
  const opacities = await page
    .locator(FLASH)
    .evaluateAll((shapes) => shapes.map((shape) => getComputedStyle(shape).opacity));
  expect(new Set(opacities)).toEqual(new Set(['0']));

  // 시도마다의 수는 펼친 지도에 적혀 있다.
  await toggle(page, 'national').click();
  await homeReady(page);
  const labels = await sidoLabels(page).allTextContents();
  const grown = labels.map((label) => {
    const [, name = '', count] = /^(\D+)([\d,]+)$/u.exec(label) ?? [];
    const { notices, results } = countsOf(regionOf(name));
    return numberIn(count ?? null) === notices + results ? 0 : 1;
  });
  expect(grown).toContain(1);
  expect(flashed).toEqual(grown);
});

test('목록 맨 위를 보고 있으면 새 묶음이 위에서 한 번에 들어오고 화면은 밀리지 않는다', async ({
  page
}) => {
  await openBoard(page, OPEN);
  const count = await groups(page).count();
  const shifted = await watchShifts(page);
  const runs = await countRuns(page, LIST);
  const seen = await movementOf(page, { 목록: { selector: LIST, read: 'translate' } }, async () => {
    await resultsArrive(page);
    await expect(groups(page)).toHaveCount(count + 1);
  });
  expect(seen.목록).toBeGreaterThanOrEqual(MOVING);
  await still(page);
  expect(await runs()).toEqual([1]);
  expect(await shifted()).toBe(0);
});

test('목록을 읽는 중이면 목록은 움직이지 않고 지도와 기다리는 건수만 바뀐다', async ({ page }) => {
  await openBoard(page, OPEN);
  await rows(page).nth(1).hover();
  const count = await groups(page).count();
  const runs = await countRuns(page, FLASH);
  const seen = await looksDuring(
    page,
    {
      목록: { selector: LIST, read: 'box' },
      줄: { selector: `${LIST} [data-slot="feed-row"]`, read: 'box' }
    },
    async () => {
      await resultsArrive(page);
      await expect(waiting(page)).toHaveText('새로 들어온 3건 보기');
      await resultsArrive(page);
      await expect(waiting(page)).toHaveText('새로 들어온 6건 보기');
    }
  );
  expect(seen).toEqual({ 목록: 1, 줄: 1 });
  await expect(groups(page)).toHaveCount(count);
  expect((await runs()).some((times) => times > 0)).toBe(true);
});

test('볼 소식을 바꾸면 고른 표시가 옮겨 가고 지도의 짙기가 이어서 바뀌며, 새 소식처럼 번쩍이지 않는다', async ({
  page
}) => {
  await openBoard(page, OPEN);
  const runs = await countRuns(page, FLASH);
  const seen = await movementOf(
    page,
    {
      표시: {
        selector: `${BOARD} [data-slot="news-picker"] [data-slot="picked-mark"]`,
        read: 'box'
      },
      지도: { selector: `${BOARD} .sido-map use`, read: 'fill-opacity' }
    },
    () => newsButton(page, '결과').click()
  );
  expect(seen.표시).toBeGreaterThanOrEqual(MOVING);
  expect(seen.지도).toBeGreaterThanOrEqual(MOVING);
  expect(new Set(await runs())).toEqual(new Set([0]));
});

test('창을 가려 둔 동안에는 읽지도 움직이지도 않고, 돌아오면 밀린 소식이 한 번에 들어온다', async ({
  page
}) => {
  await page.clock.install();
  await openBoard(page, OPEN);
  const count = await groups(page).count();
  const lists = await countRuns(page, LIST);
  const flashes = await countRuns(page, FLASH);
  const reads: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/v1/intake/')) reads.push(request.url());
  });
  await hideTab(page, true);
  // 시계를 프레임마다 돌리면(`runFor`) 느린 기계에서 1분에 27초가 걸린다. 건너뛰며 때가 된 읽기만 부르고, 이어질 일이 있을 만큼만 돌린다.
  for (let times = 0; times < 3; times += 1) await page.clock.fastForward(10 * MINUTE);
  await page.clock.runFor(SECOND);
  expect(reads).toEqual([]);
  // 가려 둔 사이에 결과가 세 번 더 들어왔다.
  for (let times = 0; times < 3; times += 1) await addResults(page);
  expect(await lists()).toEqual([0]);

  await hideTab(page, false);
  await expect(groups(page)).toHaveCount(count + 3);
  await still(page);
  expect(await lists()).toEqual([1]);
  expect(Math.max(...(await flashes()))).toBe(1);
  await expect(frame(page, 'national')).toBeVisible();
});
