/**
 * @module 책임: 홈 `eatbid 값이었다면 낙찰` 칸에서 고른 달이 공고 목록과 결과 화면으로 이어지는지, 결과의 달마다 막대가 왼쪽 표와 같은 수를 말하는지(#1508) 실제 브라우저에서
 * 확인한다. 숫자는 원천 줄에서 다시 세어 견준다.
 */
import { expect, test, type Page, type Request, type Route } from '@playwright/test';

import {
  drawRows,
  frame,
  homeReady,
  openHome,
  pickBusiness,
  sheet,
  watchShifts
} from './support/home/home-page';
import {
  enteredBy,
  exactly,
  grouped,
  items,
  recountMethod,
  sourceOf
} from './support/home/recount';
import { openResults, resultsReady, tile } from './support/result-board/page';
import { fetchRoute } from './support/fetch-route';

// 시험 브라우저는 스크롤 막대를 숨긴다. PC의 크롬처럼 보이게 해야 막대가 생기며 아래가 밀리는 것을 잡는다.
test.use({
  viewport: { width: 1366, height: 633 },
  launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] }
});

// dev 서버는 처음 여는 화면을 그때 컴파일한다. 누른 뒤에 컴파일하면 주소가 5초 안에 바뀌지 않아(#1560) 도착 화면을 먼저 한 번 연다.
test.beforeAll(async ({ request }) => {
  await expect(await request.get('/results')).toBeOK();
});

const WINS = '**/api/v1/me/value-method-wins*';
/** 홈의 공고 목록이다. */
const COMPARED = '**/api/v1/me/result-auctions*';
/** 누른 뒤 500ms 안의 밀림은 CLS에서 빠진다. 답을 그보다 오래 붙잡아야 답이 들어오며 밀린 것을 센다. */
const PAST_INPUT_MS = 700;
/** 그 요청의 답을 붙잡아 둔다. 돌려준 함수를 부르면 보내고, 그 뒤로는 붙잡지 않는다. */
async function hold(page: Page, path: string, isHeld: (request: Request) => boolean) {
  const { promise: held, resolve: release } = Promise.withResolvers<void>();
  await page.route(path, async (route) => {
    if (isHeld(route.request())) await held;
    await route.fallback().catch(() => undefined);
  });
  return release;
}
/** 달 하나를 물었으면 그달이고, 1년을 물었으면 null이다. */
const monthOfRequest = (request: Request) => {
  const { searchParams } = new URL(request.url());
  const month = searchParams.get('fromMonth');
  return month === searchParams.get('throughMonth') ? month : null;
};
const inMonth = (auctions: ReturnType<typeof sourceOf>, month: string) =>
  recountMethod(
    auctions.filter(({ day }) => day.startsWith(month)),
    'selected'
  );

const side = (page: Page) => frame(page, 'missed').locator('[data-slot="tile-side"]');
const monthButton = (page: Page, month: number) =>
  side(page).getByRole('button', { name: new RegExp(`^${month}월 `) });
/** `eatbid 값만 낙찰` 묶음의 단추다. 목록도 이 묶음이다. */
const eatbidOnly = (page: Page) =>
  frame(page, 'missed')
    .getByRole('group', { name: '내 값과 eatbid 값 비교' })
    .getByRole('button')
    .first();
const eatbidOnlyText = (count: number) => `eatbid 값만 낙찰${grouped(count)}`;
/** 표에 지금 붙은 공고들의 달이다. 표는 보이는 줄부터 이어 그리므로 목록 전체의 달은 `listsAll`이 본다. */
const drawnMonths = (page: Page) =>
  frame(page, 'missed')
    .locator('[data-slot="tile-sheet"] tbody tr')
    .evaluateAll((rows) => [
      ...new Set(rows.map((row) => /(\d+)\.\d+/.exec(row.querySelector('th')!.textContent!)![1]))
    ]);
