/**
 * @module 책임: 넣을 공고(`/work`, #1557)의 공고 목록과 고른 공고 — 마감 시각 묶음, 줄 끝의 사업장마다의 값, 카드의 큰 값과 사업장 줄, 넣은 값과 추천, 복사, 지난 낙찰과
 * 자주 넣는 업체 — 가 서로 같은 값을 말하고 고르는 동안 밀리지 않는지 실제 브라우저에서 확인한다. 거름은 `work-screen.spec.ts`가 본다.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';

import { fetchRoute } from './support/fetch-route';
import { settled, watchShifts } from './support/home/home-page';
import {
  card,
  items,
  openWork,
  RECENT,
  recount,
  rows,
  signInWork,
  workReady
} from './support/work/work-page';

test.use({ viewport: { width: 1366, height: 633 } });

type ValueRow = {
  readonly auctionId: string;
  national: { state: string };
  readonly businesses: { cell: { state: string } }[];
  summary: { kind: string; reason?: string };
};

/** 앞 공고의 값을 지운다. 넣은 공고도 첫 공고에서 빠지므로, 값만 보려고 넣은 기록을 비운다. */
async function blankLeadingValues(
  page: Page,
  { count, state, until }: { count: number; state: string; until?: Promise<void> }
): Promise<{ readonly firstValued: Promise<string> }> {
  const firstValued = Promise.withResolvers<string>();
  await page.route('**/api/v1/me/entered-auctions*', async (route) => {
    const response = await fetchRoute(route);
    await route.fulfill({
      response,
      json: { ...((await response.json()) as object), auctions: [] }
    });
  });
  await page.route('**/api/v1/me/notice-values*', async (route) => {
    const response = await fetchRoute(route);
    const body = (await response.json()) as { rows: ValueRow[] };
    for (const row of body.rows.slice(0, count)) {
      row.national = { state };
      for (const business of row.businesses) business.cell = { state };
      row.summary = { kind: 'none', reason: state };
    }
    const first = body.rows.find(({ summary }) => summary.kind !== 'none');
    if (first !== undefined) firstValued.resolve(first.auctionId);
    await until;
    await route.fulfill({ response, json: body });
  });
  return { firstValued: firstValued.promise };
}

const opener = (row: Locator) => row.locator('[data-notice]');
const title = (page: Page) => card(page).getByRole('heading', { level: 3 });
const lines = (page: Page) => card(page).locator('[data-slot="business-lines"] > li');
const main = (page: Page) => card(page).locator('[data-slot="value-main"]');
const tab = (page: Page, name: RegExp | string) => card(page).getByRole('tab', { name });
const clipboard = (page: Page) => page.evaluate(() => navigator.clipboard.readText());

/** 사업장 줄에 적힌 것이다. `percent`는 %를 뺀 숫자이고, 값이 없으면 그 까닭이다. */
const lineTexts = (page: Page) =>
  lines(page).evaluateAll((all) =>
    all.map((line) => {
      const text = (slot: string) =>
        line.querySelector(`[data-slot="${slot}"]`)?.textContent?.trim() ?? '';
      return {
        name: text('line-name'),
        percent:
          line.querySelector('[data-slot="line-value"] b')?.textContent?.trim() ??
          text('line-word'),
        mark: line.querySelector('[data-slot="line-value"] em')?.textContent?.trim() ?? '',
        amount: text('line-amount')
      };
    })
  );

/** 사업장 셋이 모두 다른 사정인 공고다. 넣은 곳과 넣지 않은 곳이 섞인 첫 줄을 고른다. */
async function pickMixed(page: Page): Promise<Locator> {
  const mixed = rows(page)
    .filter({ has: page.locator('li[data-mark="entered"]') })
    .filter({ has: page.locator('li[data-mark="offer"]') })
    .first();
  await opener(mixed).click();
  await workReady(page);
  return mixed;
}

