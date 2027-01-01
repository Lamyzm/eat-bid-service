/**
 * @module 책임: 수집이 늦거나 오늘 소식이 없거나 읽기가 끊긴 날의 `전국 현황판`(#1182)을 실제 브라우저에서 확인한다. 모르는 수를 0건이라고 하지 않는지와, 그
 * 모습들이 창 열한 가지에서 넘치거나 잘리지 않는지를 함께 본다.
 */
import type { IntakeStatusV1Response } from '@eatbid/contracts/api/v1/intake';
import { expect, test, type Page } from '@playwright/test';

import { FIXTURE_SIDOS } from '../src/app/(workspace)/home/__fixtures__/national-regions';
import { countThrough, lookAgain, rewriteMarks, stopRewriting } from './support/home/home-intake';
import {
  frame,
  homeReady,
  openHome,
  settled,
  sheet,
  toggle,
  watchShifts
} from './support/home/home-page';
import {
  board,
  countsOf,
  groups,
  items,
  listedCount,
  listTitle,
  newsButton,
  numberIn,
  regionOf,
  rows,
  sidoLabels,
  sidoMap,
  tiles,
  watchIntakeReads
} from './support/home/national-board';
import { USUAL_THROUGH } from './support/national/scene';
import { NOTICE_SOURCE, OPENING_SOURCE, RESULT_SOURCE } from './support/national/source';
import { expectWindowFit, WINDOW_SIZES } from './support/window-fit';
import { fetchRoute } from './support/fetch-route';

const OPEN = '?open=national';

/** 접힌 현황판의 지도 위에 서는 마지막 수집 글이다. */
const unreadNote = (page: Page) => board(page).locator('[data-slot="national-unread"]');
const clockFigure = (page: Page) => frame(page, 'clock').locator('[data-slot="tile-figure"]');
const dayLines = (page: Page) => frame(page, 'clock').locator('[data-slot="day-lines"]');

type Marks = IntakeStatusV1Response;
type State = Marks['results']['state'];

const withState =
  (state: State) =>
  (marks: Marks): Marks => ({
    ...marks,
    notices: { ...marks.notices, state },
    results: { ...marks.results, state }
  });

/** 두 갈래를 각각 이 시각까지 수집한 표지다. */
const through =
  (noticesThrough: string, resultsThrough: string, state: State = 'fresh') =>
  (marks: Marks): Marks => ({
    ...withState(state)(marks),
    visible: { ...marks.visible, noticesThrough, resultsThrough }
  });

/** 수집이 통째로 멈춘 밤이다. 공고와 결과는 저마다 끝나 두 시각이 조금 다르다. 가장 긴 글이 나오는 날이기도 하다. */
const STOPPED_LAST_FRIDAY = through('2026-12-18T09:05:00Z', '2026-12-18T09:30:00Z');

test.afterEach(stopRewriting);

test.use({ viewport: { width: 1366, height: 633 } });

