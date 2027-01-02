/**
 * @module 책임: 넣을 공고의 `사업장별 eatbid 추천`(PDR-0053 결정 4, #1557) — 공고와 사업장의 표, 사업장 하나의 공고만 마감 차례로 보는 목록, 그 둘과 첫 화면을 오가는 길 —
 * 을 실제 브라우저에서 확인한다. 첫 화면의 목록과 고른 공고는 `work-notices.spec.ts`가, 창 크기마다의 맞춤과 스크롤한 자리는 `work-firms-fit.spec.ts`가 본다.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';

import { fetchRoute } from './support/fetch-route';
import { settled, watchShifts } from './support/home/home-page';
import { hydrated } from './support/hydrated';
import {
  card,
  expectListed,
  items,
  openWork,
  RECENT,
  RECENT_AREAS,
  RECENT_KINDS,
  recount,
  rows,
  signInWork,
  tile,
  tileToggle,
  workReady
} from './support/work/work-page';

test.use({ viewport: { width: 1366, height: 633 } });

const value = (page: Page) => tile(page, 'value');
const table = (page: Page) => value(page).getByRole('table');
const firmHeads = (page: Page) => table(page).getByRole('columnheader').getByRole('button');
const list = (page: Page) => value(page).locator('[data-slot="firm-list"]');
const firmRows = (page: Page) => list(page).locator('[data-slot="firm-row"]');
const side = (page: Page) => value(page).getByRole('list', { name: '사업장', exact: true });
const names = (page: Page) => page.getByRole('group', { name: '사업장별로 보기' });
const sheetTitle = (page: Page) => value(page).locator('[data-slot="tile-sheet"] h3');
const openTile = (page: Page) => new URL(page.url()).searchParams.get('open');
const hrefs = (links: Element[]) => links.map((link) => link.getAttribute('href'));
const clipboard = (page: Page) => page.evaluate(() => navigator.clipboard.readText());

/** 칸에 적힌 값이다. 값이 없으면 빈 글이다. 추천과 다르게 넣은 칸에는 값이 둘인데, 적는 차례가 자리마다 달라 작은 값부터 둔다. */
const numbers = (text: string) => (text.match(/\d+\.\d{3}/g) ?? []).toSorted().join(' ');

/** 첫 화면의 표와 목록을 눌러 사업장 하나의 목록까지 들어간다. */
async function enterFirm(page: Page, index: number): Promise<string> {
  await tileToggle(page, 'value').click();
  const head = firmHeads(page).nth(index);
  await hydrated(head);
  const name = (await head.textContent())!;
  await head.click();
  await expect(list(page)).toBeVisible();
  return name;
}

const noticeOf = (link: Locator) =>
  link.evaluate((node) => /\/auctions\/(\d+)/.exec((node as HTMLAnchorElement).href)![1]!);

/** 표의 공고 줄이다. 묶음 줄과 머리 줄은 빠진다. */
const lines = (page: Page) =>
  table(page)
    .getByRole('row')
    .filter({ has: page.locator('a[href^="/auctions/"]') });

/** 표는 내리는 만큼 이어 그린다. 끝까지 내려 거른 공고를 모두 그리게 한다. */
async function drawAll(page: Page) {
  await expect
    .poll(
      async () => {
        await lines(page).last().scrollIntoViewIfNeeded();
        return lines(page).count();
      },
      { intervals: [50] }
    )
    .toBe(recount(RECENT).length);
}

test('표의 칸은 첫 화면에서 고른 공고의 사업장 줄과 같은 값을 말한다', async ({ page }) => {
  await openWork(page);
  const seen = new Map<string, string[]>();
  for (let index = 0; index < 16; index += 1) {
    const opener = rows(page).nth(index).locator('[data-notice]');
    await opener.click();
    await expect(card(page).getByRole('heading', { level: 3 })).toHaveText(
      await opener.innerText()
    );
    const lines = card(page).locator('[data-slot="business-lines"] [data-slot="line-value"]');
    const whole = card(page).locator('[data-slot="business-lines"] > li');
    await expect(whole).toHaveCount(10);
    const written = (await lines.count()) === 0 ? [] : await whole.allInnerTexts();
    seen.set(
      (await opener.getAttribute('data-notice'))!,
      // 줄의 금액에는 소수점이 없어 값만 남는다.
      written.length === 0 ? Array<string>(10).fill('') : written.map(numbers)
    );
  }
  expect([...seen.values()].flat().filter((text) => text.includes(' ')).length).toBeGreaterThan(0);

  await tileToggle(page, 'value').click();
  await expect(firmHeads(page)).toHaveCount(10);
  for (const [notice, written] of seen) {
    const row = table(page)
      .getByRole('row')
      .filter({ has: page.locator(`a[href^="/auctions/${notice}"]`) });
    expect((await row.getByRole('cell').allInnerTexts()).map(numbers), notice).toEqual(written);
  }
});