/** 표가 말하는 전체 건수(머리 한 줄을 더해 센다)를 견주고, 끝까지 내려 그만큼 줄이 서는지와 모두 그달의 것인지 본다. */
async function listsAll(page: Page, count: number, month: number) {
  await expect(sheet(page).getByRole('table')).toHaveAttribute('aria-rowcount', String(1 + count));
  await drawRows(page, count);
  expect(await drawnMonths(page)).toEqual([String(month)]);
}

test.describe('홈에서 고른 달', () => {
  test('막대를 누르면 묶음의 건수와 목록이 그달의 것이 되고, 자세히 보기로 간 결과도 같은 달과 사업장이다', async ({
    page
  }) => {
    const october = inMonth(enteredBy(sourceOf(10), ['304', '310']), '2026-10');
    await openHome(page, { search: '?open=missed&biz=304,310' });
    await monthButton(page, 10).click();
    await listsAll(page, october.missedWon, 10);
    await expect(eatbidOnly(page)).toHaveText(eatbidOnlyText(october.missedWon));
    await expect(side(page)).toContainText(`10월, 비교한 공고 ${items(october.compared)} 기준`);

    await side(page).getByRole('link', { name: '결과 화면에서 자세히 보기' }).click();
    await expect(page).toHaveURL(/\/results\?m=2026-10&open=model&biz=304(,|%2C)310$/);
    await resultsReady(page);
    await expect(
      tile(page, 'model').getByRole('button', { name: /^eatbid 값만 낙찰/ })
    ).toContainText(exactly(october.missedWon));

    await page.goBack();
    await homeReady(page);
    await expect(monthButton(page, 10)).toHaveAttribute('aria-pressed', 'true');
    await listsAll(page, october.missedWon, 10);
  });

  test('고른 달을 다시 누르면 1년으로 돌아오고, 앞서 읽은 1년의 목록은 다시 읽지 않는다', async ({
    page
  }) => {
    const asked: (string | null)[] = [];
    page.on('request', (request) => {
      if (request.url().includes('result-auctions')) asked.push(monthOfRequest(request));
    });
    const year = recountMethod(sourceOf(10), 'selected');
    await openHome(page, { search: '?open=missed' });
    expect(asked.every((month) => month === null)).toBe(true);
    asked.length = 0;
    await monthButton(page, 9).click();
    await expect(page).toHaveURL(/m=2026-09/);
    await expect.poll(() => asked).toEqual(['2026-09']);
    await monthButton(page, 9).click();
    await expect(eatbidOnly(page)).toHaveText(eatbidOnlyText(year.missedWon));
    await expect(page).not.toHaveURL(/m=/);
    expect(asked).toEqual(['2026-09']);
  });

  test('여러 달을 빠르게 누르면 답이 늦게 온 앞 달이 아니라 마지막에 고른 달의 목록이 남는다', async ({
    page
  }) => {
    // 먼저 고른 두 달의 답이 마지막 달보다 늦게 온다.
    const release = await hold(page, COMPARED, (request) =>
      ['2026-07', '2026-08'].includes(monthOfRequest(request) ?? '')
    );
    await openHome(page, { search: '?open=missed' });
    for (const month of [7, 8, 10]) await monthButton(page, month).click();
    const october = inMonth(sourceOf(10), '2026-10');
    await expect.poll(() => drawnMonths(page)).toEqual(['10']);
    release();
    await homeReady(page);
    await listsAll(page, october.missedWon, 10);
    await expect(eatbidOnly(page)).toHaveText(eatbidOnlyText(october.missedWon));
  });

  test('새 달의 목록을 받는 동안 앞 목록이 그대로 있고 칸이 밀리지 않는다', async ({ page }) => {
    const release = await hold(page, COMPARED, (request) => monthOfRequest(request) !== null);
    await openHome(page, { search: '?open=missed' });
    const shifted = await watchShifts(page);
    const eatbidWins = side(page).locator('[data-slot="tile-facts"] dd').last();
    const before = await eatbidWins.boundingBox();
    const months = await drawnMonths(page);
    expect(months).not.toContain('2');
    const february = inMonth(sourceOf(10), '2026-02');
    await monthButton(page, 2).click();
    await page.mouse.move(2, 2);
    await expect(eatbidWins).toHaveText(items(february.won));
    await page.waitForTimeout(PAST_INPUT_MS);
    expect(await drawnMonths(page)).toEqual(months);
    release();
    await expect.poll(() => drawnMonths(page)).toEqual(['2']);
    await homeReady(page);
    expect((await eatbidWins.boundingBox())!.x).toBe(before!.x);
    expect(await shifted()).toBeLessThan(0.001);
    await listsAll(page, february.missedWon, 2);
  });

  test('달을 고른 채 사업장을 바꾸면 그 사업장의 같은 달을 보인다', async ({ page }) => {
    const own = inMonth(enteredBy(sourceOf(10), ['302']), '2026-10');
    await openHome(page, { search: '?open=missed&m=2026-10' });
    await pickBusiness(page, /들꽃축산/);
    await expect(side(page)).toContainText(`10월, 비교한 공고 ${items(own.compared)} 기준`);
    await homeReady(page);
    await expect(eatbidOnly(page)).toHaveText(eatbidOnlyText(own.missedWon));
    await listsAll(page, own.missedWon, 10);
    await expect(monthButton(page, 10)).toHaveAttribute('aria-pressed', 'true');
  });

  test('마우스를 한 달에 둔 채 자판으로 다른 달을 고르면 왼쪽 글도 고른 달을 따른다', async ({
    page
  }) => {
    await openHome(page, { search: '?open=missed' });
    await monthButton(page, 4).hover();
    await expect(side(page)).toContainText('4월, 비교한 공고');
    await monthButton(page, 10).focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/m=2026-10/);
    await expect(side(page)).toContainText('10월, 비교한 공고');
  });

  test('비교한 공고가 없는 달은 누를 수 없고 0건이라고 말하지 않는다', async ({ page }) => {
    await openHome(page, { account: '10-away', search: '?open=missed&m=2026-12' });
    const december = side(page).getByRole('button', { name: '12월 비교한 공고 없음' });
    await expect(december).toBeDisabled();
    await expect(december).toHaveText('12월');
    // 그런 달을 적은 주소는 1년으로 읽는다.
    await expect(side(page)).toContainText('최근 1년, 비교한 공고');
    await monthButton(page, 11).hover();
    await expect(side(page)).toContainText('11월, 비교한 공고');
    await december.hover();
    await expect(side(page)).toContainText('최근 1년, 비교한 공고');
  });
});

