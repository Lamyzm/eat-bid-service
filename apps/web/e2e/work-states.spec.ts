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
    const response = await route.fetch();
    const body = (await response.json()) as { notices: { auctionAttemptId: string }[] };
    gone ||= body.notices[1]!.auctionAttemptId;
    await route.fulfill({
      response,
      json: {
        ...body,
        notices: body.notices.filter(({ auctionAttemptId }) => auctionAttemptId !== gone)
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
  // 원 금액은 자릿수가 길어 다른 숫자와 우연히 겹치지 않는다. 값(%)은 표의 칸으로 앞 시험이 본다.
  const amounts = [
    ...new Set(
      values.flatMap((body) =>
        [...body.matchAll(/"baseRelativeRate":\{[^}]*\},"amount":\{"amount":"(\d{6,})/g)].map(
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
  expect(
    amounts.filter(
      (amount) => seen.includes(amount) || seen.includes(Number(amount).toLocaleString('ko-KR'))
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
      const response = await route.fetch();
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
