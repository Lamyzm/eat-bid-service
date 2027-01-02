/**
 * @module 책임: 넣을 공고(`/work`, #1249)가 공고 0건, 넣은 기록 없음, 사업장 없음, 이용권 없음, 수집 늦음과 읽기 하나씩의 실패를 서로 다른 모습으로 말하고, 실패한
 * 자리만 다시 시도를 내며, 기본 거름을 모를 때 전국 목록으로 몰래 넓히지 않는지를 실제 브라우저에서 확인한다.
 */
import { expect, test, type Page, type Route } from '@playwright/test';

import {
  card,
  chip,
  expectTotal,
  items,
  openConditions,
  openWork,
  option,
  RECENT,
  recount,
  rows,
  signInWork,
  tile,
  total,
  workReady
} from './support/work/work-page';
import { fetchRoute } from './support/fetch-route';
import { shiftClock } from './support/clock-shift.mjs';
import { collectConsoleErrors } from './support/screen-checks';

test.use({ viewport: { width: 1366, height: 633 } });

const RETRY = { name: '다시 시도' } as const;
/** 읽기를 몇 번 다시 부른 뒤에야 실패로 본다. */
const GIVEN_UP = { timeout: 20_000 } as const;

/** 브라우저의 시계가 서버보다 앞서면 서버가 읽은 답이 이미 낡아, 화면은 첫 그림과 함께 뒤에서 다시 읽는다. 열어 둔 지 오래된 화면으로 돌아왔을 때도 같다. */
const rereadAtOnce = (page: Page) => page.addInitScript(shiftClock, 600_000);

const visit = async (page: Page, account: string) => {
  await signInWork(page, account);
  await page.goto('/work');
};

test('마감 전 공고가 하나도 없으면 조건 탓으로 말하지 않는다', async ({ page }) => {
  await openWork(page, { account: '3-empty' });
  await expect(tile(page, 'list')).toContainText('진행 중인 공고가 없어요');
  await expect(tile(page, 'list')).not.toContainText('조건에 맞는');
  await expect(page.getByRole('button', RETRY)).toHaveCount(0);
});

for (const account of ['3-zero', '1-zero', '0'])
  test(`${account} 계정은 최근 넣은 지역이 없어 전국 공고를 보고 최근 넣은 칩이 없다`, async ({
    page
  }) => {
    await openWork(page, { account });
    await expect(chip(page, 'recent')).toHaveCount(0);
    await expectTotal(page, {});
    await expect(total(page)).toHaveText(`전국 공고 ${items(recount({}).length)}`);
    await page.getByRole('button', { name: '지역 고르기', exact: true }).click();
    await expect(tile(page, 'area')).toHaveAttribute('data-expanded');
  });

test('걸린 조건이 없으면 지역 칸의 조건 줄에 넘기는 단추가 뜨지 않는다', async ({ page }) => {
  await openWork(page, { account: '3-zero', search: '?open=area' });
  const row = page.locator('#main-content').getByRole('group', { name: '조건', exact: true });
  await expect(row).toBeAttached();
  await expect(row.getByRole('button')).toHaveCount(0);
  // 단추는 끝의 표지가 줄 밖에 있으면 뜬다. 뜨기 전에 지나치지 않도록 표지의 자리를 먼저 본다.
  const endOffset = await row.evaluate(
    (node) =>
      (node.lastElementChild?.getBoundingClientRect().left ?? Number.NEGATIVE_INFINITY) -
      node.getBoundingClientRect().left
  );
  expect(endOffset).toBeGreaterThanOrEqual(0);
  await expect(page.getByRole('button', { name: '다음 조건 보기' })).toHaveCount(0);
});

test('값을 묻는 사이 마감된 공고는 그 줄과 카드에서 마감이나 취소라고 말하고 다른 줄의 값은 그대로다', async ({
  page
}) => {
  let gone = '';
  await signInWork(page, '3');
  await page.route('**/notice-values?*', async (route) => {
    const response = await fetchRoute(route);
    const body = (await response.json()) as { rows: { auctionId: string }[] };
    gone ||= body.rows[1]!.auctionId;
    await route.fulfill({
      response,
      json: {
        ...body,
        rows: body.rows.filter(({ auctionId }) => auctionId !== gone)
      }
    });
  });
  await page.goto('/work');
  await workReady(page);
  const opener = page.locator(`[data-notice="${gone}"]`);
  const row = rows(page).filter({ has: opener });
  await expect(row.locator('[data-slot="notice-marks"]')).toHaveText('마감·취소');
  await expect(rows(page).getByText('마감·취소').filter({ visible: true })).toHaveCount(1);
  await opener.click();
  await expect(card(page)).toContainText('마감됐거나 취소된 공고예요');
});