test.describe('수집 늦음', () => {
  test('머리와 현황판이 어느 시각까지 반영했는지 말하고, 그때까지의 숫자와 목록은 그대로 보인다', async ({
    page
  }) => {
    await openHome(page, { account: '3-usual-late', search: OPEN });
    const mark = page.getByRole('banner').locator('[data-slot="late-mark"]');
    await expect(mark).toHaveText('수집 늦음10:30까지 반영했어요');
    await expect(board(page)).toContainText('수집이 늦어 공고와 결과는 10:30까지만 반영했어요');
    await expect(board(page)).not.toContainText('마지막 수집');
    await expect(rows(page).first()).toBeVisible();

    await openHome(page, { search: OPEN });
    await expect(page.locator('[data-slot="late-mark"]')).toHaveCount(0);
    await expect(board(page).locator('[data-slot="collected-note"]')).toHaveText(
      '마지막 수집 11:21'
    );
  });

  test('늦음 표지는 메뉴와 찾기 사이의 빈자리에 서서 찾기 칸을 밀지 않는다', async ({ page }) => {
    const head = page.getByRole('banner');
    const search = head.locator('[data-slot="workspace-search"]');
    const mark = head.locator('[data-slot="late-mark"]');
    const searchAt = async (account: string) => {
      await openHome(page, { account });
      const places = [];
      for (const width of [1366, 1180, 1024]) {
        await page.setViewportSize({ width, height: 750 });
        places.push(await search.boundingBox());
      }
      return places;
    };
    const usual = await searchAt('10-usual');
    expect(await searchAt('10-usual-late')).toEqual(usual);
    for (const [index, width] of [1366, 1180, 1024].entries()) {
      await page.setViewportSize({ width, height: 750 });
      await expect(mark).toContainText('수집 늦음');
      const [menu, late] = await Promise.all([
        head.getByRole('link', { name: '넣을 공고' }).boundingBox(),
        mark.boundingBox()
      ]);
      expect(late!.x).toBeGreaterThanOrEqual(menu!.x + menu!.width);
      expect(late!.x + late!.width).toBeLessThanOrEqual(usual[index]!.x);
    }
  });

  test('수집이 늦어 오늘 소식을 하나도 못 읽은 날에는 0건이라고 하지 않는다', async ({ page }) => {
    await openHome(page, { account: '3-usual-stalled' });
    const counts = board(page).locator('[data-slot="national-counts"]');
    await expect(counts.locator('dd')).toHaveText(['건수 모름–', '건수 모름–']);
    await toggle(page, 'national').click();
    await homeReady(page);
    await expect(sidoLabels(page).filter({ hasText: /\d/ })).toHaveCount(0);
    for (const name of ['모두', '새 공고', '결과'])
      await expect(newsButton(page, name)).toHaveAccessibleName(`${name} 건수 모름`);
    // 몇 건이 남았는지 모르므로 오늘 개찰 수만 말하고 막대를 그리지 않는다.
    await expect(
      sheet(page).locator('.sr-only', { hasText: /^오늘 개찰 [\d,]+건$/ })
    ).toBeAttached();
    await expect(sheet(page).getByRole('progressbar', { includeHidden: true })).toHaveCount(0);
    await expect(sidoMap(page).getByRole('button', { name: /^경남 / })).toHaveAccessibleName(
      '경남 건수 모름'
    );
    await expect(sheet(page).getByText('12월 22일 화요일', { exact: true })).toBeVisible();
    await expect(rows(page).first()).toBeVisible();
    await expect(board(page)).toContainText(
      '수집이 늦어 공고와 결과는 어제 18:30까지만 반영했어요'
    );
  });

  for (const [when, state] of [
    ['밤이 되어 늦음 표지가 사라져도', 'fresh'],
    ['수집을 다시 시작한 직후에도', 'collecting']
  ] as const)
    test(`멈춘 동안의 소식을 읽지 못했으면 ${when} 0건이라고 하지 않는다`, async ({ page }) => {
      await rewriteMarks(page, withState(state));
      await openHome(page, { account: '3-off-stalled' });
      const counts = board(page).locator('[data-slot="national-counts"]');
      await expect(counts.locator('dd')).toHaveText(['건수 모름–', '건수 모름–']);
      await expect(unreadNote(page)).toHaveText('마지막 수집 어제 18:30');
      await expect(page.locator('[data-slot="late-mark"]')).toHaveCount(0);
      await toggle(page, 'clock').click();
      await expect(dayLines(page)).toContainText(/명단 나오기 전\d+건마지막 수집어제 18:30/);
      await page.keyboard.press('Escape');
      await toggle(page, 'national').click();
      await expect(board(page).locator('[data-slot="collected-note"]')).toHaveText(
        '마지막 수집 어제 18:30'
      );
    });

  test('한 갈래만 멈춘 밤에는 방금 수집한 다른 갈래가 아니라 멈춘 갈래의 시각을 말한다', async ({
    page
  }) => {
    await rewriteMarks(page, through('2026-12-22T09:30:00Z', USUAL_THROUGH));
    await countThrough(page, USUAL_THROUGH);
    await openHome(page, { account: '3-off-stalled' });
    await expect(unreadNote(page)).toHaveText('공고 마지막 수집 어제 18:30');
    // 시계 칸이 기다리는 것은 결과이고, 결과는 방금 수집했다.
    await toggle(page, 'clock').click();
    await expect(dayLines(page)).toContainText('명단 나오기 전');
    await expect(dayLines(page)).not.toContainText('마지막 수집');
    await page.keyboard.press('Escape');
    await toggle(page, 'national').click();
    await expect(board(page).locator('[data-slot="collected-note"]')).toHaveText(
      '공고 마지막 수집 어제 18:30'
    );
  });

  test('마지막 수집 글이 생겨도 지도와 시계가 움직이지 않는다', async ({ page }) => {
    // 소식이 없는 날이라 두 갈래를 다 읽고도 0건이다.
    let change = (marks: Marks): Marks => marks;
    await rewriteMarks(page, (marks) => change(marks));
    await openHome(page, { account: '3-off-holiday' });
    await expect(board(page).locator('[data-slot="national-counts"] .sr-only')).toHaveText([
      '0건',
      '0건'
    ]);
    await expect(unreadNote(page)).toHaveCount(0);
    const places = () =>
      Promise.all(
        [
          board(page).locator('[data-slot="sido-frame"]'),
          clockFigure(page).locator('[data-slot="dial-ring"]')
        ].map((picture) => picture.boundingBox())
      );
    const before = await places();
    const shifts = await watchShifts(page);
    change = STOPPED_LAST_FRIDAY;
    await lookAgain(page);
    await expect(unreadNote(page).locator('> span')).toHaveText([
      '공고 마지막 수집 지난 금요일 18:05',
      '결과 마지막 수집 지난 금요일 18:30'
    ]);
    expect(await places()).toEqual(before);
    expect(await shifts()).toBe(0);
  });

  test('가장 긴 마지막 수집 글도 창 열한 가지에서 잘리거나 옆의 글에 겹치지 않는다', async ({
    page
  }) => {
    await rewriteMarks(page, STOPPED_LAST_FRIDAY);
    await openHome(page, { account: '3-off-stalled' });
    for (const size of WINDOW_SIZES) {
      const at = `${size.width}×${size.height}`;
      await page.setViewportSize(size);
      await settled(page);
      await expect(unreadNote(page)).toBeVisible();
      await expectWindowFit(page, at);
    }
  });

  test('큰 창에서 다른 칸을 펼치면 좁아진 칸에는 건수만 남고 마지막 수집 글이 덮지 않는다', async ({
    page
  }) => {
    await rewriteMarks(page, STOPPED_LAST_FRIDAY);
    await openHome(page, { account: '3-off-stalled', search: '?open=results' });
    await expect(board(page).locator('[data-slot="national-counts"]')).toBeVisible();
    for (const size of WINDOW_SIZES.filter(({ width }) => width >= 1024)) {
      await page.setViewportSize(size);
      await settled(page);
      await expect(unreadNote(page)).toBeHidden();
      await expectWindowFit(page, `${size.width}×${size.height}`);
    }
  });
});