test('목록은 마감일과 마감 시각으로 묶이고, 날마다의 수와 줄의 차례가 원천 공고와 같다', async ({
  page
}) => {
  await openWork(page);
  const notices = recount(RECENT);
  const days = page.locator('#main-content [data-slot="notice-groups"] > section');
  const first = notices[0]!;
  await expect(days.first().getByRole('heading', { level: 4 })).toHaveText(
    new RegExp(
      `마감${items(notices.filter(({ closesOn }) => closesOn === first.closesOn).length)}$`
    )
  );
  expect(
    await rows(page)
      .locator('[data-notice]')
      .evaluateAll((all) => all.map((node) => node.getAttribute('data-notice')))
  ).toEqual(notices.slice(0, 100).map(({ wire }) => wire.auctionAttemptId));
  const times = await days.first().getByRole('heading', { level: 5 }).locator('b').allInnerTexts();
  expect(times).toEqual([...new Set(times)].toSorted());
});

test('처음 연 카드는 아직 넣지 않은 값이 있는 첫 공고이고, 앞선 하한율 88% 공고의 차례는 그대로다', async ({
  page
}) => {
  // 첫 공고가 값을 내지 않는 공고인 날을 만든다.
  const { firstValued } = await blankLeadingValues(page, {
    count: 1,
    state: 'floor-rate-excluded'
  });
  await openWork(page);
  const row = rows(page).first();
  await expect(row.locator('[data-slot="notice-marks"]')).toHaveText('값 없음');
  await expect(row.locator('[aria-current="true"]')).toHaveCount(0);
  await expect(rows(page).locator('[aria-current="true"]')).toHaveCount(1);
  await expect(rows(page).locator(`[data-notice="${await firstValued}"]`)).toHaveAttribute(
    'aria-current',
    'true'
  );
  await expect(main(page)).toContainText('%');
  // 값 없는 공고도 눌러 그대로 볼 수 있다.
  await opener(row).click();
  await expect(card(page)).toContainText('% 공고는 값이 없어요');
  await expect(card(page).getByRole('button', { name: /복사$/ })).toHaveCount(0);
});

test('값이 늦게 와도 카드는 한 번 선 공고에서 바뀌지 않는다', async ({ page }) => {
  const held = Promise.withResolvers<void>();
  const { firstValued } = await blankLeadingValues(page, {
    count: 3,
    state: 'not-computed',
    until: held.promise
  });
  await signInWork(page, '10');
  await page.goto('/work');
  await expect(rows(page).nth(5)).toBeVisible();
  await expect(title(page)).toHaveCount(0);
  held.resolve();
  await workReady(page);
  const first = rows(page).locator(`[data-notice="${await firstValued}"]`);
  await expect(first).toHaveAttribute('aria-current', 'true');
  await expect(title(page)).toHaveText(await first.innerText());
});

test('줄을 고르면 카드가 그 공고로 바뀌고, 줄의 값 셋이 카드의 사업장 줄과 같다', async ({
  page
}) => {
  await openWork(page, { account: '3' });
  const seen = { value: 0, entered: 0, absent: 0 };
  for (let index = 0; index < 24; index += 1) {
    const row = rows(page).nth(index);
    await opener(row).click();
    await expect(title(page)).toHaveText(await opener(row).innerText());
    const marks = row.locator('[data-slot="notice-marks"]');
    const written = await lineTexts(page);
    const columns = await marks
      .locator('li')
      .evaluateAll((all) =>
        all.map((cell) => cell.textContent?.replace(/^.*?(?=넣음|추천|계산 전|값 없음)/, '').trim())
      );
    if (columns.length === 0) {
      seen.absent += 1;
      const word = (await marks.innerText()).trim();
      expect(new Set(written.map(({ percent }) => percent))).toEqual(new Set([word]));
      continue;
    }
    seen.value += 1;
    if (written.some(({ mark }) => mark === '넣음')) seen.entered += 1;
    expect(columns.map((text) => text?.replace(/^(?:넣음|추천) (?=\d)/, ''))).toEqual(
      written.map(({ percent }) => percent)
    );
  }
  expect(seen.value, '값이 있는 공고').toBeGreaterThan(0);
  expect(seen.entered, '넣은 공고').toBeGreaterThan(0);
  expect(seen.absent, '값이 없는 공고').toBeGreaterThan(0);
});

