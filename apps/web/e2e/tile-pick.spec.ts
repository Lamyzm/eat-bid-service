/**
 * @module 책임: 접은 칸에서 누른 달·공고·업체가 펼친 칸에서도 골라져 있는지, `월별 낙찰`의 나란한 두 막대가 같은 공고를 센 수인지(#1519) 실제 브라우저에서
 * 확인한다. 낙찰 건수는 원천 줄에서 다시 세어 견준다.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';

import {
  frame,
  homeReady,
  openHome,
  pressTile,
  settled,
  watchShifts
} from './support/home/home-page';
import { recountMethod, sourceOf } from './support/home/recount';
import {
  openResults,
  pressResultTile,
  resultsReady,
  tile,
  toggleOf
} from './support/result-board/page';
import { inSpan, recountSpan } from './support/result-board/recount';

/** 시험 브라우저는 스크롤 막대를 숨긴다. PC의 크롬처럼 보이게 해야 막대가 생기며 아래가 밀리는 것을 잡는다. */
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } });

const WINDOWS = [
  { width: 1366, height: 633 },
  { width: 2560, height: 1300 },
  { width: 390, height: 844 }
] as const;

/** 누른 뒤 500ms 안의 밀림은 CLS에서 빠진다. 답을 그보다 오래 붙잡아야 답이 들어오며 밀린 것을 센다. */
const PAST_INPUT_MS = 700;

const picks = (board: Locator) => board.locator('[data-slot="tile-pick"]');
/** 자리가 모자라 가려진 줄을 뺀, 실제로 눌리는 자리의 차례다. 휴대폰에서는 칸이 화면 아래에 있어 문서를 내려서 본다. 칸 안에 가려진 줄은 그대로 가려 둔다. */
const pressable = (board: Locator) =>
  picks(board).evaluateAll((spots) =>
    spots.flatMap((spot, index) => {
      window.scrollBy({
        top: spot.getBoundingClientRect().top - window.innerHeight / 2,
        behavior: 'instant'
      });
      const { x, y, width, height } = spot.getBoundingClientRect();
      return document.elementFromPoint(x + width / 2, y + height / 2) === spot ? [index] : [];
    })
  );
/** 누른 자리가 든 줄의 글이다. */
const textOfRow = (board: Locator, index: number) =>
  picks(board)
    .nth(index)
    .evaluate((spot) => (spot.closest('li')?.textContent ?? '').replaceAll(/\s+/gu, ' ').trim());
/** 붙박이 머리에 가리지도, 스크롤 아래에 있지도 않다. */
const isInRoom = (row: Locator) =>
  row.evaluate((node) => {
    const { left, top, bottom, width } = node.getBoundingClientRect();
    return [top + 4, bottom - 4].every((y) => {
      const seen = document.elementFromPoint(left + width / 2, y);
      return seen !== null && (node === seen || node.contains(seen));
    });
  });

async function pressAt(page: Page, board: Locator, index: number) {
  const shifted = await watchShifts(page);
  await picks(board).nth(index).click();
  await expect(board).toHaveAttribute('data-expanded', 'true');
  return shifted;
}

