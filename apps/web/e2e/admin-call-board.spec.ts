/**
 * @module 책임: 전화할 곳(`/admin/firms`) 한 화면에서 빼기, 되돌리기, 순서 바꾸기를 이어 눌러도 누르려던 업체만 바뀌는지, 다른 담당자가 목록을 바꾸거나
 * 읽기에 실패해도 보던 것이 말없이 달라지지 않는지 브라우저에서 검사한다(#1689).
 */
import { expect, test, type Locator, type Page } from '@playwright/test';

import { hydrated } from './support/hydrated';
import { watchShifts } from './support/layout-shifts';
import { BROWSE_FIRM } from './support/operator-firms-fixture';
import {
  AS_CALLER,
  CALL_LIST_PATH,
  callTab,
  firmLine,
  ids,
  lines,
  main,
  openCallList,
  tiles
} from './support/operator-call/pages';

test.use(AS_CALLER);

/** 처음에는 전화할 곳에 없는 업체다. */
const NOT_LISTED = BROWSE_FIRM.supplierPartyId;
/** 상호가 가장 긴 업체의 줄이다. 번호가 없는 업체는 그 아래 따로 모인다. */
const longest = (page: Page) => lines(page).filter({ hasNotText: '번호 없음' }).last();
/** 다른 담당자가 업체 찾기에서 담은 것과 같다. 보이는 목록은 다음에 다시 읽을 때 바뀐다. */
const addFirm = (page: Page, id: string) =>
  page.request.post(`${CALL_LIST_PATH}/firms/${id}`, { data: { seatConfirmed: true } });

// 담은 업체와 번호는 가짜 서버가 기억한다. 다음 시험과 다음 파일이 처음 상태에서 시작하게 되돌린다.
test.afterEach(async ({ request }, testInfo) => {
  await request.post(`${testInfo.config.metadata.fixtureOrigin}/__reset`);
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

  await page.goto(`/admin/firms/${await onCall.getAttribute('data-firm')}`);
  await expect(main(page).getByText('통화 중')).toBeVisible();
});