test('넣은 것을 확인한 공고에만 넣음이 붙고, 넣은 기록이 늦게 오는 동안 추천을 먼저 세웠다가 바꾸지 않는다', async ({
  page
}) => {
  const held = Promise.withResolvers<void>();
  const entered: { auctionId: string; businessIds: string[] }[] = [];
  await signInWork(page, '3');
  await page.route('**/me/entered-auctions*', async (route) => {
    const response = await fetchRoute(route);
    entered.push(...((await response.json()) as { auctions: typeof entered }).auctions);
    await held.promise;
    await route.fulfill({ response });
  });
  await page.goto('/work');
  await expect(rows(page).nth(5)).toBeVisible();
  const first = rows(page).locator('[data-slot="notice-marks"]').first();
  await expect(first.locator('[data-slot="skeleton"]')).toBeVisible();
  await expect(page.locator('#main-content [data-mark]:not(i)')).toHaveCount(0);
  await expect(card(page).locator('[data-slot="value-main"]')).toHaveCount(0);
  const boxes = () =>
    rows(page).evaluateAll((nodes) =>
      nodes.map((node) => node.getBoundingClientRect().toJSON() as DOMRect)
    );
  const before = await boxes();

  held.resolve();
  await workReady(page);
  expect(await boxes()).toEqual(before);
  const ids = await rows(page)
    .locator('[data-notice]')
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-notice')!));
  const marked = await rows(page)
    .filter({ has: page.locator('[data-mark="entered"]') })
    .locator('[data-notice]')
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-notice')!));
  const expected = ids.filter((id) => entered.some(({ auctionId }) => auctionId === id));
  expect(marked).toEqual(expected);
  expect(expected.length, '넣지 않은 것으로 보이는 줄도 있다').toBeLessThan(ids.length);
  expect(expected.length).toBeGreaterThan(0);
  await expect(tile(page, 'list')).not.toContainText(/안 넣음|넣지 않음/);
});

test('넣음은 읽기 전용 표시라 누르거나 체크하는 칸이 아니고, 넣은 기록이 없는 계정에는 하나도 없다', async ({
  page
}) => {
  await openWork(page, { account: '3' });
  const marks = rows(page).locator('[data-mark="entered"]');
  await expect(marks).not.toHaveCount(0);
  expect(
    await marks.evaluateAll((nodes) =>
      nodes.filter((node) => node.matches('[role], [tabindex]') || node.closest('button, a, label'))
    )
  ).toEqual([]);
  const list = tile(page, 'list');
  await expect(list.getByRole('checkbox')).toHaveCount(0);
  await expect(list.getByRole('switch')).toHaveCount(0);

  await openWork(page, { account: '3-zero' });
  await expect(rows(page).first()).toBeVisible();
  await expect(marks).toHaveCount(0);
});

test('eaT에서 돌아오면 넣은 공고를 다시 읽어 표시한다', async ({ page }) => {
  let back = false;
  await signInWork(page, '3');
  await page.route('**/me/entered-auctions*', async (route) => {
    const response = await fetchRoute(route);
    const body = (await response.json()) as object;
    await route.fulfill({ response, json: back ? body : { ...body, auctions: [] } });
  });
  await page.goto('/work');
  await workReady(page);
  const marks = rows(page).locator('[data-mark="entered"]');
  await expect(marks).toHaveCount(0);
  const shown = await card(page).locator('h3').innerText();
  back = true;
  await page.evaluate(() => window.dispatchEvent(new Event('visibilitychange')));
  await expect(marks).not.toHaveCount(0);
  // 보던 공고가 다른 공고로 바뀌지 않는다.
  await expect(card(page).locator('h3')).toHaveText(shown);
});

test('넣은 공고를 못 읽으면 표시만 빠지고 목록과 추천은 그대로 선다', async ({ page }) => {
  await signInWork(page, '3');
  await page.route('**/me/entered-auctions*', (route) => route.abort());
  await page.goto('/work');
  await expect(card(page).locator('[data-slot="value-main"]')).toContainText('%', GIVEN_UP);
  await expect(rows(page).first()).toBeVisible();
  await expect(rows(page).locator('[data-mark="entered"]')).toHaveCount(0);
});