for (const viewport of WINDOWS)
  test.describe(`폭 ${viewport.width}`, () => {
    test.use({ viewport });

    test('월별 낙찰의 막대를 누르면 그달의 열이 골라진 채 펼쳐지고, 빈 자리를 누르면 고른 달은 그대로다', async ({
      page
    }) => {
      const trend = tile(page, 'trend');
      const picked = trend.locator('thead button[aria-pressed="true"]');
      await openResults(page);
      expect(await pressable(trend)).toHaveLength(12);
      const shifted = await pressAt(page, trend, 1);
      await expect(page).toHaveURL(/m=2026-02/);
      await resultsReady(page);
      await expect(picked).toHaveCount(1);
      await expect(picked).toHaveAccessibleName(/^2026년 2월 /);
      expect(await shifted()).toBeLessThan(0.001);
      // 초점은 칸의 단추로 옮기지만, 마우스로 눌렀으니 키보드용 테두리는 서지 않는다.
      await expect(toggleOf(page, 'trend')).toBeFocused();
      expect(await toggleOf(page, 'trend').evaluate((node) => node.matches(':focus-visible'))).toBe(
        false
      );

      // 한 번에 달을 고르고 칸을 열었으므로 뒤로 한 번이면 둘 다 돌아온다.
      await page.goBack();
      await resultsReady(page);
      await expect(page.locator('[data-expanded]')).toHaveCount(0);
      await expect(page).not.toHaveURL(/m=/);

      await pressResultTile(page, 'trend');
      await expect(picked).toHaveAccessibleName(/^2026년 12월 /);
    });

    for (const [name, compared] of [
      ['비교한 공고가 있을 때', true],
      ['비교한 공고가 없을 때', false]
    ] as const)
      test(`월별 낙찰의 건수가 늦게 와도 그 아래의 단추와 표는 처음 자리에 그대로 있다 (${name})`, async ({
        page
      }) => {
        const trend = tile(page, 'trend');
        await openResults(page);
        const { promise: held, resolve: release } = Promise.withResolvers<void>();
        await page.route('**/api/v1/me/value-method-wins*', async (route) => {
          const response = await route.fetch();
          const body = await response.text();
          await held;
          await route
            .fulfill({
              response,
              body: compared ? body : body.replaceAll(/"compared":\d+/g, '"compared":0')
            })
            .catch(() => undefined);
        });
        const shifted = await pressAt(page, trend, 1);
        const below = trend.locator('[data-slot="wide-tools"], [data-slot="tile-sheet-scroll"]');
        await expect(below).toHaveCount(2);
        await settled(page);
        const topsOf = () =>
          below.evaluateAll((all) =>
            all.map((node) => Math.round(node.getBoundingClientRect().top))
          );
        const before = await topsOf();
        await page.waitForTimeout(PAST_INPUT_MS);
        release();
        await resultsReady(page);
        await expect(trend.locator('thead button[aria-pressed="true"]')).toHaveCount(1);
        await expect(trend.getByText(/^비교한 공고 [\d,]+건에서/).first()).toBeVisible({
          visible: compared
        });
        expect(await topsOf()).toEqual(before);
        expect(await shifted()).toBeLessThan(0.001);
      });

    test('막대를 두 번 이어 눌러도 둘째 누름이 펼친 표의 다른 달을 고르지 않는다', async ({
      page
    }) => {
      const trend = tile(page, 'trend');
      await openResults(page);
      await picks(trend).nth(1).dblclick();
      await resultsReady(page);
      await expect(trend).toHaveAttribute('data-expanded', 'true');
      await expect(page).toHaveURL(/m=2026-02/);
    });

    test('막대를 누른 채 밖으로 나가 놓으면 칸이 열리지 않고, 읽기 도구에 없는 자리에 초점이 남지 않는다', async ({
      page
    }) => {
      const trend = tile(page, 'trend');
      await openResults(page);
      const spot = (await picks(trend).nth(1).boundingBox())!;
      await page.mouse.move(spot.x + spot.width / 2, spot.y + spot.height / 2);
      await page.mouse.down();
      await page.mouse.move(spot.x + spot.width / 2, 4);
      await page.mouse.up();
      await expect(page.locator('[data-expanded]')).toHaveCount(0);
      expect(
        await page.evaluate(() => document.activeElement?.getAttribute('data-slot') ?? null)
      ).not.toBe('tile-pick');
    });

    test('넣은 공고의 줄을 누르면 그 공고가 골라진 채 보이는 자리에서 펼쳐진다', async ({
      page
    }) => {
      const mylist = tile(page, 'mylist');
      const rows = mylist.locator('tr[data-picked]');
      await openResults(page);
      const seen = await pressable(mylist);
      expect(seen.length).toBeGreaterThan(1);
      for (const index of [seen[1]!, seen.at(-1)!]) {
        const text = await textOfRow(mylist, index);
        const shifted = await pressAt(page, mylist, index);
        await resultsReady(page);
        // 높은 창에서는 나머지 줄이 곧 붙는다. 그 사이에 단추가 보였다가 아래로 밀려나지 않는다.
        await expect(mylist.getByRole('button', { name: '더 보기' })).toHaveCount(0);
        const picked = mylist.locator('tr[data-picked="true"]');
        await expect(picked).toHaveCount(1);
        await expect(rows.nth(index)).toHaveAttribute('data-picked', 'true');
        const school = (await picked.locator('a').first().textContent())!.trim();
        expect(text.startsWith(school)).toBe(true);
        expect(await isInRoom(picked)).toBe(true);
        expect(await shifted()).toBeLessThan(0.001);
        await page.keyboard.press('Escape');
        await settled(page);
      }
      await pressResultTile(page, 'mylist');
      await resultsReady(page);
      await expect(rows.first()).toHaveAttribute('data-picked', 'true');
    });

    test('업체 순위의 줄을 누르면 그 업체가 골라진 채 보이는 자리에서 펼쳐진다', async ({
      page
    }) => {
      const taker = tile(page, 'taker');
      const picked = taker.locator('[data-slot="tile-side"] [aria-pressed="true"]');
      await openResults(page);
      const seen = await pressable(taker);
      expect(seen.length).toBeGreaterThan(1);
      const index = seen.at(-1)!;
      const row = await textOfRow(taker, index);
      const shifted = await pressAt(page, taker, index);
      await resultsReady(page);
      const name = (await picked.locator('.truncate').textContent())!.replace(' 내 사업장', '');
      expect(row).toContain(`위 ${name}`);
      await expect(taker.locator('[data-slot="tile-sheet"] h3')).toContainText(name);
      expect(await isInRoom(picked)).toBe(true);
      expect(await shifted()).toBeLessThan(0.001);

      await page.keyboard.press('Escape');
      await settled(page);
      await pressResultTile(page, 'taker');
      await resultsReady(page);
      await expect(
        taker.locator('[data-slot="tile-side"] ol > li').first().locator('[aria-pressed="true"]')
      ).toHaveCount(1);
    });

    test('홈의 순위 줄과 놓쳤지만 막대도 누른 업체와 달이 골라진 채 펼쳐진다', async ({ page }) => {
      await openHome(page);
      const rank = frame(page, 'rank');
      const lines = (await pressable(rank)).slice(-2);
      expect(lines).toHaveLength(2);
      let shifted = await watchShifts(page);
      // 마지막 줄은 열 곳 아래의 내 사업장이다. 펼친 판에서는 목록 아래 `내 사업장 순위`에 있다.
      for (const index of lines) {
        const row = await textOfRow(rank, index);
        shifted = await pressAt(page, rank, index);
        await homeReady(page);
        const picked = rank
          .locator('[data-slot="tile-sheet"]')
          .locator('[aria-pressed="true"], li[aria-current="true"]');
        await expect(picked).toHaveCount(1);
        const name = (await picked.locator('.truncate').first().textContent())!.trim();
        expect(row).toContain(name);
        await expect(rank.getByRole('link', { name: `${name} 보기` })).toBeVisible();
        expect(await isInRoom(picked)).toBe(true);
        expect(await shifted()).toBeLessThan(0.001);
        await page.keyboard.press('Escape');
        await settled(page);
      }

      const missed = frame(page, 'missed');
      const bars = await pressable(missed);
      // 휴대폰의 막대는 손가락으로 고르기에 너무 좁아 누르면 칸만 열린다.
      if (viewport.width < 768) {
        expect(bars).toEqual([]);
        await missed.locator('[data-slot="month-bars"]').click({ force: true });
        await expect(missed).toHaveAttribute('data-expanded', 'true');
        await expect(page).not.toHaveURL(/m=/);
        return;
      }
      const bar = bars.at(-2)!;
      const month = /^\d+월/.exec(await textOfRow(missed, bar))![0];
      shifted = await pressAt(page, missed, bar);
      await homeReady(page);
      await expect(page).toHaveURL(
        new RegExp(`m=2026-${month.replace('월', '').padStart(2, '0')}`)
      );
      await expect(
        missed.locator('[data-slot="tile-side"]').getByRole('button', { pressed: true })
      ).toHaveAccessibleName(new RegExp(`^${month} `));
      expect(await shifted()).toBeLessThan(0.001);

      await page.keyboard.press('Escape');
      await settled(page);
      await pressTile(page, 'missed');
      await expect(missed).toHaveAttribute('data-expanded', 'true');
    });
  });