test('표를 열면 앞의 공고만 그리고, 내리면 마지막 공고까지 이어 그린다', async ({ page }) => {
  await openWork(page, { search: '?open=value' });
  const wanted = recount(RECENT).length;
  await expect(lines(page).first()).toBeVisible();
  await settled(page);
  expect(await lines(page).count()).toBeLessThan(wanted / 2);
  const drawn = await lines(page).getByRole('link').evaluateAll(hrefs);
  // 화면낭독기에는 그리지 않은 줄까지 센 수를 알린다.
  const rowCount = Number(await table(page).getAttribute('aria-rowcount'));
  await drawAll(page);
  await expect(lines(page).last()).toBeInViewport();
  expect(await table(page).getByRole('row').count()).toBe(rowCount);
  const all = await lines(page).getByRole('link').evaluateAll(hrefs);
  expect(new Set(all).size).toBe(wanted);
  expect(all.slice(0, drawn.length)).toEqual(drawn);
});

test('표는 거른 공고를 마감 시각으로 묶고, 묶음마다 사업장이 넣은 수를 센다', async ({ page }) => {
  await openWork(page, { search: '?open=value' });
  const wanted = recount(RECENT);
  await expect(sheetTitle(page)).toHaveText('사업장별 eatbid 추천');
  await expect(value(page)).toContainText(`마감 전 ${items(wanted.length)}, 값은 기초금액 대비 %`);
  await drawAll(page);
  const groups = table(page)
    .getByRole('rowgroup')
    .filter({ has: page.getByRole('rowheader') });
  for (const group of (await groups.all()).slice(0, 4)) {
    const [head, ...notices] = await group.getByRole('row').all();
    const counted = (await head!.getByRole('cell').allInnerTexts()).map((text) =>
      Number(/넣음 (\d+)/.exec(text)?.[1] ?? 0)
    );
    const entered = Array<number>(10).fill(0);
    for (const notice of notices)
      for (const [index, cell] of (await notice.getByRole('cell').all()).entries())
        if ((await cell.getAttribute('data-mark')) === 'entered') entered[index]! += 1;
    expect(counted).toEqual(entered);
  }
});

test('접힌 칸은 넣은 공고를 세고, 여러 사업장이 넣은 공고도 한 건으로 센다', async ({ page }) => {
  await openWork(page);
  const number = value(page).locator('[data-slot="tile-number"]');
  await expect(number).toHaveText(/넣음 [1-9]\d*건/);
  const entered = Number(/\d+/.exec(await number.innerText())![0]);
  await tileToggle(page, 'value').click();
  await drawAll(page);
  await expect(lines(page).filter({ has: page.locator('td[data-mark="entered"]') })).toHaveCount(
    entered
  );
});

test('묶음의 공고를 다 읽기 전에는 사업장이 넣은 수를 적지 않고, 다 읽으면 적는다', async ({
  page
}) => {
  await openWork(page, { search: '?area=all&open=value' });
  const first = table(page)
    .getByRole('rowgroup')
    .filter({ has: page.getByRole('rowheader') })
    .first();
  const head = first.getByRole('row').first();
  await expect(first.locator('td[data-mark="entered"]:has(span)').first()).toBeVisible();
  // 오늘 마감하는 공고가 첫 쪽의 100건보다 많다.
  await expect(head).not.toContainText('넣음');
  // 읽은 100건을 다 그린 뒤에야 다음 쪽을 부른다.
  const box = value(page).locator('[data-slot="tile-sheet-scroll"]');
  await expect(async () => {
    await box.evaluate((node) => node.scrollTo(0, node.scrollHeight));
    await expect(head).toContainText(/넣음 [1-9]\d*건/, { timeout: 100 });
  }).toPass({ intervals: [50], timeout: 15_000 });
});