for (const width of [390, 1366]) {
  test(`${width}px에서 빼기를 두 번 눌러도 한 곳만 빠지고 되돌리기로 그 자리에 돌아온다`, async ({
    page
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await openCallList(page);
    const before = await ids(page);
    const removed = lines(page).nth(1);
    await removed.getByRole('button', { name: /^빼기/u }).scrollIntoViewIfNeeded();
    const box = (await removed.getByRole('button', { name: /^빼기/u }).boundingBox())!;
    const at = [box.x + box.width / 2, box.y + box.height / 2] as const;
    await page.mouse.click(...at);
    await expect(lines(page)).toHaveCount(before.length - 1);
    await page.mouse.click(...at);

    await page.getByRole('button', { name: '되돌리기' }).click();
    await expect(lines(page)).toHaveCount(before.length);
    expect(await ids(page)).toEqual(before);
    await expect(removed.locator('[data-pick]')).toBeFocused();
  });

  test(`${width}px에서 위로를 같은 자리에서 이어 누르면 처음 누른 업체가 계속 올라간다`, async ({
    page
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await openCallList(page);
    await main(page).getByRole('button', { name: '순서 바꾸기' }).click();
    const moving = (await longest(page).getAttribute('data-firm'))!;
    const up = longest(page).getByRole('button', { name: /위로$/u });
    await up.scrollIntoViewIfNeeded();
    const box = (await up.boundingBox())!;
    const place = async () => (await ids(page)).indexOf(moving);
    let before = await place();
    for (let press = 0; press < 2; press += 1) {
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await expect.poll(place).toBeLessThan(before);
      before = await place();
    }
  });

  test(`${width}px에서 상호가 길어도 잘리지 않고 모두 보인다`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await openCallList(page);
    await longest(page).locator('[data-pick]').click();
    const name = (await tiles(page).getByRole('heading').first().textContent())!;
    expect(name.length).toBeGreaterThan(12);
    const clipped = (target: Locator) =>
      target.evaluateAll(
        (all, text) =>
          all.some((node) => node.textContent === text && node.scrollWidth > node.clientWidth),
        name
      );
    expect(await clipped(tiles(page).locator('*'))).toBe(false);
    expect(await clipped(longest(page).locator('*'))).toBe(false);
  });
}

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

test('순서를 바꾸는 사이 다른 담당자가 담고 빼도 옮긴 차례가 저장된다', async ({ page }) => {
  await openCallList(page);
  const before = await ids(page);
  await main(page).getByRole('button', { name: '순서 바꾸기' }).click();
  await lines(page)
    .first()
    .getByRole('button', { name: /아래로$/u })
    .press('Enter');
  const moved = await ids(page);
  expect(moved).not.toEqual(before);
  const gone = before.at(-1)!;
  await page.request.delete(`${CALL_LIST_PATH}/firms/${gone}`);
  await addFirm(page, NOT_LISTED);

  await main(page).getByRole('button', { name: '순서 저장' }).click();
  await expect(firmLine(page, NOT_LISTED)).toBeVisible();
  await expect(firmLine(page, gone)).toHaveCount(0);
  const kept = (await ids(page)).filter((id) => id !== NOT_LISTED);
  expect(kept).toEqual(moved.filter((id) => id !== gone));
});

test('펼친 업체를 직접 뺀 뒤 다른 담당자가 다시 담아도 지금 펼친 업체가 바뀌지 않는다', async ({
  page
}) => {
  await openCallList(page);
  const [, second] = await ids(page);
  await firmLine(page, second!).locator('[data-pick]').click();
  await expect(page).toHaveURL(new RegExp(`firm=${second}$`, 'u'));
  await firmLine(page, second!)
    .getByRole('button', { name: /^빼기/u })
    .press('Enter');
  await expect(firmLine(page, second!)).toHaveCount(0);
  const shown = (await tiles(page).getByRole('heading').first().textContent())!;
  await expect(page).not.toHaveURL(new RegExp(`firm=${second}$`, 'u'));

  await addFirm(page, second!);
  // 다른 업체를 맡으면 새 목록을 읽는다.
  await lines(page)
    .getByRole('button', { name: /^내가 맡기/u })
    .first()
    .press('Enter');
  await expect(firmLine(page, second!)).toBeVisible();
  await expect(tiles(page).getByRole('heading').first()).toHaveText(shown);
});

test('다른 담당자가 맡은 업체를 빼면 되돌려도 맡은 것은 돌아오지 않는다고 알린다', async ({
  page
}) => {
  await openCallList(page);
  const held = lines(page).filter({ hasText: '담당자 2' }).filter({ hasText: '까지 맡음' }).first();
  const id = (await held.getAttribute('data-firm'))!;
  await held.getByRole('button', { name: /^빼기/u }).click();
  await expect(page.locator('[data-slot=toast]')).toContainText(
    '되돌려도 담당자 2가 맡은 것은 돌아오지 않아요'
  );
  await page.getByRole('button', { name: '되돌리기' }).click();
  await expect(firmLine(page, id).getByRole('button', { name: /^내가 맡기/u })).toBeVisible();
});

test('빠진 업체의 링크로 들어오면 빠졌다고 알리고 펼친 업체에 맞춰 주소를 고친다', async ({
  page
}) => {
  await openCallList(page, `?firm=${NOT_LISTED}`);
  await expect(page.locator('[data-slot=toast]')).toContainText('전화할 곳에서 빠진 업체예요');
  const [first] = await ids(page);
  await expect(page).toHaveURL(new RegExp(`firm=${first}$`, 'u'));
});

test('펼쳐 둔 업체를 다른 담당자가 빼면 다른 업체로 바꾸지 않고 빠졌다고 알린다', async ({
  page
}) => {
  await openCallList(page);
  const all = await ids(page);
  await lines(page).nth(2).locator('[data-pick]').click();
  const name = (await tiles(page).getByRole('heading').first().textContent())!;
  const removed = await page.request.delete(`${CALL_LIST_PATH}/firms/${all[2]}`);
  expect(removed.ok()).toBe(true);
  // 다른 업체를 맡으면 새 목록을 읽는다.
  await lines(page)
    .getByRole('button', { name: /^내가 맡기/u })
    .first()
    .press('Enter');

  await expect(lines(page)).toHaveCount(all.length - 1);
  await expect(tiles(page)).toContainText('전화할 곳에서 빠진 업체예요');
  await expect(tiles(page)).toContainText(name);
  await tiles(page).getByRole('button', { name: '다음 업체 보기' }).press('Enter');
  await expect(tiles(page)).not.toContainText(name);
  await expect(tiles(page)).toBeFocused();
});

test('목록을 읽지 못하면 그렇게 알리고 다시 시도하면 목록이 선다', async ({ page }) => {
  await page.route(
    (url) => url.pathname === CALL_LIST_PATH,
    (route) => route.fulfill({ status: 500, contentType: 'application/problem+json', body: '{}' })
  );
  await page.goto('/admin/firms');
  const failed = main(page).getByText('전화할 곳을 불러오지 못했어요');
  const retry = main(page).getByRole('button', { name: '다시 시도' });
  await expect(failed).toBeVisible({ timeout: 20_000 });
  await retry.click();
  // 다시 읽는 동안에도 실패 글이 뼈대로 바뀌지 않는다.
  await expect(retry).toBeDisabled();
  await expect(failed).toBeVisible();
  await expect(retry).toBeEnabled({ timeout: 20_000 });

  await page.unrouteAll();
  await retry.click();
  await expect(lines(page).first()).toBeVisible();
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
