/**
 * @module 책임: 전화할 곳(`/admin/firms`), 업체 찾기의 담기, 업체 한 곳(`/admin/firms/[id]`)을 이어서 쓸 때 담은 업체와 수가 세 화면에서 같은지, 두
 * 담당자가 같은 업체를 함께 맡지 않는지, 누른 단추가 사라져도 초점이 이어지는지 브라우저에서 검사한다(#1689).
 *
 * 업체와 번호는 모두 지어낸 fixture다. 시험은 수를 적어 두지 않고 화면의 수끼리 견준다.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';

import { hydrated } from './support/hydrated';
import {
  AS_CALLER,
  CALL_LIST_PATH,
  callTab,
  firmLine,
  ids,
  lines,
  main,
  openCallList,
  openFind,
  phoneCell,
  phoneFinder,
  phonePanel,
  pressUntil,
  tiles
} from './support/operator-call/pages';
import {
  FIRMS_SESSION_COOKIE_VALUE,
  OTHER_CALLER_SESSION_COOKIE_VALUE
} from './support/operator-firm-list-fixture';
import { collectConsoleErrors } from './support/screen-checks';
import { signedInStorageState } from './support/session-fixture';

test.use(AS_CALLER);

// 담은 업체와 번호는 가짜 서버가 기억한다. 다음 시험과 다음 파일이 처음 상태에서 시작하게 되돌린다.
test.afterEach(async ({ request }, testInfo) => {
  await request.post(`${testInfo.config.metadata.fixtureOrigin}/__reset`);
});

const isList = (url: URL) => url.pathname === CALL_LIST_PATH;
const numbersIn = async (target: Locator) =>
  ((await target.textContent()) ?? '').match(/[\d,.]+(?=건)/gu) ?? [];

/** 아직 담지 않은 업체 가운데 지역·품목에 고객이 있는 업체나 없는 업체의 첫 줄이다. */
const unlisted = (page: Page, { taken }: { readonly taken: boolean }) => {
  const open = lines(page).filter({
    has: page.getByRole('button', { name: /^담기/u })
  });
  return (
    taken ? open.filter({ hasText: '고객 있음' }) : open.filter({ hasNotText: '고객 있음' })
  ).first();
};

test('업체 찾기에서 담으면 전화할 곳의 수가 늘고 다시 누르면 빠진다', async ({ page }) => {
  await openFind(page);
  const before = (await callTab(page).textContent())!;
  const id = (await unlisted(page, { taken: false }).getAttribute('data-firm'))!;
  const pick = firmLine(page, id).getByRole('button');

  await pick.press('Enter');
  await expect(pick).toHaveText(/^담김/u);
  await expect(pick).toBeFocused();
  await expect(callTab(page)).not.toHaveText(before);

  await callTab(page).click();
  await expect(page).toHaveURL(/\/admin\/firms(\?firm=\d+)?$/u);
  await expect(firmLine(page, id)).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/admin\/firms\/find/u);
  await pick.press('Enter');
  await expect(pick).toHaveText(/^담기/u);
  await expect(callTab(page)).toHaveText(before);
});

