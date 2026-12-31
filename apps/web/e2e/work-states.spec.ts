/**
 * @module 책임: 넣을 공고(`/work`, #1249)가 공고 0건, 넣은 기록 없음, 사업장 없음, 이용권 없음, 수집 늦음과 읽기 하나씩의 실패를 서로 다른 모습으로 말하고, 실패한
 * 자리만 다시 시도를 내며, 기본 거름을 모를 때 전국 목록으로 몰래 넓히지 않는지를 실제 브라우저에서 확인한다.
 */
import { expect, test, type Page } from '@playwright/test';

import {
  card,
  chip,
  expectTotal,
  openWork,
  RECENT,
  recount,
  rows,
  signInWork,
  tile,
  workReady
} from './support/work/work-page';
import { fetchRoute } from './support/fetch-route';

test.use({ viewport: { width: 1366, height: 633 } });

const RETRY = { name: '다시 시도' } as const;
/** 읽기를 몇 번 다시 부른 뒤에야 실패로 본다. */
const GIVEN_UP = { timeout: 20_000 } as const;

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
    await expect(tile(page, 'list')).toContainText('전국 공고');
    await page.getByRole('button', { name: '지역 고르기', exact: true }).click();
    await expect(tile(page, 'area')).toHaveAttribute('data-expanded');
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
  await expect(row.locator('[data-column="value"]')).toHaveText('마감·취소');
  await expect(rows(page).getByText('마감·취소')).toHaveCount(1);
  await opener.click();
  await expect(card(page)).toContainText('마감됐거나 취소된 공고예요');
});