/** 합계 표의 `내가 넣은 값`과 고른 방식의 건수다. */
const totals = async (page: Page) => {
  const table = tile(page, 'model').locator('[data-slot="method-table"]');
  const count = async (row: string) =>
    Number((await table.locator(row).locator('td').first().textContent())!.replaceAll(',', ''));
  return [await count('tbody tr:first-child'), await count('tr[data-picked]')];
};
const strip = (page: Page) => tile(page, 'model').getByRole('table', { name: /낙찰 건수$/ });
/** 막대 판과 그 아래 공고 판의 자리다. */
const panelBoxes = (page: Page) =>
  tile(page, 'model')
    .locator('[data-slot="model-middle"] > section')
    .evaluateAll((panels) =>
      panels.map((panel) => Object.values(panel.getBoundingClientRect().toJSON()).join())
    );
/** 응답의 달을 모두 한 달 뒤로 옮긴다. 해가 막 바뀌어 마지막 해에 달이 하나뿐인 `전체`가 된다. */
const intoNewYear = (body: string) =>
  body.replaceAll(/"(20\d\d)-(\d\d)"/g, (_, year: string, month: string) =>
    month === '12'
      ? `"${Number(year) + 1}-01"`
      : `"${year}-${String(Number(month) + 1).padStart(2, '0')}"`
  );
