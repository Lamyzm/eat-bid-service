/**
 * @module 책임: 휴대폰에서 넣을 공고(`/work`, #1557)의 첫 화면 — 사업장을 고르는 파란 칸, 줄마다의 값과 복사, 접어 둔 목록, 아래에서 올라오는 카드 — 이 한 사업장의 값을 서로
 * 똑같이 말하고, 누르는 동안 화면이 밀리지 않는지 실제 브라우저에서 확인한다.
 */
import { expect, test, type Page } from '@playwright/test';

import { fetchRoute } from './support/fetch-route';
import { watchShifts } from './support/home/home-page';
import { workBusinesses } from './support/work/account';
import {
  grouped,
  openWork,
  RECENT,
  recount,
  rows,
  signInWork,
  tile,
  workReady
} from './support/work/work-page';

test.use({ viewport: { width: 390, height: 844 } });

/** `time-policy.ts`의 `copiedMarkTime`이다. */
const COPIED_MARK = 1_800;

const head = (page: Page) => page.locator('#main-content [data-slot="phone-head"]');
const seen = (page: Page) => rows(page).filter({ visible: true });
const firmValue = (page: Page, index: number) =>
  seen(page).nth(index).locator('[data-slot="notice-firm"]');
const sheet = (page: Page) => page.locator('[data-notice-sheet]');

/** 줄에 적힌 %다. */
const percentOf = async (page: Page, index: number) =>
  /\d+\.\d+/.exec(await firmValue(page, index).innerText())![0];

/** 넣지 않았고 추천이 있는 첫 줄이다. */
async function firstOffer(page: Page): Promise<number> {
  const marks = await seen(page)
    .locator('[data-slot="firm-row-value"]')
    .evaluateAll((all) => all.map((node) => node.getAttribute('data-mark')));
  const index = marks.indexOf('offer');
  expect(index).toBeGreaterThanOrEqual(0);
  return index;
}

async function choose(page: Page, index: number): Promise<string> {
  await head(page).getByRole('button').click();
  const option = page
    .getByRole('radiogroup', { name: '사업장' })
    .getByRole('radio')
    .filter({ hasText: /\S/ })
    .nth(index);
  const name = await option.innerText();
  await option.click();
  await expect(head(page).getByRole('button')).toContainText(name);
  return name;
}

test('파란 칸은 사업장 이름과 마감 전 공고 수, 넣은 수를 적고 줄에는 사업장마다의 칸 대신 그 사업장의 값이 선다', async ({
  page
}) => {
  await openWork(page);
  const notices = recount(RECENT);
  await expect(head(page)).toContainText(`마감 전${grouped(notices.length)}건`);
  const entered = await rows(page)
    .locator('[data-slot="firm-row-value"][data-mark="entered"]')
    .count();
  expect(entered).toBeGreaterThan(0);
  await expect(head(page)).toContainText(`넣음${entered}건`);
  await expect(head(page)).not.toContainText('기준');
  await expect(rows(page).locator('[data-slot="notice-marks"]').first()).toBeHidden();
  // 사업장마다의 표는 휴대폰에 두지 않는다.
  await expect(tile(page, 'value')).toBeHidden();
  for (const id of ['due', 'area', 'item'] as const) await expect(tile(page, id)).toBeVisible();
});