test('넣은 것을 확인한 공고에만 넣음이 붙고, 카드가 넣은 사업장을 말하며, 늦게 와도 줄과 카드의 값이 밀리지 않는다', async ({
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
  await workReady(page);
  const marks = rows(page).locator('[data-slot="notice-entered"]');
  const words = card(page).locator('[data-slot="card-entered"]');
  const boxes = () =>
    page.evaluate(() => [
      ...[
        ...document.querySelectorAll('[data-slot="notice-row"], [data-slot="card-body"] > *')
      ].map((node) => node.getBoundingClientRect().toJSON() as DOMRect),
      // 품목 글은 끝이 줄어들 수는 있어도 시작하는 자리는 그대로다.
      ...[...document.querySelectorAll('[data-slot="notice-subject"]')].map(
        (node) => node.getBoundingClientRect().left
      )
    ]);
  const ids = await rows(page)
    .locator('[data-notice]')
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-notice')!));
  const target = ids.find((id) => entered.some(({ auctionId }) => auctionId === id))!;
  await page.locator(`[data-notice="${target}"]`).click();
  await workReady(page);
  await expect(marks).toHaveCount(0);
  await expect(words).toHaveCount(0);
  const before = await boxes();

  held.resolve();
  const expected = ids.filter((id) => entered.some(({ auctionId }) => auctionId === id));
  await expect(marks).toHaveCount(expected.length);
  expect(expected.length, '넣지 않은 것으로 보이는 줄도 있다').toBeLessThan(ids.length);
  await expect(words).toContainText('넣은 사업장');
  const { businessIds } = entered.find(({ auctionId }) => auctionId === target)!;
  expect((await words.innerText()).split(',')).toHaveLength(businessIds.length);
  expect(await boxes()).toEqual(before);
  await expect(tile(page, 'list')).not.toContainText(/안 넣음|넣지 않음/);
  // 기록에 없는 줄은 넣었는지 모르는 줄이다. 넣음이라는 글이 표시 밖의 자리에 새지 않는다.
  await expect(rows(page).filter({ hasText: '넣음' })).toHaveCount(expected.length);
});

test('넣음은 읽기 전용 표시라 누르거나 체크하는 칸이 아니고, 넣은 기록이 없는 계정에는 하나도 없다', async ({
  page
}) => {
  await openWork(page, { account: '3' });
  const marks = rows(page).locator('[data-slot="notice-entered"]');
  await expect(marks).not.toHaveCount(0);
  await expect(marks.first()).toHaveText('넣음');
  expect(
    await marks.evaluateAll((nodes) =>
      nodes.filter((node) => node.matches('[role], [tabindex]') || node.closest('button, a, label'))
    )
  ).toEqual([]);
  const list = tile(page, 'list');
  await expect(list.getByRole('checkbox')).toHaveCount(0);
  await expect(list.getByRole('switch')).toHaveCount(0);
  await expect(list.getByRole('button', { name: /넣음/ })).toHaveCount(0);

  await openWork(page, { account: '3-zero' });
  await expect(rows(page).first()).toBeVisible();
  await expect(marks).toHaveCount(0);
  await expect(page.locator('[data-slot="card-entered"]')).toHaveCount(0);
  await expect(list).not.toContainText('넣음');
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
  const marks = rows(page).locator('[data-slot="notice-entered"]');
  await expect(marks).toHaveCount(0);
  back = true;
  await page.evaluate(() => window.dispatchEvent(new Event('visibilitychange')));
  await expect(marks).not.toHaveCount(0);
});

test('넣은 공고를 못 읽으면 표시만 빠지고 목록과 값은 그대로 선다', async ({ page }) => {
  await signInWork(page, '3');
  await page.route('**/me/entered-auctions*', (route) => route.abort());
  await page.goto('/work');
  await workReady(page);
  await expect(rows(page).first()).toBeVisible();
  await expect(page.locator('[data-slot="notice-entered"]')).toHaveCount(0);
  await expect(card(page).locator('[data-slot="card-values"]')).toBeVisible();
});

test('이용권이 없으면 목록은 그대로 서고 값만 가려지며, 가린 자리에 실제 값이 없다', async ({
  page
}) => {
  await openWork(page, { account: '3-nopass' });
  await expect(page.locator('#main-content')).toContainText(
    '이용권이 있으면 넣을 공고에 값이 나와요'
  );
  await expect(page.locator('#main-content').getByRole('link', { name: '내 계정' })).toBeVisible();
  const locked = rows(page).locator('[data-slot="value-locked"]');
  expect(await locked.count()).toBeGreaterThan(50);
  expect(new Set(await locked.locator('b').allTextContents())).toEqual(new Set(['90.000%']));
  await expect(
    rows(page)
      .locator('[data-column="value"]')
      .filter({ hasText: /9\d\.(?!000)\d{3}%/ })
  ).toHaveCount(0);
  // 하한율 88% 공고는 이용권이 있어도 값이 없다. 가려진 값이 있는 줄을 고른다.
  await rows(page)
    .filter({ has: page.locator('[data-slot="value-locked"]') })
    .first()
    .locator('[data-notice]')
    .click();
  await expect(card(page)).toContainText('이용권 없음');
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
  await chip(page, 'rebid').click();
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

test('값만 못 읽으면 표는 모름, 카드는 다시 시도를 내고 공고는 그대로 선다', async ({ page }) => {
  await visit(page, '3-novalue');
  await expect(card(page).getByRole('button', RETRY)).toBeVisible(GIVEN_UP);
  await expect(rows(page)).toHaveCount(recount(RECENT).length);
  await expect(rows(page).first().locator('[data-column="value"]')).toHaveText('모름');
});

test('최근 넣은 지역과 품목을 못 읽으면 전국 목록으로 넓히지 않고 다시 시도를 낸다', async ({
  page
}) => {
  await visit(page, '3-norecent');
  await expect(tile(page, 'list').getByRole('button', RETRY)).toBeVisible(GIVEN_UP);
  await expect(rows(page)).toHaveCount(0);
});

test('좁은 창에서도 읽지 못한 작은 칸의 다시 시도를 누르면 칸이 펼쳐지지 않고 다시 읽는다', async ({
  page
}) => {
  await page.setViewportSize({ width: 900, height: 700 });
  await visit(page, '3-norecent');
  const area = tile(page, 'area');
  const retry = area.getByRole('button', RETRY);
  await expect(retry).toBeVisible(GIVEN_UP);
  await retry.hover();
  await expect(area.locator('[data-slot="tile-body"]')).toHaveCSS('translate', '0px -2px');
  const asked = page.waitForRequest('**/api/v1/me/bid-history-summary*');
  await retry.click();
  await asked;
  await expect(area).not.toHaveAttribute('data-expanded');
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
  const past = card(page).locator('[data-slot="card-records"] h4');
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