test('표 머리의 사업장을 누르면 그 사업장의 공고만 마감 차례로 서고, 값이 표와 같으며 상세 링크가 그 사업장을 넘긴다', async ({
  page
}) => {
  await openWork(page, { search: '?open=value' });
  const index = 3;
  const inTable = new Map<string, string>();
  await drawAll(page);
  for (const row of await lines(page).all())
    inTable.set(
      await noticeOf(row.getByRole('link')),
      numbers(await row.getByRole('cell').nth(index).innerText())
    );
  const head = firmHeads(page).nth(index);
  await hydrated(head);
  const name = (await head.textContent())!;
  const id = (await head.getAttribute('data-firm'))!;
  await head.click();

  await expect(sheetTitle(page)).toHaveText(name);
  await expect(side(page).getByRole('button', { pressed: true })).toContainText(name);
  const wanted = recount(RECENT);
  await expect(firmRows(page)).toHaveCount(Math.min(wanted.length, 100));
  const shown: string[] = [];
  let valued = 0;
  for (const row of (await firmRows(page).all()).slice(0, 30)) {
    const link = row.locator('[data-slot="school-link"]');
    const notice = await noticeOf(link);
    shown.push(notice);
    const written = numbers(await row.locator('[data-slot="firm-row-value"]').innerText());
    expect(written, notice).toBe(inTable.get(notice));
    if (written !== '') valued += 1;
    expect(await link.getAttribute('href')).toBe(`/auctions/${notice}?biz=${id}`);
    await expect(row.getByRole('link', { name: /^eaT에서 열기/ })).toHaveAttribute(
      'target',
      '_blank'
    );
  }
  expect(valued).toBeGreaterThan(5);
  expect(shown).toEqual([...inTable.keys()].slice(0, 30));
});

test('뒤로 가기와 Esc는 사업장별 목록, 표, 첫 화면의 차례로 돌아가고 초점이 누른 사업장에 남는다', async ({
  page
}) => {
  await openWork(page);
  for (const back of [
    () => page.keyboard.press('Escape'),
    () => page.goBack(),
    () => value(page).getByRole('button', { name: '표로 돌아가기' }).click()
  ]) {
    const name = await enterFirm(page, 2);
    await expect(side(page).getByRole('button', { name })).toBeFocused();
    await back();
    await expect(table(page)).toBeVisible();
    await expect(firmHeads(page).nth(2)).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(tile(page, 'list')).toHaveAttribute('data-expanded');
    expect(new URL(page.url()).search).toBe('');
  }
  // 닫으며 쌓은 기록을 지웠으면 앞으로 갈 곳은 마지막에 연 표 하나다.
  await page.goForward();
  await expect(table(page)).toBeVisible();
});

test('목록에서 닫기를 누르면 표를 거치지 않고 첫 화면으로 돌아오고, 뒤로 가기가 헛돌지 않는다', async ({
  page
}) => {
  await signInWork(page, '10');
  await page.goto('/results');
  await page.goto('/work');
  await workReady(page);
  await enterFirm(page, 1);
  await tileToggle(page, 'value').click();
  await expect(tile(page, 'list')).toHaveAttribute('data-expanded');
  await expect.poll(() => openTile(page)).toBeNull();
  await page.goBack();
  await expect(page).toHaveURL(/\/results/);
});

test('왼쪽에서 사업장을 바꾸면 목록만 바뀌고 아무것도 밀리지 않으며, 뒤로 한 번에 표로 간다', async ({
  page
}) => {
  await openWork(page);
  await enterFirm(page, 0);
  await settled(page);
  const shifts = await watchShifts(page, { countAfterInput: true });
  for (const index of [1, 2, 9]) {
    const button = side(page).getByRole('button').nth(index);
    const name = (await button.locator('b').textContent())!;
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await expect(sheetTitle(page)).toContainText(name);
    await settled(page);
  }
  expect(await shifts()).toBe(0);
  await page.goBack();
  await expect(table(page)).toBeVisible();
});

test('목록에서 거름을 빼면 같은 사업장의 공고가 늘고, 왼쪽의 사업장 이름이 그대로 선다', async ({
  page
}) => {
  await openWork(page);
  const name = await enterFirm(page, 1);
  const before = await side(page).locator('b').allTextContents();
  await value(page).locator('[data-chip]').nth(1).click();
  const wanted = recount(RECENT_AREAS).length;
  await expect(value(page).locator('[data-slot="tile-sheet"]')).toContainText(
    `마감 전 ${items(wanted)}`
  );
  await expect(sheetTitle(page)).toContainText(name);
  expect(await side(page).locator('b').allTextContents()).toEqual(before);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expectListed(page, wanted);
});