test('고객이 있는 지역·품목의 업체는 누가 고객인지 보이고 담을지 묻는다', async ({ page }) => {
  await openFind(page);
  const id = (await unlisted(page, { taken: true }).getAttribute('data-firm'))!;
  const pick = firmLine(page, id).getByRole('button');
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
  // 업체 한 곳에는 추천이 나오는 공고의 비율이 한 줄 더 있다.
  await expect(main(page).locator('[data-tile-tone="sky"]')).toContainText(counted[1]!);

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

test('업체 한 곳에서 담고 바로 전화할 곳을 열면 다른 업체의 번호를 먼저 보이지 않고 담은 업체를 편다', async ({
  page
}) => {
  // 전화할 곳을 먼저 읽어 두어야 담기 전의 목록이 남는다.
  await openCallList(page);
  await main(page).getByRole('link', { name: '업체 찾기', exact: true }).click();
  const line = unlisted(page, { taken: false });
  const id = (await line.getAttribute('data-firm'))!;
  await line.getByRole('link').first().click();
  await expect(page).toHaveURL(new RegExp(`/admin/firms/${id}$`, 'u'));
  const name = (await main(page).getByRole('heading', { level: 1 }).textContent())!;

  await page.route(isList, (route) =>
    route.fulfill({ status: 500, contentType: 'application/problem+json', body: '{}' })
  );
  await main(page).getByRole('button', { name: '전화할 곳에 담기' }).click();
  await main(page)
    .getByRole('link', { name: /^전화할 곳 \d+번째$/u })
    .click();
  const wanted = new RegExp(`/admin/firms\\?firm=${id}$`, 'u');
  await expect(page).toHaveURL(wanted);
  await expect(lines(page).filter({ visible: true }).first()).toBeVisible();
  await expect(main(page).getByText('최신 목록을 불러오지 못했어요')).toBeVisible();
  await expect(tiles(page)).toHaveCount(0);

  await page.unroute(isList);
  // 다른 창에 다녀오면 다시 읽는다.
  await page.evaluate(() => window.dispatchEvent(new Event('visibilitychange')));
  await expect(tiles(page)).toContainText(name);
  await expect(page).toHaveURL(wanted);
});

test('번호 없는 업체는 따로 모이고, 찾은 번호를 붙여넣으면 바로 전화할 수 있다', async ({
  page
}) => {
  await openCallList(page);
  const find = main(page).getByRole('region', { name: /^번호 없는 업체/u });
  const without = find.locator('li[data-firm]').last();
  const id = (await without.getAttribute('data-firm'))!;
  await without.locator('[data-pick]').click();
  await expect(tiles(page).getByRole('button', { name: '전화하기' })).toHaveCount(0);
  // 찾은 곳의 업체가 맞는지 견줄 사업자번호가 곁에 있다.
  await expect(tiles(page).getByRole('button', { name: /사업자번호/u })).toBeVisible();

  const bizno = phoneCell(phoneFinder(page), '비즈노');
  const open = bizno.getByRole('link', { name: /^비즈노에서 이 업체 열기/u });
  await expect(open).toHaveAttribute('href', /^https:\/\/bizno\.net\/article\/\d{10}$/u);
  await expect(open).toHaveAttribute('target', '_blank');

  // 비즈노가 뒷자리를 가린 번호는 저장하지 않는다.
  await bizno.getByRole('textbox').fill('042-000-****');
  await bizno.getByRole('button', { name: '저장' }).click();
  await expect(bizno.getByText('뒷자리가 가려진 번호예요')).toBeVisible();
  await bizno.getByRole('textbox').fill('042) 000-0100');
  await bizno.getByRole('button', { name: '저장' }).click();

  await expect(tiles(page).getByText('042-000-0100')).toBeVisible();
  await expect(tiles(page)).toBeFocused();
  await expect(phoneFinder(page)).toHaveCount(0);
  await expect(find.locator(`li[data-firm="${id}"]`)).toHaveCount(0);
  await expect(firmLine(page, id)).toContainText('042-000-0100');
});

test('출처마다 적은 번호 가운데 하나를 골라 전화하고, 고른 번호를 지우면 번호 없는 업체로 간다', async ({
  page
}) => {
  await openCallList(page);
  const id = (await ids(page))[0]!;
  await page.goto(`/admin/firms/${id}`);
  const registry = phoneCell(phonePanel(page), '조달청 등록 정보');
  await hydrated(registry.getByRole('button', { name: '이 번호 쓰기' }));
  const number = (await registry.getByText(/^[\d-]+$/u).textContent())!;
  await registry.getByRole('button', { name: '이 번호 쓰기' }).click();
  await expect(registry).toContainText('전화 걸 번호');
  await expect(phonePanel(page).getByText('전화 걸 번호')).toHaveCount(1);

  const back = main(page).getByRole('link', { name: /^전화할 곳 \d+번째$/u });
  await back.click();
  await expect(tiles(page).getByText(number)).toBeVisible();

  await page.goto(`/admin/firms/${id}`);
  await hydrated(registry.getByRole('button', { name: '조달청 등록 정보 번호 지우기' }));
  await registry.getByRole('button', { name: '조달청 등록 정보 번호 지우기' }).click();
  const confirm = page.getByRole('alertdialog', { name: '번호 지우기' });
  await expect(confirm).toContainText(number);
  // 창을 연 두 번 누르기의 둘째 누름은 버리므로 창이 닫힐 때까지 누른다.
  await pressUntil(confirm.getByRole('button', { name: '지우기' }), () =>
    expect(confirm).toBeHidden({ timeout: 500 })
  );
  await expect(registry).toContainText('지운 번호예요');
  await expect(registry).toBeFocused();
  // 다른 칸에 번호가 남아 있어도 대신 고르지 않는다.
  await expect(phonePanel(page).getByText('전화 걸 번호')).toHaveCount(0);

  await back.click();
  await expect(
    phoneCell(phoneFinder(page), '네이버 지도').getByRole('button', { name: '이 번호 쓰기' })
  ).toBeVisible();
});

test('번호가 있는 업체와 없는 업체를 번갈아 펼쳐도 아래 목록이 밀리지 않는다', async ({ page }) => {
  await openCallList(page);
  const first = lines(page).first();
  const at = await tiles(page).evaluate((all) => all.getBoundingClientRect().height);
  const without = lines(page).filter({ hasText: '번호 없음' });
  for (const line of [without.first(), first, without.last()]) {
    await line.locator('[data-pick]').click();
    await expect(line.locator('[data-pick]')).toHaveAttribute('aria-current', 'true');
    await expect(tiles(page).getByRole('link', { name: '업체 보기' })).toBeVisible();
    expect(await tiles(page).evaluate((all) => all.getBoundingClientRect().height)).toBe(at);
  }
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
  const mine = firmLine(page, id);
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
  await expect(firmLine(other, id)).not.toContainText('(나)');
  await tiles(other)
    .getByRole('button', { name: /에게서 넘겨받기$/u })
    .press('Enter');
  await expect(firmLine(other, id)).toContainText('(나)');
  await expect(tiles(other)).toBeFocused();
  await context.close();

  await page.reload();
  await expect(mine).toBeVisible();
  await expect(mine).not.toContainText('(나)');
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

for (const [who, cookie] of [
  ['담당자 1', FIRMS_SESSION_COOKIE_VALUE],
  ['담당자 2', OTHER_CALLER_SESSION_COOKIE_VALUE]
] as const) {
  test.describe(`${who} 계정`, () => {
    test.use({ storageState: signedInStorageState('127.0.0.1', cookie) });

    test('세 화면을 처음 열 때 서버가 그린 것과 브라우저가 그린 것이 같고 오류가 없다', async ({
      page
    }) => {
      // 셸의 세션 hook이 읽는 주소다. 가짜 서버에 없어서 로그인하지 않은 답을 준다.
      await page.route('**/api/auth/get-session', (route) => route.fulfill({ json: null }));
      const errors = collectConsoleErrors(page);
      await openCallList(page);
      const id = await lines(page).first().getAttribute('data-firm');
      await openFind(page);
      await page.goto(`/admin/firms/${id}`);
      await hydrated(phonePanel(page).getByRole('button').first());
      await expect(main(page).getByRole('region', { name: '연락 기록' })).toContainText(
        '연락 방법'
      );
      errors.expectNone();
    });
  });
}