test('이용권이 없으면 목록은 그대로 서고 값만 가려지며, 가린 자리에 실제 값이 없다', async ({
  page
}) => {
  await openWork(page, { account: '3-nopass' });
  const passMissing = page.locator('#main-content [data-slot="pass-missing"]');
  await expect(passMissing).toContainText('이용권이 있으면 eatbid 추천을 볼 수 있어요');
  await expect(passMissing.getByRole('link', { name: '이용권 보기' })).toHaveAttribute(
    'href',
    '/account'
  );
  const locked = rows(page).locator('[data-slot="locked-percent"]');
  expect(await locked.count()).toBeGreaterThan(50);
  expect(new Set(await locked.allTextContents())).toEqual(new Set(['90.000']));
  // 가린 자리 말고 숫자가 선 곳은 내가 넣은 값뿐이다.
  await expect(rows(page).locator('li[data-mark="offer"]')).toHaveCount(0);
  // 처음 선 공고는 가려진 값이 있는 공고다.
  const main = card(page).locator('[data-slot="value-main"]');
  await expect(main).toContainText('이용권 없음');
  await expect(main.locator('[data-slot="locked-percent"]')).toHaveText('90.000%');
  await expect(card(page).getByRole('button', { name: /복사$/ })).toHaveCount(0);
});

