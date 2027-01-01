/**
 * @module 책임: 전화할 곳(`/admin/firms`), 업체 찾기의 담기, 업체 한 곳(`/admin/firms/[id]`)을 이어서 쓸 때 담은 업체와 수가 세 화면에서 같은지, 두
 * 담당자가 같은 업체를 함께 맡지 않는지, 누른 단추가 사라져도 초점이 이어지는지 브라우저에서 검사한다(#1689).
 *
 * 업체와 번호는 모두 지어낸 fixture다. 시험은 수를 적어 두지 않고 화면의 수끼리 견준다.
 */
import { operatorFirmCallV1Operations } from '@eatbid/contracts/api/v1/operator';
import { expect, test, type Locator, type Page } from '@playwright/test';

import { hydrated } from './support/hydrated';
import { watchShifts } from './support/layout-shifts';
import {
  FIRMS_SESSION_COOKIE_VALUE,
  OTHER_CALLER_SESSION_COOKIE_VALUE
} from './support/operator-firm-list-fixture';
import { signedInStorageState } from './support/session-fixture';

test.use({
  storageState: signedInStorageState('127.0.0.1', FIRMS_SESSION_COOKIE_VALUE),
  viewport: { width: 1366, height: 768 }
});

// 담은 업체와 번호는 가짜 서버가 기억한다. 다음 시험과 다음 파일이 처음 상태에서 시작하게 되돌린다.
test.afterEach(async ({ request }, testInfo) => {
  await request.post(`${testInfo.config.metadata.fixtureOrigin}/__reset`);
});

const CALL_LIST_PATH = operatorFirmCallV1Operations.getOperatorCallList.openApiPath;

const main = (page: Page) => page.locator('#main-content');
const lines = (page: Page) => main(page).locator('li[data-firm]');
const tiles = (page: Page) => main(page).getByRole('region', { name: '고른 업체' });
const phone = (page: Page) => main(page).getByRole('region', { name: '전화번호' });
const callTab = (page: Page) =>
  main(page)
    .getByRole('navigation', { name: '업체 화면' })
    .getByRole('link', { name: '전화할 곳' });
const ids = (page: Page) =>
  lines(page).evaluateAll((all) => all.map((line) => line.getAttribute('data-firm')));
const numbersIn = async (target: Locator) =>
  ((await target.textContent()) ?? '').match(/[\d,.]+(?=건)/gu) ?? [];

async function openCallList(page: Page, search = '') {
  await page.goto(`/admin/firms${search}`);
  await hydrated(lines(page).first());
}

async function openFind(page: Page) {
  await page.goto('/admin/firms/find?group=all&place=all');
  await hydrated(lines(page).first());
}

/** 아직 담지 않은 업체 가운데 지역·품목에 고객이 있는 업체나 없는 업체의 첫 줄이다. */
const unlisted = (page: Page, { taken }: { readonly taken: boolean }) => {
  const open = lines(page).filter({
    has: page.getByRole('button', { name: /^담기/u, pressed: false })
  });
  return (
    taken ? open.filter({ hasText: '고객 있음' }) : open.filter({ hasNotText: '고객 있음' })
  ).first();
};

test('업체 찾기에서 담으면 전화할 곳의 수가 늘고 다시 누르면 빠진다', async ({ page }) => {
  await openFind(page);
  const before = (await callTab(page).textContent())!;
  const id = (await unlisted(page, { taken: false }).getAttribute('data-firm'))!;
  const pick = main(page).locator(`li[data-firm="${id}"]`).getByRole('button');

  await pick.press('Enter');
  await expect(pick).toHaveText(/^담김/u);
  await expect(pick).toBeFocused();
  await expect(callTab(page)).not.toHaveText(before);

  await callTab(page).click();
  await expect(page).toHaveURL(/\/admin\/firms(\?firm=\d+)?$/u);
  await expect(main(page).locator(`li[data-firm="${id}"]`)).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/admin\/firms\/find/u);
  await pick.press('Enter');
  await expect(pick).toHaveText(/^담기/u);
  await expect(callTab(page)).toHaveText(before);
});