/** 응답의 글을 고쳐 받은 `전체`를 연다. 첫 화면은 서버가 읽어 오므로 한 해를 연 뒤 기간을 바꿔 브라우저가 묻게 한다. */
async function openChangedAll(page: Page, change: (body: string) => string) {
  await openResults(page, { search: '?open=model&m=2026' });
  await page.route(WINS, async (route: Route) => {
    const response = await fetchRoute(route);
    await route.fulfill({ response, body: change(await response.text()) });
  });
  await page.getByRole('button', { name: '전체', exact: true }).click();
  await expect(strip(page).locator('[data-slot="strip-year"]').first()).toBeVisible();
  await resultsReady(page);
}
const stripSums = (page: Page) =>
  strip(page)
    .locator('tbody tr')
    .evaluateAll((rows) =>
      rows
        .slice(0, 2)
        .map((row) =>
          [...row.querySelectorAll('td')].reduce(
            (sum, { textContent }) =>
              sum + (textContent === '–' ? 0 : Number(textContent!.replaceAll(',', ''))),
            0
          )
        )
    );

test.describe('결과의 달마다 막대', () => {
  for (const { name, open, lastYear } of [
    { name: '한 해', open: (page: Page) => openResults(page, { search: '?open=model&m=2026' }) },
    {
      name: '전체',
      open: (page: Page) => openResults(page, { search: '?open=model&m=all' }),
      lastYear: '12'
    },
    {
      name: '해가 막 바뀐 전체',
      open: (page: Page) => openChangedAll(page, intoNewYear),
      lastYear: '1'
    }
  ])
    test(`${name}의 달을 모두 더하면 합계 표와 같고, 방식과 사업장을 바꿔도 같은 자리에서 함께 바뀐다`, async ({
      page
    }) => {
      await open(page);
      const years = strip(page).locator('[data-slot="strip-year"]');
      if (lastYear === undefined) await expect(years).toHaveCount(0);
      else await expect(years.last()).toHaveAttribute('colspan', lastYear);
      const shifted = await watchShifts(page);
      const seen = [await stripSums(page)];
      expect(seen[0]).toEqual(await totals(page));
      const boxes = await panelBoxes(page);
      expect(boxes).toHaveLength(2);

      await tile(page, 'model').getByRole('button', { name: /^V6/ }).click();
      await resultsReady(page);
      seen.push(await stripSums(page));
      expect(seen[1]).toEqual(await totals(page));
      expect(await panelBoxes(page)).toEqual(boxes);

      const release = await hold(page, WINS, () => true);
      await pickBusiness(page, /들꽃축산/);
      await expect(tile(page, 'model').locator('[data-slot="strip-wait"]')).toBeVisible();
      expect(await panelBoxes(page)).toEqual(boxes);
      await page.waitForTimeout(PAST_INPUT_MS);
      release();
      await resultsReady(page);
      seen.push(await stripSums(page));
      expect(seen[2]).toEqual(await totals(page));
      expect(seen[2]![0]).toBeLessThan(seen[1]![0]!);

      expect(new Set(seen.map(String)).size).toBe(3);
      expect(await panelBoxes(page)).toEqual(boxes);
      expect(await shifted()).toBeLessThan(0.001);
    });

  test('응답에 앞쪽 달이 빠진 긴 기간이면 몇 달의 막대인지 제목과 표 이름이 말한다', async ({
    page
  }) => {
    await openChangedAll(page, (body) => {
      const response = JSON.parse(body);
      for (const { figures } of response.methods) figures.compared += 500;
      return JSON.stringify(response);
    });
    const months = await strip(page).locator('thead tr:last-child th').count();
    const title = `최근 ${months - 1}달 낙찰 건수`;
    await expect(tile(page, 'model').getByRole('heading', { name: title })).toBeVisible();
    await expect(strip(page)).toHaveAccessibleName(title);
  });

  test('달이 넘치면 마지막 달까지 온전한 열만 보이고, 창의 폭이 바뀌어도 그대로다', async ({
    page
  }) => {
    await openResults(page, { search: '?open=model&m=all' });
    for (const [width, height, shown] of [
      [1366, 633, 12],
      [820, 1180, 12],
      [390, 844, 8]
    ] as const) {
      await page.setViewportSize({ width, height });
      const spans = () =>
        strip(page).evaluate((table) => {
          const room = table.parentElement!.getBoundingClientRect();
          const [name, ...months] = [...table.querySelectorAll('thead tr:last-child th')].map(
            (cell) => cell.getBoundingClientRect()
          );
          const seen = months.filter(({ right }) => right > name!.right + 1);
          return {
            shown: seen.length,
            cut: Math.round(name!.right - seen[0]!.left),
            past: Math.round(seen.at(-1)!.right - room.right)
          };
        });
      await expect.poll(spans, `${width}`).toEqual({ shown, cut: 0, past: 0 });
    }
  });

  test('결과를 고르는 칩의 줄 수는 건수의 자릿수가 아니라 창의 폭만 따른다', async ({ page }) => {
    const chips = tile(page, 'model').getByRole('group', { name: '결과' }).getByRole('button');
    const rows = async (search: string) => {
      await openResults(page, { search });
      const counted: number[] = [];
      for (const width of [1366, 1280, 1024, 430, 390]) {
        await page.setViewportSize({ width, height: 768 });
        counted.push(
          await chips.evaluateAll(
            (all) => new Set(all.map((chip) => Math.round(chip.getBoundingClientRect().y))).size
          )
        );
      }
      return counted;
    };
    // 세 자리 건수가 서는 한 해와, 한두 자리 건수뿐인 한 사업장의 한 달이다.
    expect(await rows('?open=model&m=2026')).toEqual([1, 2, 1, 2, 2]);
    expect(await rows('?open=model&m=2026-12&biz=302')).toEqual([1, 2, 1, 2, 2]);
  });

  test('통째로 스크롤하는 좁은 칸은 마지막 판에서 끝난다', async ({ page }) => {
    await page.setViewportSize({ width: 820, height: 1180 });
    await openResults(page, { search: '?open=model&m=2026' });
    await expect(tile(page, 'model').getByRole('button', { name: '더 보기' })).toBeAttached();
    const beyond = () =>
      tile(page, 'model')
        .locator('[data-slot="tile-full"]')
        .evaluate((full) => {
          full.scrollTop = full.scrollHeight;
          const last = Math.max(
            ...[...full.querySelectorAll('[data-slot="tile-sheet"]')].map(
              (sheet) => sheet.getBoundingClientRect().bottom
            )
          );
          return Math.round(full.getBoundingClientRect().bottom - last);
        });
    expect(await beyond()).toBeLessThan(24);
  });

  test('비교한 공고가 없는 달은 막대가 없고 0건이라고 말하지 않는다', async ({ page }) => {
    await openResults(page, { account: '10-away', search: '?open=model&m=2026' });
    const cells = strip(page).locator('tbody td:last-child');
    await expect(cells).toHaveText(['–', '–', '–']);
    await expect(
      strip(page).getByRole('columnheader', { name: '12월' }).locator('[data-slot="column-lane"]')
    ).toHaveCount(0);
  });

  test('달 하나를 보면 왼쪽 표가 곧 그달이라 막대를 세우지 않는다', async ({ page }) => {
    await openResults(page, { search: '?open=model&m=2026-10' });
    await expect(tile(page, 'model').locator('[data-slot="method-table"]')).toBeVisible();
    await expect(strip(page)).toHaveCount(0);
  });
});