test('월별 낙찰의 두 막대는 비교한 공고 안에서 센 수이고, 넣은 공고 전체의 낙찰은 표의 줄에 남는다', async ({
  page
}) => {
  const auctions = sourceOf(10);
  await openResults(page, { search: '?open=trend' });
  const trend = tile(page, 'trend');
  const cells = async (name: RegExp) =>
    (await trend.getByRole('row', { name }).locator('td').allTextContents()).map((text) =>
      text === '–' ? null : Number(text.replaceAll(',', ''))
    );
  const months = Array.from({ length: 12 }, (_, index) =>
    inSpan(auctions, `2026-${String(index + 1).padStart(2, '0')}`)
  );
  const counted = months.map((month) => recountMethod(month, 'selected'));
  const all = months.map((month) => recountSpan(month).won);
  // 값이 없는 공고에서 낙찰한 건이 있어야 두 기준이 다른 수가 된다.
  expect(counted.map(({ mine }) => mine)).not.toEqual(all);

  await expect(trend.locator('thead button')).toHaveCount(12);
  const names = await trend
    .locator('thead button')
    .evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label') ?? ''));
  expect(names.map((name) => [...name.matchAll(/([\d,]+)건/gu)].map((match) => match[1]))).toEqual(
    counted.map(({ compared, mine, won }) =>
      [compared, mine, won].map((count) => count.toLocaleString('ko-KR'))
    )
  );
  expect(await cells(/^실제 낙찰/)).toEqual(all);
  expect(await cells(/^비교한 공고 /)).toEqual(counted.map(({ compared }) => compared));
  expect(await cells(/^그중 실제 낙찰/)).toEqual(counted.map(({ mine }) => mine));
  expect(await cells(/^eatbid 추천/)).toEqual(counted.map(({ won }) => won));
});

test('스크롤 막대가 자리를 차지하는 좁은 창에서도 마지막 달의 숫자가 막대에 가리지 않는다', async ({
  page
}) => {
  for (const [width, height] of [
    [390, 844],
    [390, 640]
  ] as const) {
    await page.setViewportSize({ width, height });
    for (const search of ['&m=2026-12', '&m=2026']) {
      await openResults(page, { search: `?open=trend${search}` });
      const hidden = await tile(page, 'trend')
        .locator('[data-slot="trend-room"]')
        .evaluate((room) => {
          const last = room.querySelector('thead th:last-child')!.getBoundingClientRect();
          return last.right - (room.getBoundingClientRect().left + room.clientWidth);
        });
      expect(hidden, `${width}x${height}${search}`).toBeLessThanOrEqual(1);
    }
  }
});