test('줄의 복사는 추천 금액을 담고 그 줄이 복사했다고 말한다', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openWork(page, { search: '?open=value&only=301' });
  const copies = list(page).locator('[data-slot="firm-row-copy"]');
  await hydrated(copies.first());
  for (const index of [0, 2, 5]) {
    const copy = copies.nth(index);
    const label = (await copy.getAttribute('aria-label'))!;
    await copy.click();
    await expect(copy).toHaveText('복사됨');
    await expect(list(page).getByText('복사됨', { exact: true })).toHaveCount(1);
    expect(await clipboard(page)).toBe(
      / 추천 ([\d,]+)원 복사$/.exec(label)![1]!.replaceAll(',', '')
    );
    await expect(value(page).getByRole('status').filter({ hasText: '복사했어요' })).toHaveText(
      `${label.replace(/원 복사$/, '원')}을 복사했어요`
    );
  }
});

test('추천과 다르게 넣은 줄의 단추는 추천을 복사한다고 말하고 추천 금액을 담는다', async ({
  page,
  context
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openWork(page, { search: '?open=value&only=302' });
  const other = firmRows(page).filter({ has: page.locator('[data-slot="firm-row-value"] small') });
  const copy = other.first().locator('[data-slot="firm-row-copy"]');
  await expect(copy).toHaveText('추천 복사');
  await expect(
    firmRows(page)
      .filter({ hasNot: page.locator('[data-slot="firm-row-value"] small') })
      .getByText('추천 복사')
  ).toHaveCount(0);
  await hydrated(copy);
  const offered = /추천 ([\d,]+)원 복사$/.exec((await copy.getAttribute('aria-label'))!)![1]!;
  await expect(other.first().locator('[data-slot="firm-row-money"]')).not.toContainText(offered);
  await copy.click();
  await expect(copy).toHaveText('복사됨');
  expect(await clipboard(page)).toBe(offered.replaceAll(',', ''));
});

test('사업장이 세 곳이면 칸 대신 목록 위의 이름이 서고, 누르면 그 사업장의 목록이 열려 한 번에 돌아온다', async ({
  page
}) => {
  await openWork(page, { account: '3' });
  await expect(value(page)).toBeHidden();
  const buttons = names(page).getByRole('button');
  await expect(buttons).toHaveText(['해오름푸드', '들꽃축산', '맑은샘식품']);
  const second = buttons.nth(1);
  await hydrated(second);
  for (const back of [() => page.keyboard.press('Escape'), () => page.goBack()]) {
    await second.click();
    await expect(list(page)).toBeVisible();
    await expect(sheetTitle(page)).toContainText('들꽃축산');
    await expect(table(page)).toHaveCount(0);
    await expect(side(page).getByRole('button')).toHaveCount(3);
    await expect(
      value(page)
        .getByRole('region', { name: '들꽃축산 날짜별 마감 건수' })
        .getByRole('listitem')
        .first()
    ).toBeVisible();
    await back();
    await expect(tile(page, 'list')).toHaveAttribute('data-expanded');
    await expect(second).toBeFocused();
    expect(new URL(page.url()).search).toBe('');
  }
});

test('사업장이 한 곳이면 칸도 목록 위의 이름도 없다', async ({ page }) => {
  await openWork(page, { account: '1' });
  await expect(value(page)).toBeHidden();
  await expect(names(page)).toHaveCount(0);
});

test('머리에서 사업장을 몇 곳만 골라도 칸은 그대로이고, 표에는 고른 사업장만 선다', async ({
  page
}) => {
  await openWork(page, { search: '?biz=301,304&open=value' });
  await expect(firmHeads(page)).toHaveText(['해오름푸드', '온누리미트']);
  await openWork(page, { search: '?biz=301,304&open=value&only=302' });
  // 고르지 않은 사업장의 목록은 열지 않는다.
  await expect(firmHeads(page)).toHaveCount(2);
  await openWork(page, { search: '?biz=304&open=value' });
  await expect(sheetTitle(page)).toHaveText('온누리미트');
  // 이미 보고 있는 사업장을 눌러도 뒤로 갈 곳이 늘지 않는다.
  await side(page).getByRole('button').click();
  await settled(page);
  expect(new URL(page.url()).search).toBe('?biz=304&open=value');
});

test('사업장 목록에서 다른 칸을 펼친 뒤 뒤로 가면 표, 첫 화면의 차례로 돌아온다', async ({
  page
}) => {
  await openWork(page);
  await enterFirm(page, 2);
  await tileToggle(page, 'due').click();
  await expect(tile(page, 'due')).toHaveAttribute('data-expanded');
  await page.goBack();
  await expect(table(page)).toBeVisible();
  await page.goBack();
  await expect(tile(page, 'list')).toHaveAttribute('data-expanded');
});

test('값을 읽는 동안 사업장마다의 수를 0으로 말하지 않는다', async ({ page }) => {
  const held = Promise.withResolvers<void>();
  await signInWork(page, '10');
  await page.route('**/api/v1/me/notice-values*', async (route) => {
    const response = await fetchRoute(route);
    await held.promise;
    await route.fulfill({ response });
  });
  await page.goto('/work?open=value&only=301');
  await expect(side(page).locator('[data-slot="firm-counting"]')).toHaveCount(10);
  await expect(side(page)).not.toContainText(/추천 0|넣음 0/);
  held.resolve();
  await expect(side(page).locator('[data-slot="firm-counting"]')).toHaveCount(0);
  await expect(side(page).getByRole('button').first()).toContainText(/추천 [1-9]\d*/);
});

test('읽지 않은 공고가 남았으면 수를 어디까지 세었는지 적고, 제목 아래에 넣은 수를 적지 않는다', async ({
  page
}) => {
  const wanted = recount(RECENT_KINDS).length;
  expect(wanted).toBeGreaterThan(100);
  // 접힌 칸의 수도 같은 100건에서 나온다. 좁은 칸이라 짧게 적는다.
  await openWork(page, { search: '?area=all' });
  await expect(value(page)).toContainText('100건 기준');
  await openWork(page, { search: '?area=all&open=value&only=301' });
  await expect(value(page).getByText('마감이 빠른 100건 기준', { exact: true })).toBeVisible();
  await expect(side(page)).toContainText(/넣음 [1-9]\d*/);
  await expect(value(page).locator('[data-slot="tile-sheet"]')).toContainText(
    `마감 전 ${items(wanted)}`
  );
  await expect(value(page).locator('[data-slot="tile-sheet-head"]')).not.toContainText('넣음');
});

test('넣은 기록을 못 읽으면 넣은 공고가 없다고 말하지 않고, 값은 그대로 보이며 다시 읽을 수 있다', async ({
  page
}) => {
  let isCut = true;
  await signInWork(page, '10');
  await page.route('**/api/v1/me/entered-auctions*', (route) =>
    isCut ? route.abort() : route.fallback()
  );
  await page.goto('/work');
  const retry = value(page).getByRole('button', { name: '다시 시도' });
  // 접힌 옆 칸에는 안내가 들어갈 자리가 없다. 수 대신 빈칸을 두고, 펼치면 까닭을 말한다.
  await expect(value(page).locator('[data-failed]')).toBeAttached({ timeout: 30_000 });
  await expect(value(page)).not.toContainText(/넣음 \d/);

  await tileToggle(page, 'value').click();
  await expect(firmHeads(page)).toHaveCount(10);
  await expect(value(page).locator('[data-slot="firm-table-note"]')).toContainText(
    '넣은 공고를 불러오지 못했어요'
  );
  await firmHeads(page).first().click();
  await expect(firmRows(page).first().locator('[data-slot="firm-row-value"]')).toHaveText(
    /\d+\.\d{3}|값 없음/
  );
  await expect(side(page).getByRole('button')).toHaveCount(10);
  await expect(side(page)).not.toContainText(/넣음|추천/);
  isCut = false;
  await retry.click();
  await expect(side(page)).toContainText(/넣음 [1-9]\d*/);
  await expect(retry).toHaveCount(0);
});

test('값을 못 읽으면 표 자리에서 다시 읽을 수 있다', async ({ page }) => {
  await signInWork(page, '10-novalue');
  await page.goto('/work?open=value');
  const retry = value(page).getByRole('button', { name: '다시 시도' });
  await expect(retry).toBeVisible({ timeout: 30_000 });
  await expect(value(page)).toContainText('eatbid 추천을 불러오지 못했어요');
  await expect(table(page)).toHaveCount(0);
});

test('고객 화면에 값 방식의 이름이 없고, 방식마다의 성적을 묻지 않는다', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (request) => asked.push(new URL(request.url()).pathname));
  for (const search of ['', '?open=value', '?open=value&only=301', '?open=item']) {
    await openWork(page, { search });
    await expect(page.locator('#main-content')).not.toContainText(/\b(?:K[12]|B0|V6)\b/);
  }
  expect(asked.filter((path) => path.endsWith('/value-method-wins'))).toEqual([]);
});