test('고객이 있는 지역·품목의 업체는 누가 고객인지 보이고 담을지 묻는다', async ({ page }) => {
  await openFind(page);
  const id = (await unlisted(page, { taken: true }).getAttribute('data-firm'))!;
  const pick = main(page).locator(`li[data-firm="${id}"]`).getByRole('button');
  const dialog = page.getByRole('alertdialog', { name: '이미 고객이 있는 지역·품목이에요' });

  await pick.click();
  await expect(dialog.getByRole('definition').last()).not.toBeEmpty();
  // 이어 누른 Enter가 담지 않게 담지 않는 쪽에서 시작한다.
  await expect(dialog.getByRole('button', { name: '담지 않기' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden();
  await expect(pick).toHaveText(/^담기/u);
  await expect(pick).toBeFocused();

  await pick.click();
  await dialog.getByRole('button', { name: '전화할 곳에 담기' }).click();
  await expect(pick).toHaveText(/^담김/u);
});

test('한 업체의 낙찰과 평균과 다음 순위가 세 화면에서 같다', async ({ page }) => {
  await openCallList(page);
  const second = lines(page).nth(1);
  const id = (await second.getAttribute('data-firm'))!;
  await second.locator('[data-pick]').click();
  await expect(page).toHaveURL(new RegExp(`firm=${id}$`, 'u'));
  const award = tiles(page).locator('[data-tile-tone="amber"]');
  const next = tiles(page).locator('[data-tile-tone="sky"]');
  const counted = [await award.textContent(), await next.textContent()];
  const [won] = await numbersIn(award);
  const average = /평균([\d,.]+)/u.exec(counted[0] ?? '')?.[1];
  await expect(second).toContainText(`${won}건`);
  await expect(second).toContainText(`참여 업체 평균 ${average}`);

  await page.goto(`/admin/firms/${id}`);
  await expect(main(page).locator('[data-tile-tone="amber"]')).toHaveText(counted[0]!);
  await expect(main(page).locator('[data-tile-tone="sky"]')).toHaveText(counted[1]!);

  await page.goto('/admin/firms/find?group=all&place=all&contact=contacted');
  const listed = (await lines(page).first().getAttribute('data-firm'))!;
  const bars = lines(page)
    .first()
    .getByRole('img', { name: /참여 업체 평균/u });
  const read = (await bars.getAttribute('aria-label'))!;
  await page.goto(`/admin/firms/${listed}`);
  const [there] = await numbersIn(main(page).locator('[data-tile-tone="amber"]'));
  expect(read).toContain(`낙찰 ${there}건`);
});

test('번호 없는 업체는 번호 적기에서 바로 번호를 적고 전화할 곳에 그 번호가 선다', async ({
  page
}) => {
  await openCallList(page);
  const without = lines(page).filter({ hasText: '번호 없음' }).first();
  const id = (await without.getAttribute('data-firm'))!;
  await without.locator('[data-pick]').click();
  await tiles(page).getByRole('link', { name: '번호 적기' }).click();

  const number = phone(page).getByRole('textbox', { name: '업체 전화번호' });
  await expect(number).toBeFocused();
  // 출처를 고르지 않으면 저장하지 않는다.
  await number.fill('042-000-0100');
  await phone(page).getByRole('button', { name: '번호 저장' }).click();
  await expect(phone(page).getByText('번호 출처를 골라 주세요')).toBeVisible();

  await phone(page)
    .getByRole('combobox', { name: /번호 출처/u })
    .click();
  await page.getByRole('option', { name: '기타' }).click();
  await phone(page).getByRole('textbox', { name: '번호를 찾은 곳' }).fill('간판');
  await phone(page).getByRole('button', { name: '번호 저장' }).click();
  await expect(phone(page)).toContainText('번호 출처 간판');
  await expect(phone(page).getByRole('button', { name: '번호 고치기' })).toBeFocused();

  await main(page)
    .getByRole('link', { name: /^전화할 곳 \d+번째$/u })
    .click();
  await expect(tiles(page)).toContainText('042-000-0100');
  await expect(main(page).locator(`li[data-firm="${id}"]`)).toContainText('042-000-0100');

  await page.goto(`/admin/firms/${id}`);
  await phone(page).getByRole('button', { name: '번호 고치기' }).click();
  await phone(page).getByRole('button', { name: '번호 지우기' }).click();
  await expect(number).toHaveValue('');
  await expect(number).toBeFocused();
});

test('한 담당자가 맡은 업체를 다른 담당자가 넘겨받으면 맡은 사람이 바뀐다', async ({
  page,
  browser
}) => {
  await openCallList(page);
  const open = lines(page)
    .filter({ has: page.getByRole('button', { name: /^내가 맡기/u }) })
    .first();
  const id = (await open.getAttribute('data-firm'))!;
  const mine = main(page).locator(`li[data-firm="${id}"]`);
  await mine.getByRole('button', { name: /^내가 맡기/u }).press('Enter');
  await expect(mine).toContainText('(나)');
  // 누른 단추가 사라져도 그 업체에서 이어진다.
  await expect(mine.locator('[data-pick]')).toBeFocused();

  const context = await browser.newContext({
    storageState: signedInStorageState('127.0.0.1', OTHER_CALLER_SESSION_COOKIE_VALUE),
    viewport: { width: 1366, height: 768 },
    baseURL: new URL(page.url()).origin
  });
  const other = await context.newPage();
  await openCallList(other, `?firm=${id}`);
  await expect(main(other).locator(`li[data-firm="${id}"]`)).not.toContainText('(나)');
  await tiles(other)
    .getByRole('button', { name: /에게서 넘겨받기$/u })
    .press('Enter');
  await expect(main(other).locator(`li[data-firm="${id}"]`)).toContainText('(나)');
  await expect(tiles(other)).toBeFocused();
  await context.close();

  await page.reload();
  await expect(mine).toBeVisible();
  await expect(mine).not.toContainText('(나)');
});

test('다른 담당자가 통화 중인 업체는 빼지 못하고, 뺀 업체의 다음 업체로 초점이 간다', async ({
  page
}) => {
  await openCallList(page);
  const before = await ids(page);
  const onCall = lines(page).filter({ hasText: '통화 중' });
  await onCall.getByRole('button', { name: /^빼기/u }).click();
  await expect(page.locator('[data-slot=toast]')).toContainText(
    '다른 담당자가 통화 중이라 빼지 못했어요'
  );
  expect(await ids(page)).toEqual(before);

  await lines(page)
    .first()
    .getByRole('button', { name: /^빼기/u })
    .press('Enter');
  await expect(lines(page)).toHaveCount(before.length - 1);
  expect(await ids(page)).toEqual(before.slice(1));
  await expect(lines(page).first().locator('[data-pick]')).toBeFocused();
});

test('순서를 바꿔 저장하면 다시 열어도 그 차례이고 누르던 단추에 초점이 남는다', async ({
  page
}) => {
  await openCallList(page);
  const before = await ids(page);
  await main(page).getByRole('button', { name: '순서 바꾸기' }).press('Enter');
  const save = main(page).getByRole('button', { name: '순서 저장' });
  await expect(save).toBeFocused();

  const down = lines(page)
    .first()
    .getByRole('button', { name: /아래로$/u });
  const moved = main(page)
    .locator(`li[data-firm="${before[0]}"]`)
    .getByRole('button', { name: /아래로$/u });
  await down.press('Enter');
  await expect(moved).toBeFocused();
  const after = await ids(page);
  expect(after).not.toEqual(before);
  expect(after.toSorted()).toEqual(before.toSorted());

  await save.press('Enter');
  await expect(main(page).getByRole('button', { name: '순서 바꾸기' })).toBeFocused();
  await page.reload();
  await expect(lines(page)).toHaveCount(before.length);
  expect(await ids(page)).toEqual(after);
});

test('전화하지 않을 업체로 표시하면 담을 수 없고 풀면 다시 담을 수 있다', async ({ page }) => {
  await openFind(page);
  const id = (await unlisted(page, { taken: false }).getAttribute('data-firm'))!;
  await page.goto(`/admin/firms/${id}`);
  const decline = main(page).getByRole('region', { name: '전화하지 않을 업체' });
  const add = main(page).getByRole('button', { name: '전화할 곳에 담기' });
  await hydrated(add);

  await decline.getByRole('textbox', { name: '이유' }).fill('전화하지 말아 달라고 함');
  await decline.getByRole('button', { name: '전화하지 않을 업체로 표시' }).press('Enter');
  const undo = decline.getByRole('button', { name: '다시 전화할 업체로 바꾸기' });
  await expect(undo).toBeFocused();
  await expect(add).toBeHidden();

  await undo.press('Enter');
  await expect(decline.getByRole('button', { name: '전화하지 않을 업체로 표시' })).toBeFocused();
  await add.press('Enter');
  await expect(main(page).getByRole('link', { name: /^전화할 곳 \d+번째$/u })).toBeFocused();
});

for (const width of [375, 1366]) {
  test(`${width}px에서 전화할 곳을 읽는 동안과 읽은 뒤에 화면이 밀리지 않는다`, async ({
    page
  }) => {
    await page.setViewportSize({ width, height: 812 });
    const { promise: held, resolve: release } = Promise.withResolvers<void>();
    await page.route(
      (url) => url.pathname === CALL_LIST_PATH,
      async (route) => {
        await held;
        await route.continue();
      }
    );
    await page.goto('/admin/firms');
    await hydrated(callTab(page));
    await page.waitForLoadState('load');
    const top = () =>
      main(page)
        .locator('[data-slot="admin-firms"] .min-h-58')
        .evaluate((node) => {
          const { top: from, height } = node.getBoundingClientRect();
          return [Math.round(from), Math.round(height)];
        });
    const reading = await top();
    const shifted = await watchShifts(page);
    release();
    await expect(lines(page).first()).toBeVisible();
    await page.waitForTimeout(300);
    expect(await shifted()).toBe(0);
    // 뼈대가 통째로 바뀌면 밀림으로 세지 않는다. 칸의 자리와 높이를 따로 견준다.
    expect(await top()).toEqual(reading);
  });
}

for (const width of [375, 768, 1366, 1920, 2560]) {
  test(`${width}px에서 전화할 곳과 업체 한 곳이 옆으로 넘치지 않는다`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await openCallList(page);
    const over = () =>
      page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth
      );
    expect(await over()).toBeLessThanOrEqual(0);
    const id = await lines(page).nth(1).getAttribute('data-firm');
    await page.goto(`/admin/firms/${id}`);
    await expect(main(page).getByRole('region', { name: '연락 기록' })).toContainText('연락 방법');
    expect(await over()).toBeLessThanOrEqual(0);
  });
}