test('사업장이 열 곳이면 줄마다 칸 열이 서고, 칸의 색이 카드의 줄과 같은 차례로 맞는다', async ({
  page
}) => {
  await openWork(page);
  const kinds = new Set<string>();
  for (let index = 0; index < 24; index += 1) {
    const row = rows(page).nth(index);
    await opener(row).click();
    await expect(title(page)).toHaveText(await opener(row).innerText());
    const cells = await row
      .locator('[data-slot="mark-cells"] > i')
      .evaluateAll((all) => all.map((cell) => cell.getAttribute('data-mark')));
    expect(cells).toHaveLength(10);
    const written = await lines(page).evaluateAll((all) =>
      all.map((line) => {
        const value = line.querySelector('[data-slot="line-value"]');
        return value === null ? 'none' : value.hasAttribute('data-offer') ? 'offer' : 'entered';
      })
    );
    expect(cells).toEqual(written);
    const entered = cells.filter((mark) => mark === 'entered').length;
    await expect(row.getByText(`넣음 ${entered}곳`, { exact: true })).toHaveCount(
      entered === 0 ? 0 : 1
    );
    for (const mark of cells) kinds.add(mark!);
  }
  expect([...kinds].toSorted()).toEqual(['entered', 'none', 'offer']);
});

test('사업장이 한 곳이면 줄에 값과 금액이 서고 카드와 같으며, 사업장을 고르는 줄과 단추가 없다', async ({
  page
}) => {
  await openWork(page, { account: '1' });
  await expect(page.getByRole('button', { name: /사업장 고르기/ })).toHaveCount(0);
  const row = rows(page)
    .filter({ has: page.locator('[data-slot="mark-one"][data-mark="offer"]') })
    .nth(2);
  await opener(row).click();
  await expect(title(page)).toHaveText(await opener(row).innerText());
  const one = row.locator('[data-slot="mark-one"]');
  const percent = /\d+\.\d+/.exec(await one.locator('b').innerText())![0];
  await expect(main(page)).toContainText(`${percent}%`);
  await expect(card(page).locator('[data-slot="value-money"]')).toContainText(
    /[\d,]+원/.exec(await one.innerText())![0]
  );
  await expect(lines(page)).toHaveCount(0);
  await expect(tab(page, /^사업장/)).toHaveCount(0);
  await expect(tab(page, '지난 낙찰')).toHaveAttribute('aria-selected', 'true');
});

test('사업장 줄을 누르면 그 사업장의 값이 크게 서고, 상세로 가는 링크도 그 사업장을 넘긴다', async ({
  page
}) => {
  await openWork(page, { account: '3' });
  const places = () =>
    card(page)
      .locator('[data-slot="card-head"], [data-slot="card-top"], [data-slot="business-lines"] > li')
      .evaluateAll((all) => all.map((node) => node.getBoundingClientRect().toJSON() as DOMRect));
  const before = await places();
  const shifts = await watchShifts(page, { countAfterInput: true });
  const biz = new Set<string>();
  for (const [index, { name, percent, amount }] of (await lineTexts(page)).entries()) {
    const line = lines(page).nth(index).getByRole('button').first();
    await line.click();
    await expect(line).toHaveAttribute('aria-pressed', 'true');
    await expect(card(page).locator('[data-slot="value-head"]')).toContainText(name);
    await expect(main(page)).toContainText(`${percent}%`);
    await expect(card(page).locator('[data-slot="value-money"]')).toContainText(amount);
    const href = (await title(page).getByRole('link').getAttribute('href'))!;
    expect(href).toMatch(/^\/auctions\/\d+\?biz=\d+$/);
    biz.add(href);
    await settled(page);
    expect(await places(), name).toEqual(before);
  }
  expect(biz.size).toBe(3);
  expect(await shifts()).toBe(0);
});