test('공고와 결과를 반영한 시각이 다르면 따로 말하고, 휴대폰에서도 그 글이 시군구 줄에 닿지 않는다', async ({
  page
}) => {
  await rewriteMarks(page, through('2026-12-23T00:10:00Z', '2026-12-22T09:30:00Z', 'late'));
  await openHome(page, { account: '3-usual-unplaced', search: OPEN });
  const foot = board(page).locator('[data-slot="national-foot"]');
  await expect(foot).toContainText(
    '수집이 늦어 공고는 오늘 09:10, 결과는 어제 18:30까지만 반영했어요'
  );
  for (const width of [390, 360]) {
    await page.setViewportSize({ width, height: 700 });
    await expect(
      board(page)
        .locator('[data-slot="unplaced-count"]')
        .filter({ visible: true, hasText: /^지역 미표시 \d+건$/ })
    ).toHaveCount(1);
    await settled(page);
    const [text, tile, head] = await Promise.all([
      foot.boundingBox(),
      tiles(page).getByRole('button').first().boundingBox(),
      sheet(page).boundingBox()
    ]);
    expect(text!.y).toBeGreaterThanOrEqual(tile!.y + tile!.height);
    expect(text!.y + text!.height).toBeLessThanOrEqual(head!.y);
  }
});