test('이용권이 없으면 응답과 화면 어디에도 이용권이 있을 때 보이던 값이 없다', async ({ page }) => {
  const bodies: string[] = [];
  page.on('response', async (response) => {
    if (!response.url().includes('/api/')) return;
    bodies.push(await response.text().catch(() => ''));
  });
  await openWork(page, { account: '3' });
  const values = bodies.filter((body) => body.includes('"baseRelativeRate"'));
  // 값(%)은 표의 칸으로 앞 시험이 본다.
  const amounts = [
    ...new Set(
      values.flatMap((body) =>
        [...body.matchAll(/"position":\{"amount":\{"amount":"(\d{6,})/g)].map(
          ([, amount]) => amount ?? ''
        )
      )
    )
  ];
  expect(amounts.length).toBeGreaterThan(50);

  bodies.length = 0;
  // 내가 넣은 금액은 이용권과 상관없이 보인다. 추천대로 넣은 금액과 새어 나온 값을 가리려고 넣은 기록을 비운다.
  await page.route(
    (url) => url.pathname.endsWith('/me/entered-auctions'),
    async (route) => {
      const response = await fetchRoute(route);
      return route.fulfill({ response, json: { ...(await response.json()), auctions: [] } });
    }
  );
  await openWork(page, { account: '3-nopass' });
  const html = await (await page.request.get('/work')).text();
  const seen = [...bodies, html, await page.content()].join('\n');
  expect(bodies.some((body) => body.includes('"no-pass"'))).toBe(true);
  expect(seen).not.toContain('"baseRelativeRate"');
  // 개발 서버의 HTML에는 실행 시각처럼 긴 숫자가 많아 그 가운데 토막이 금액과 우연히 같을 수 있다. 앞뒤로 숫자가 이어지지 않는 것만 금액이다.
  const hasNumber = (written: string) => new RegExp(`(?<!\\d\\.?)${written}(?!\\d)`).test(seen);
  expect(
    amounts.filter(
      (amount) => hasNumber(amount) || hasNumber(Number(amount).toLocaleString('ko-KR'))
    )
  ).toEqual([]);
});

test('수집이 늦으면 표지와 마지막 수집 시각을 말하고 목록은 그대로 둔다', async ({ page }) => {
  await openWork(page, { account: '3-late' });
  await expect(page.locator('#main-content [data-slot="late-mark"]')).toHaveText(
    /수집 늦음.*마지막 수집 .*\d{2}:\d{2}/
  );
  await expect(rows(page).first()).toBeVisible();
});

test('넣은 기록이 없는 계정이 100건 넘는 전국 공고를 처음 열어도 서버와 브라우저의 첫 그림이 같다', async ({
  page
}) => {
  const consoleErrors = collectConsoleErrors(page);
  await rereadAtOnce(page);
  await openWork(page, { account: '10-zero' });
  await expect(rows(page)).toHaveCount(100);
  consoleErrors.expectNone();
});

test('사업장별 추천과 넣은 기록이 목록보다 먼저 와 있어도 서버와 브라우저의 첫 그림이 같다', async ({
  page
}) => {
  const consoleErrors = collectConsoleErrors(page);
  const answers = new Map<string, Parameters<Route['fulfill']>[0]>();
  // 첫 방문의 답을 두었다가 다음 방문부터 곧바로 준다. 서버가 빠르면 큰 칸을 이어받기 전에 답이 와 있다.
  await page.route('**/api/v1/me/**', async (route) => {
    const url = route.request().url();
    const kept = answers.get(url);
    if (kept !== undefined) return route.fulfill(kept);
    const response = await fetchRoute(route);
    const answer = { response, body: await response.body() };
    answers.set(url, answer);
    await route.fulfill(answer);
  });
  await openWork(page);
  for (let visit = 0; visit < 3; visit += 1) {
    await expect(card(page)).toContainText('원');
    await page.reload();
    await workReady(page);
  }
  consoleErrors.expectNone();
});

test('첫 쪽을 뒤에서 다시 읽는 사이 끝까지 내려도, 그 읽기가 끝나면 다음 쪽이 이어진다', async ({
  page
}) => {
  const asked = Promise.withResolvers<void>();
  const held = Promise.withResolvers<void>();
  await rereadAtOnce(page);
  await signInWork(page, '10-zero');
  await page.route(
    (url) => url.pathname.endsWith('/api/v1/auctions') && !url.searchParams.has('cursor'),
    async (route) => {
      asked.resolve();
      await held.promise;
      return route.fallback();
    }
  );
  await page.goto('/work');
  await workReady(page);
  await asked.promise;
  const more = tile(page, 'list').getByRole('button', { name: '더 보기' });
  await more.scrollIntoViewIfNeeded();
  // 뒤에서 다시 읽는 것은 다음 쪽을 읽는 것이 아니므로 단추는 그대로다. 눌러도 잊지 않는다.
  await expect(more).not.toHaveAttribute('aria-busy', 'true');
  await more.click();
  await expect(rows(page)).toHaveCount(100);
  held.resolve();
  await expect(rows(page)).not.toHaveCount(100);
});

test('이어 읽던 자리가 사라지면 다시 시도로 첫 쪽부터 다시 읽어 이어진다', async ({ page }) => {
  // 첫 쪽을 다시 읽기 전에는 다음 쪽이 늘 실패한다. 다시 읽는 중에 옛 자리를 또 물으면 그 읽기가 취소돼 끝내 이어지지 않는다.
  let failed = false;
  let reread = false;
  await page.route(
    (url) => url.pathname.endsWith('/api/v1/auctions'),
    async (route) => {
      const next = new URL(route.request().url()).searchParams.has('cursor');
      if (next && !reread) {
        failed = true;
        return route.fulfill({ status: 503 });
      }
      const response = await fetchRoute(route);
      await new Promise((resolve) => setTimeout(resolve, 300));
      if (!next && failed && route.request().failure() === null) reread = true;
      return route.fulfill({ response });
    }
  );
  await openWork(page, { search: '?item=all' });
  await expect(rows(page)).toHaveCount(100);
  await rows(page).last().scrollIntoViewIfNeeded();
  const alert = page.getByText('공고를 더 불러오지 못했어요');
  await expect(alert).toBeVisible();
  await tile(page, 'list').getByRole('button', { name: '다시 시도' }).click();
  await expect(rows(page)).not.toHaveCount(100);
  await expect(alert).toHaveCount(0);
});

test('목록만 못 읽으면 그 자리만 다시 시도를 내고, 이어지면 목록이 선다', async ({ page }) => {
  let cut = true;
  await signInWork(page, '3');
  await page.route('**/api/v1/auctions?*', (route) =>
    cut ? route.fulfill({ status: 503 }) : route.fallback()
  );
  await page.goto('/work');
  // 첫 쪽은 서버가 읽어 보낸다. 브라우저가 다시 읽는 것은 조건을 바꾼 뒤부터다.
  await workReady(page);
  await openConditions(page);
  await option(page, 'rebid').click();
  await page.keyboard.press('Escape');
  const retry = tile(page, 'list').getByRole('button', RETRY);
  await expect(retry).toBeVisible(GIVEN_UP);
  await expect(rows(page)).toHaveCount(0);
  await expect(page.getByRole('button', RETRY)).toHaveCount(1);
  cut = false;
  await retry.click();
  await expect(rows(page).first()).toBeVisible();
  await expect(page.getByRole('button', RETRY)).toHaveCount(0);
});

test('서버가 목록을 못 읽은 첫 화면도 빈 목록으로 말하지 않는다', async ({ page }) => {
  await visit(page, '3-down');
  await expect(tile(page, 'list').getByRole('button', RETRY)).toBeVisible(GIVEN_UP);
  await expect(page.locator('#main-content')).not.toContainText('공고가 없어요');
});

test('값만 못 읽으면 줄은 불러오지 못했다고 말하고, 카드는 다시 시도를 내고 공고는 그대로 선다', async ({
  page
}) => {
  await visit(page, '3-novalue');
  await expect(card(page).getByRole('button', RETRY)).toBeVisible(GIVEN_UP);
  // 흰 상자 안의 글이 카드의 흰 글자색을 물려받으면 보이지 않는다.
  const box = card(page).locator('[data-failed] [data-slot="empty-state"]').first();
  await expect(box).toContainText('eatbid 값을 불러오지 못했어요');
  const { ink, ground } = await box.evaluate((node) => {
    const { color, backgroundColor } = getComputedStyle(node);
    return { ink: color, ground: backgroundColor };
  });
  expect(ink).not.toBe(ground);
  // 채울 줄이 없는 사업장 탭 대신 지난 기록이 선다.
  await expect(card(page).getByRole('tab', { name: /^사업장/ })).toHaveCount(0);
  await expect(card(page).getByRole('tab', { name: '지난 낙찰' })).toHaveAttribute(
    'aria-selected',
    'true'
  );
  await expect(rows(page)).toHaveCount(recount(RECENT).length);
  await expect(rows(page).first().locator('[data-slot="notice-marks"]')).toHaveText(
    '불러오지 못함'
  );
});

test('사업장 목록을 못 읽으면 넓은 창의 카드도 누구의 것인지 모르는 금액을 세우지 않는다', async ({
  page
}) => {
  await visit(page, '3-nofirm');
  await expect(card(page)).toContainText('사업장을 불러오지 못했어요', GIVEN_UP);
  await expect(card(page).getByRole('button', RETRY)).toBeVisible();
  // 아래의 지난 낙찰은 누구의 것도 아닌 공개된 결과라 사업장을 몰라도 그대로 선다.
  await expect(card(page).locator('[data-slot="value-main"]')).toHaveCount(0);
  await expect(card(page).locator('[data-slot="value-money"]')).toHaveCount(0);
  await expect(card(page).getByRole('button', { name: /복사$/ })).toHaveCount(0);
  await expect(rows(page).first()).toBeVisible();
});

test('최근 넣은 지역과 품목을 못 읽으면 전국 목록으로 넓히지 않고 다시 시도를 낸다', async ({
  page
}) => {
  await visit(page, '3-norecent');
  await expect(tile(page, 'list').getByRole('button', RETRY)).toBeVisible(GIVEN_UP);
  await expect(rows(page)).toHaveCount(0);
});

test('좁은 창에서는 다시 시도가 목록에만 서고, 읽지 못한 작은 칸은 수 자리를 비워 둔다', async ({
  page
}) => {
  await page.setViewportSize({ width: 900, height: 700 });
  await visit(page, '3-norecent');
  const retry = page.locator('#main-content').getByRole('button', RETRY);
  await expect(retry).toBeVisible(GIVEN_UP);
  await expect(tile(page, 'list').getByRole('button', RETRY)).toBeVisible();
  const asked = page.waitForRequest('**/api/v1/me/bid-history-summary*');
  await retry.click();
  await asked;
});

test('다른 학교의 기록을 읽는 동안 앞 학교의 지난 낙찰값을 새 학교의 것처럼 남기지 않는다', async ({
  page
}) => {
  let hold = false;
  const { promise: released, resolve: release } = Promise.withResolvers<void>();
  await signInWork(page, '3');
  await page.route('**/api/v1/organizations/*/rounds?*', async (route) => {
    if (hold) await released;
    await route.fallback();
  });
  await page.goto('/work');
  await workReady(page);
  await card(page).getByRole('tab', { name: '지난 낙찰' }).click();
  await workReady(page);
  const past = card(page).locator('[data-slot="place-plot"]');
  await expect(past).toBeVisible();
  const school = await card(page).locator('h3').innerText();
  hold = true;
  await rows(page).locator('[data-notice]').filter({ hasNotText: school }).first().click();
  await expect(card(page).locator('h3')).not.toHaveText(school);
  await expect(past).toHaveCount(0);
  await expect(
    card(page).locator('[data-slot="card-records"] [data-slot="skeleton"]')
  ).toBeVisible();
  release();
  await expect(past).toBeVisible();
});