test('이미 넣은 사업장은 넣은 값을, 넣지 않은 사업장은 추천을 보이고, 처음에는 넣지 않은 사업장이 선다', async ({
  page
}) => {
  await openWork(page, { account: '3' });
  await pickMixed(page);
  const written = await lineTexts(page);
  const waiting = written.findIndex(({ mark }) => mark === '추천');
  const entered = written.findIndex(({ mark }) => mark === '넣음');
  await expect(lines(page).nth(waiting).getByRole('button').first()).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  const head = card(page).locator('[data-slot="value-head"]');
  await expect(head).toHaveText(new RegExp(`${written[waiting]!.name}\\s*eatbid 추천$`));
  await lines(page).nth(entered).getByRole('button').first().click();
  await expect(head).toHaveText(new RegExp(`${written[entered]!.name}\\s*넣은 값$`));
  await expect(main(page)).toContainText(written[entered]!.percent);
  // 넣지 않은 것을 말하지 않는다. 확장이 읽지 못한 투찰은 여기 없다.
  await expect(page.locator('#main-content')).not.toContainText(/안 넣음|넣지 않음/);
});

test('복사는 늘 추천 금액이고, 줄 끝의 복사를 눌러도 고른 사업장은 그대로다', async ({
  page,
  context
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openWork(page, { account: '3' });
  await pickMixed(page);
  const pressed = lines(page).locator('button[aria-pressed="true"]');
  const standing = await pressed.innerText();
  for (const line of await lines(page).all()) {
    const copy = line.locator('[data-slot="line-copy"]');
    const offered = /추천 ([\d,]+)원 복사$/.exec((await copy.getAttribute('aria-label'))!)![1]!;
    await copy.click();
    await expect(card(page).getByRole('status').filter({ hasText: '복사했어요' })).toHaveCount(1);
    expect(await clipboard(page)).toBe(offered.replaceAll(',', ''));
    expect(await pressed.innerText()).toBe(standing);
  }
});

test('고른 탭은 공고를 바꿔도 남고, 탭을 바꾸고 공고를 옮기는 동안 아래가 밀리지 않는다', async ({
  page
}) => {
  await openWork(page);
  const places = () =>
    card(page)
      .locator('[data-slot="card-head"], [data-slot="card-top"], [data-slot="card-tabs"]')
      .evaluateAll((all) => all.map((node) => node.getBoundingClientRect().toJSON() as DOMRect));
  await expect(tab(page, '사업장 10곳')).toHaveAttribute('aria-selected', 'true');
  const before = await places();
  await tab(page, '자주 넣는 업체').click();
  await workReady(page);
  await expect(card(page).getByRole('table', { name: /이 학교에 자주 넣는 업체/ })).toBeVisible();
  expect(await places()).toEqual(before);
  await opener(rows(page).nth(6)).click();
  await workReady(page);
  await expect(tab(page, '자주 넣는 업체')).toHaveAttribute('aria-selected', 'true');
  expect(await places()).toEqual(before);
  await tab(page, '지난 낙찰').click();
  await workReady(page);
  expect(await places()).toEqual(before);
});

test('방향키로 줄을 옮기면 카드가 따라오고 Enter를 누르면 카드 제목으로 간다', async ({ page }) => {
  await openWork(page);
  await opener(rows(page).first()).click();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  const third = opener(rows(page).nth(2));
  await expect(third).toBeFocused();
  await expect(third).toHaveAttribute('aria-current', 'true');
  await expect(title(page)).toHaveText(await third.innerText());
  await page.keyboard.press('Enter');
  await expect(title(page)).toBeFocused();
});

test('eaT에서 열기는 새 창으로 eaT 첫 화면을 여는 링크다', async ({ page }) => {
  await openWork(page);
  const link = card(page).getByRole('link', { name: /^eaT에서 열기/ });
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toBeInViewport({ ratio: 1 });
});

test('휴대폰에서는 줄을 누르면 카드가 아래에서 올라오고 닫으면 누른 줄로 돌아온다', async ({
  page
}) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await openWork(page);
  const second = opener(rows(page).nth(1));
  await second.click();
  const sheet = page.getByRole('dialog', { name: await second.innerText() });
  await expect(sheet.getByRole('link', { name: /^eaT에서 열기/ })).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  await expect(second).toBeFocused();
});