test('사업장을 바꾸면 줄마다의 값이 그 사업장의 값으로 바뀌고, 줄을 누르면 카드도 그 사업장으로 열린다', async ({
  page
}) => {
  await openWork(page);
  const index = await firstOffer(page);
  const before = await percentOf(page, index);
  // 이름 뒤의 화살표는 이름의 길이를 따라간다.
  const shifts = await watchShifts(page, {
    countAfterInput: true,
    except: '[data-slot="phone-head"] button svg'
  });
  const name = await choose(page, 1);
  await expect(head(page).getByRole('button')).toBeFocused();
  await expect(firmValue(page, index)).not.toContainText(before);
  expect(await shifts()).toBe(0);

  const after = await percentOf(page, index);
  const opener = seen(page).nth(index).locator('[data-notice]');
  await opener.click();
  await expect(sheet(page).locator('[data-slot="value-head"]')).toContainText(name);
  await expect(sheet(page).locator('[data-slot="value-main"]')).toContainText(`${after}%`);
  await page.keyboard.press('Escape');
  await expect(sheet(page)).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test('줄의 복사는 그 줄에 적힌 추천 금액을 복사하고, 카드를 열지 않는다', async ({
  page,
  context
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openWork(page);
  const index = await firstOffer(page);
  const line = firmValue(page, index);
  const money = await line.locator('[data-slot="firm-row-money"]').innerText();
  const copy = line.getByRole('button', { name: /복사$/ });
  const shifts = await watchShifts(page, { countAfterInput: true });
  await copy.click();
  await expect(copy).toHaveText('복사됨');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    money.replaceAll(/\D/g, '')
  );
  await expect(
    tile(page, 'list').getByRole('status').filter({ hasText: '복사했어요' })
  ).toHaveCount(1);
  await expect(sheet(page)).toHaveCount(0);
  expect(await shifts()).toBe(0);
});

test('복사한 뒤 바로 사업장을 바꾸면 새 금액에 복사됨이 남지 않는다', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  // 복사 표시가 저절로 사라지는 때보다 늦게 보아도 되게 그 시간만 늘린다.
  await page.addInitScript((mark) => {
    const set = window.setTimeout;
    window.setTimeout = ((run: () => void, delay?: number, ...rest: unknown[]) =>
      set(run, delay === mark ? 60_000 : delay, ...rest)) as typeof window.setTimeout;
  }, COPIED_MARK);
  await openWork(page);
  const line = firmValue(page, await firstOffer(page));
  await line.getByRole('button', { name: /복사$/ }).click();
  const spoken = tile(page, 'list').getByRole('status').filter({ hasText: '복사했어요' });
  await expect(line).toContainText('복사됨');
  await expect(spoken).toHaveCount(1);
  await choose(page, 1);
  await expect(line).not.toContainText('복사됨');
  await expect(spoken).toHaveCount(0);
});

test('카드에서 다른 사업장을 보다 닫아도, 다시 열면 목록에서 보는 사업장의 값으로 열린다', async ({
  page
}) => {
  await openWork(page);
  const index = await firstOffer(page);
  const opener = seen(page).nth(index).locator('[data-notice]');
  const name = await choose(page, 1);
  const value = sheet(page).locator('[data-slot="value-head"]');
  await opener.click();
  await expect(value).toContainText(name);
  await sheet(page)
    .locator('[data-slot="business-lines"]')
    .getByRole('button', { pressed: false })
    .first()
    .click();
  await expect(value).not.toContainText(name);
  await page.keyboard.press('Escape');
  await expect(sheet(page)).toHaveCount(0);
  await opener.click();
  await expect(value).toContainText(name);
});

test('처음에는 20건만 서고, 더 보기를 누르면 나머지가 이어지며 초점이 이어진 첫 공고로 간다', async ({
  page
}) => {
  await openWork(page);
  const notices = recount(RECENT);
  await expect(seen(page)).toHaveCount(20);
  // 접힌 공고만 있는 날과 시각의 머리는 함께 접힌다.
  const shownDays = new Set(notices.slice(0, 20).map(({ closesOn }) => closesOn));
  await expect(
    page.locator('#main-content [data-slot="notice-day"]').filter({ visible: true })
  ).toHaveCount(shownDays.size);
  const more = page.getByRole('button', { name: '더 보기' });
  await more.click();
  await expect(more).toHaveCount(0);
  await expect(seen(page)).toHaveCount(notices.length);
  await expect(page.locator(`[data-notice="${notices[20]!.wire.auctionAttemptId}"]`)).toBeFocused();
});

test('방향키로 접어 둔 공고까지 내려가면 목록이 펴지고, 다시 올라와도 접히지 않으며 초점이 끊기지 않는다', async ({
  page
}) => {
  await openWork(page);
  const notices = recount(RECENT);
  const at = (index: number) =>
    page.locator(`[data-notice="${notices[index]!.wire.auctionAttemptId}"]`);
  await at(0).focus();
  for (let index = 1; index <= 21; index += 1) {
    await page.keyboard.press('ArrowDown');
    await expect(at(index)).toBeFocused();
  }
  await expect(seen(page)).toHaveCount(notices.length);
  for (const index of [20, 19, 18]) {
    await page.keyboard.press('ArrowUp');
    await expect(at(index)).toBeFocused();
  }
  await expect(seen(page)).toHaveCount(notices.length);
});

test('뒤쪽의 공고를 고르고 다른 칸에 다녀와도 그 공고가 접힌 자리에 숨지 않는다', async ({
  page
}) => {
  await openWork(page);
  await page.getByRole('button', { name: '더 보기' }).click();
  const picked = seen(page).nth(24).locator('[data-notice]');
  const id = await picked.getAttribute('data-notice');
  await picked.click();
  await expect(sheet(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet(page)).toHaveCount(0);
  await tile(page, 'item').locator('[data-slot="tile-toggle"]').click();
  await workReady(page);
  await page.keyboard.press('Escape');
  await expect(tile(page, 'list')).toHaveAttribute('data-expanded');
  await workReady(page);
  const row = page.locator(`#main-content [data-notice="${id}"]`);
  await expect(row).toBeVisible();
  await expect(row).toHaveAttribute('tabindex', '0');
});

test('주소가 사업장 하나로 좁혔어도 다른 사업장을 고르면 좁힌 것이 풀리고 그 사업장의 값이 선다', async ({
  page
}) => {
  await openWork(page, { search: '?biz=302' });
  const index = await firstOffer(page);
  const before = await percentOf(page, index);
  await choose(page, 2);
  await expect(page).not.toHaveURL(/biz=/);
  await workReady(page);
  await expect(firmValue(page, index)).toContainText(/\d+\.\d+/);
  await expect(firmValue(page, index)).not.toContainText(before);
});

test('아래 칸을 펼쳐 목록에서 공고를 누르면 그 위로 카드가 올라오고, 닫으면 보던 줄에 그대로 있다', async ({
  page
}) => {
  await openWork(page);
  const name = await choose(page, 1);
  const item = tile(page, 'item');
  await item.locator('[data-slot="tile-toggle"]').click();
  await workReady(page);
  const opener = item.locator('[data-notice]').nth(12);
  await opener.scrollIntoViewIfNeeded();
  const school = await opener.innerText();
  const place = (await opener.boundingBox())!.y;
  const openCard = async () => {
    await opener.click();
    await expect(page.getByRole('dialog', { name: school })).toBeVisible();
  };
  const isBackInList = async () => {
    await expect(sheet(page)).toBeHidden();
    await expect(page).toHaveURL(/\?open=item$/);
    await expect(opener).toBeFocused();
    expect(Math.abs((await opener.boundingBox())!.y - place)).toBeLessThan(2);
  };
  await openCard();
  // 첫 화면에서 보던 사업장이 카드에도 선다.
  await expect(sheet(page).locator('[data-slot="value-head"]')).toContainText(name);
  await page.goBack();
  await isBackInList();
  await openCard();
  // Esc 한 번은 카드만 닫고, 또 한 번이 칸을 닫는다.
  await page.keyboard.press('Escape');
  await isBackInList();
  await page.keyboard.press('Escape');
  await expect(item).not.toHaveAttribute('data-expanded');
  await expect(head(page).getByRole('button')).toContainText(name);
});

test('목록 아래의 칸을 펼쳤다 닫으면, 어떻게 닫든 맨 위로 가지 않고 누른 칸이 보던 자리에 있다', async ({
  page
}) => {
  await openWork(page);
  const due = tile(page, 'due');
  const toggle = due.locator('[data-slot="tile-toggle"]');
  await due.scrollIntoViewIfNeeded();
  const place = (await due.boundingBox())!.y;
  const ways = [() => page.keyboard.press('Escape'), () => toggle.click(), () => page.goBack()];
  for (const close of ways) {
    await toggle.click();
    await expect(due).toHaveAttribute('data-expanded');
    await workReady(page);
    await close();
    await expect(due).not.toHaveAttribute('data-expanded');
    await workReady(page);
    await expect.poll(async () => Math.abs((await due.boundingBox())!.y - place)).toBeLessThan(2);
    await expect(toggle).toBeInViewport();
  }
});

test('더 보기로 편 목록은 다른 칸에 다녀와도 펴진 채이고, 펼친 칸에서 뒤쪽 공고를 본 것으로는 펴지지 않는다', async ({
  page
}) => {
  await openWork(page);
  const notices = recount(RECENT);
  const item = tile(page, 'item');
  const openItem = async () => {
    await item.locator('[data-slot="tile-toggle"]').click();
    await workReady(page);
  };
  const closeItem = async () => {
    await page.keyboard.press('Escape');
    await expect(item).not.toHaveAttribute('data-expanded');
    await workReady(page);
  };
  await openItem();
  // 옆 목록은 내리는 만큼 이어 그린다. 접어 두는 자리의 공고가 그려질 때까지 내린다.
  await item.locator('[data-notice]').last().scrollIntoViewIfNeeded();
  const late = item.locator(`[data-notice="${notices[24]!.wire.auctionAttemptId}"]`);
  await late.click();
  await expect(sheet(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet(page)).toBeHidden();
  await closeItem();
  await expect(seen(page)).toHaveCount(20);
  await page.getByRole('button', { name: '더 보기' }).click();
  await expect(seen(page)).toHaveCount(notices.length);
  await openItem();
  await closeItem();
  await expect(seen(page)).toHaveCount(notices.length);
});

for (const width of [320, 390])
  test(`사업장이 세 곳이면 ${width}px 폭의 펼친 목록은 값 셋을 학교 이름 아래에 세우고 이름을 자르지 않는다`, async ({
    page
  }) => {
    await page.setViewportSize({ width, height: 693 });
    await openWork(page, { account: '3', search: '?open=due' });
    const due = tile(page, 'due');
    const offer = due
      .locator('[data-slot="notice-row"]')
      .filter({ has: page.locator('[data-slot="mark-columns"]') });
    await expect(offer.first()).toBeVisible();
    const clipped = await offer.evaluateAll((all) =>
      all.flatMap((row) => {
        const name = row.querySelector('[data-notice]')!;
        const values = row.querySelector('[data-slot="mark-columns"]')!;
        const isUnder = values.getBoundingClientRect().top >= name.getBoundingClientRect().bottom;
        return name.scrollHeight <= name.clientHeight + 1 && isUnder ? [] : [name.textContent];
      })
    );
    expect(clipped).toEqual([]);
  });

test('올라온 카드는 뒤로 가기로 닫히고, 닫기를 눌러도 방문 기록에 남지 않는다', async ({
  page
}) => {
  await openWork(page);
  const visits = () => page.evaluate(() => history.length);
  const notice = seen(page).nth(1).locator('[data-notice]');
  const before = await visits();
  await notice.click();
  await expect(sheet(page)).toBeVisible();
  await page.goBack();
  await expect(sheet(page)).toBeHidden();
  await expect(page).toHaveURL(/\/work$/);
  await expect(notice).toBeFocused();
  await notice.click();
  await expect(sheet(page)).toBeVisible();
  await sheet(page).getByRole('button', { name: '닫기' }).click();
  await expect(sheet(page)).toBeHidden();
  await expect(page).toHaveURL(/\/work$/);
  expect(await visits()).toBe(before + 1);
});

test('카드를 연 채 새 자료에서 그 공고가 빠지면, 다른 공고의 금액으로 바뀌지 않고 닫힌다', async ({
  page
}) => {
  await openWork(page);
  const notice = seen(page)
    .nth(await firstOffer(page))
    .locator('[data-notice]');
  const id = await notice.getAttribute('data-notice');
  await page.route('**/api/v1/auctions?*', async (route) => {
    const response = await fetchRoute(route);
    const body = (await response.json()) as { auctions: { auctionAttemptId: string }[] };
    const auctions = body.auctions.filter(({ auctionAttemptId }) => auctionAttemptId !== id);
    await route.fulfill({ response, json: { ...body, auctions } });
  });
  await notice.click();
  await expect(sheet(page)).toBeVisible();
  // 창으로 돌아오면 오래된 목록을 다시 읽는다(`time-policy.ts`의 `queryFreshness.standard`).
  await page.evaluate(() => {
    const now = Date.now;
    Date.now = () => now() + 120_000;
    window.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.locator(`[data-notice="${id}"]`)).toHaveCount(0);
  await expect(sheet(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\/work$/);
});

test('카드가 남은 주소로 들어와도 다음에 연 카드는 뒤로 가기로 닫힌다', async ({ page }) => {
  await openWork(page, { search: '?card=1' });
  await expect(page).toHaveURL(/\/work$/);
  await expect(sheet(page)).toHaveCount(0);
  await seen(page).nth(1).locator('[data-notice]').click();
  await expect(sheet(page)).toBeVisible();
  await page.goBack();
  await expect(sheet(page)).toBeHidden();
  await expect(page).toHaveURL(/\/work$/);
});

for (const width of [320, 360])
  test(`폭 ${width}에서도 카드의 금액과 복사가 화면 안에 다 선다`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    await openWork(page);
    await seen(page)
      .nth(await firstOffer(page))
      .locator('[data-notice]')
      .click();
    const copy = sheet(page)
      .locator('[data-slot="card-top"]')
      .getByRole('button', { name: /복사$/ });
    await expect(copy).toBeVisible();
    const box = (await copy.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(await sheet(page).evaluate((node) => node.scrollWidth - node.clientWidth)).toBe(0);
  });

test('펼친 칸을 내려도 목록의 머리가 닫기 단추를 덮지 않는다', async ({ page }) => {
  await openWork(page, { search: '?open=item' });
  const full = tile(page, 'item');
  const close = full.locator('[data-slot="tile-toggle"]');
  await full.locator('[data-notice]').nth(15).scrollIntoViewIfNeeded();
  await expect(full.locator('[data-slot="notices-head"]')).toBeInViewport();
  await close.click();
  await expect(full).not.toHaveAttribute('data-expanded');
});

test('사업장이 한 곳이면 이름만 적고 고르는 단추를 두지 않으며, 사업장이 없으면 이름과 넣은 수를 뺀다', async ({
  page
}) => {
  await openWork(page, { account: '1' });
  await expect(head(page)).toContainText('넣음');
  await expect(head(page).getByRole('button')).toHaveCount(0);
  await openWork(page, { account: '0' });
  await expect(head(page)).toContainText('마감 전');
  await expect(head(page)).not.toContainText('넣음');
});

test('공고를 100건까지만 읽었으면 넣은 수가 몇 건 기준인지 적고, 공고가 없으면 0건이다', async ({
  page
}) => {
  await openWork(page, { search: '?item=all' });
  await expect(head(page)).toContainText('마감이 빠른 100건 기준');
  await openWork(page, { account: '3-empty' });
  await expect(head(page)).toContainText('마감까지–');
  await expect(head(page)).toContainText('마감 전0건');
  await expect(head(page)).toContainText('넣음0건');
});

test('사업장 목록을 못 읽으면 누구의 것인지 모르는 금액을 복사하게 하지 않고, 다시 읽으면 값이 선다', async ({
  page
}) => {
  let isBack = false;
  await page.route(/\/api\/v1\/me\/businesses(?:\?|$)/, (route) =>
    isBack
      ? route.fulfill({ json: workBusinesses({ count: 3, scene: 'usual' }) })
      : route.fallback()
  );
  await signInWork(page, '3-nofirm');
  await page.goto('/work');
  await expect(head(page)).toContainText('사업장을 불러오지 못했어요', { timeout: 20_000 });
  await expect(head(page)).toContainText('넣음–');
  await expect(firmValue(page, 0)).toHaveText('불러오지 못함');
  await expect(rows(page).getByRole('button', { name: /복사$/ })).toHaveCount(0);
  // 줄을 눌러 여는 카드도 이름 없는 금액을 세우지 않는다.
  await rows(page).nth(2).locator('[data-notice]').click();
  const opened = page.getByRole('dialog');
  await expect(opened).toContainText('사업장을 불러오지 못했어요');
  // 아래의 지난 낙찰은 누구의 것도 아닌 공개된 결과라 사업장을 몰라도 그대로 선다.
  await expect(opened.locator('[data-slot="value-main"]')).toHaveCount(0);
  await expect(opened.locator('[data-slot="value-money"]')).toHaveCount(0);
  await expect(opened.getByRole('button', { name: /복사$/ })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(opened).toBeHidden();
  isBack = true;
  await head(page).getByRole('button').click();
  await workReady(page);
  await expect(head(page).getByRole('button')).toContainText('해오름푸드');
  await expect(firmValue(page, await firstOffer(page))).toContainText(/\d+\.\d+/);
});

test('목록을 못 읽으면 파란 칸은 0건이 아니라 적을 수가 없다고 말한다', async ({ page }) => {
  await openWork(page, { account: '3-down' });
  await expect(head(page)).toContainText('마감 전–');
  await expect(head(page)).toContainText('넣음–');
});