test.describe('소식이 없는 날과 읽기가 끊긴 때', () => {
  test('쉬는 날에는 0건과 다음 개찰일의 건수를 말한다', async ({ page }) => {
    await openHome(page, { account: '3-tomorrow' });
    await expect(board(page).locator('[data-slot="national-counts"] .sr-only')).toHaveText([
      '0건',
      '0건'
    ]);
    await toggle(page, 'national').click();
    await homeReady(page);
    for (const text of [
      '오늘은 개찰이 없어요',
      `다음 개찰은 내일이고 ${items(OPENING_SOURCE.length)}이에요`
    ])
      await expect(sheet(page).getByText(text, { exact: true })).toBeVisible();
    await expect(sidoLabels(page)).toHaveCount(FIXTURE_SIDOS.length);
  });

  test('오늘 들어온 소식이 하나도 없으면 건수는 0건 그대로이고, 목록은 가장 최근 날의 소식을 날짜와 함께 보인다', async ({
    page
  }) => {
    await openHome(page, { account: '3-tomorrow', search: OPEN });
    for (const name of ['모두', '새 공고', '결과'])
      await expect(newsButton(page, name)).toHaveAccessibleName(`${name} 0건`);
    const day = sheet(page).getByText('12월 22일 화요일', { exact: true });
    await expect(day).toBeVisible();
    await expect.poll(() => listedCount(page)).toBe(NOTICE_SOURCE.length + RESULT_SOURCE.length);
    const [dayBox, firstGroup] = await Promise.all([
      day.boundingBox(),
      groups(page).first().boundingBox()
    ]);
    expect(dayBox!.y + dayBox!.height).toBeLessThanOrEqual(firstGroup!.y);
    // 그날 개찰한 결과에는 개찰일을 쓰지 않고, 그보다 앞서 개찰한 결과에만 쓴다.
    await newsButton(page, '결과').click();
    await expect(sheet(page).getByText('12월 21일 개찰').first()).toBeAttached();
    await expect(sheet(page)).not.toContainText('12월 22일 개찰');

    // 그날 소식이 없던 지역은 `아직`이라고 하지 않는다.
    const quiet = FIXTURE_SIDOS.find(({ name }) => name === '경남')!.sigungus.find(
      ([, name]) => countsOf(regionOf('경남', name)).results === 0
    )!;
    await tiles(page)
      .getByRole('button', { name: new RegExp(`^${quiet[1]} `) })
      .click();
    await expect(listTitle(page)).toHaveText(`경남 ${quiet[1]}`);
    await expect(sheet(page)).toContainText('이날 들어온 결과가 없어요');
    await expect(day).toBeVisible();
  });

  test('이레 안에 들어온 소식이 하나도 없으면 날짜 없이 비었다고 말한다', async ({ page }) => {
    await openHome(page, { account: '3-zero-blank', search: OPEN });
    await expect(sheet(page)).toContainText('들어온 새 공고와 결과가 아직 없어요');
    await expect(sheet(page).locator('[data-slot="feed-day"]')).toHaveCount(0);
  });

  test('1위 칸은 오늘 결과가 아직 없으면 개찰이 끝나면 나온다고 하고, 수집이 멈춰 못 읽었으면 들어온 결과가 없다고 한다', async ({
    page
  }) => {
    const rank = frame(page, 'rank');
    await openHome(page, { account: '3-zero-holiday' });
    await expect(rank).toContainText('개찰이 끝나면 나와요');
    await openHome(page, { account: '3-zero-stalled' });
    await expect(rank).toContainText('들어온 결과가 아직 없어요');
    await expect(rank).not.toContainText('개찰이 끝나면');
  });

  for (const [account, who] of [
    ['0', '등록한 사업장이 없는 계정'],
    ['3-zero', '넣은 기록이 없는 계정']
  ] as const)
    test(`${who}에서도 현황판이 전국 값과 소식이 가장 많은 시도를 보이고, 1위 칸은 오늘 전국 1위를 보인다`, async ({
      page
    }) => {
      await openHome(page, { account });
      const { notices, results } = countsOf();
      await expect(board(page).locator('[data-slot="national-counts"] .sr-only')).toHaveText([
        items(notices),
        items(results)
      ]);
      const wins = new Map<string, number>();
      for (const { winner } of RESULT_SOURCE)
        if (winner !== null)
          wins.set(winner.supplierPartyId, (wins.get(winner.supplierPartyId) ?? 0) + 1);
      await expect(frame(page, 'rank')).toContainText('오늘 전국 1위');
      await expect(frame(page, 'rank').locator('[data-slot="tile-caption"]')).toHaveText(
        items(Math.max(...wins.values()))
      );

      await toggle(page, 'national').click();
      await homeReady(page);
      await expect(board(page).getByRole('button', { name: '경기 전체' })).toBeVisible();
    });

  test('요약은 그대로이고 새 결과만 수집했어도 오늘 전국 1위를 다시 읽는다', async ({ page }) => {
    let isCollected = false;
    await page.route('**/api/v1/intake/status*', async (route) => {
      const response = await fetchRoute(route);
      const status = await response.json();
      if (isCollected) {
        // 앞의 순위를 읽은 때(`HOME_NOW`)보다 나중에 끝난 수집이다.
        status.asOf = '2026-12-23T02:30:00Z';
        status.visible.resultsThrough = '2026-12-23T02:29:00Z';
      }
      await route.fulfill({ response, json: status });
    });
    await page.route('**/api/v1/intake/today*', async (route) => {
      const response = await fetchRoute(route);
      const today = await response.json();
      if (isCollected) {
        today.meta.asOf = '2026-12-23T02:30:01Z';
        today.winners.top[0].auctionCount += 5;
      }
      await route.fulfill({ response, json: today });
    });
    const first = frame(page, 'rank').locator('[data-slot="tile-caption"]');
    await openHome(page, { account: '3-zero' });
    const before = numberIn(await first.textContent());
    const reads = watchIntakeReads(page);

    await lookAgain(page);
    await settled(page);
    expect(reads.sent.filter((read) => read.startsWith('today'))).toEqual([]);

    isCollected = true;
    await lookAgain(page);
    await expect(first).toHaveText(items(before + 5));
    await settled(page);
    expect(reads.sent.filter((read) => read.startsWith('today'))).toHaveLength(1);
  });

  test('전국 읽기가 끊기면 현황판만 다시 시도를 내고 내 칸은 그대로 선다', async ({ page }) => {
    await openHome(page, { account: '3-usual-cut' });
    await expect(board(page).getByRole('button', { name: '다시 시도' })).toBeVisible({
      timeout: 15_000
    });
    await expect(page.getByRole('button', { name: '다시 시도' })).toHaveCount(1);
    await expect(frame(page, 'rank')).toContainText('가나푸드');
  });

  test('목록만 못 읽으면 지도와 고르기는 그대로이고, 다시 시도하면 목록이 나온다', async ({
    page
  }) => {
    let cut = true;
    await page.route('**/api/v1/intake/feed*', async (route) => {
      if (cut) await route.fulfill({ status: 400 });
      else await route.fallback();
    });
    await openHome(page, { search: OPEN });
    const retry = sheet(page).getByRole('button', { name: '다시 시도' });
    await expect(retry).toBeVisible({ timeout: 15_000 });
    await expect(newsButton(page, '모두')).toBeVisible();
    cut = false;
    await retry.click();
    await expect(rows(page).first()).toBeVisible();
  });

  for (const [account, open] of [
    ['3-usual-late', OPEN],
    ['3-usual-stalled', OPEN],
    ['3-usual-unplaced', OPEN],
    ['3-tomorrow', OPEN],
    ['3-zero-blank', ''],
    ['0', '']
  ] as const)
    test(`${account} 계정의 ${open === '' ? '닫힌 판' : '펼친 현황판'}이 창 열한 가지에서 넘치거나 잘리지 않는다`, async ({
      page
    }) => {
      await openHome(page, { account, search: open });
      for (const size of WINDOW_SIZES) {
        await page.setViewportSize(size);
        await settled(page);
        await expectWindowFit(page, `${size.width}×${size.height}`);
      }
    });
});
