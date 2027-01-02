/**
 * @module 책임: 넣을 공고 카드의 학교 이름이 값이 크게 선 사업장을 고른 채 공고 상세로 가고, 돌아오면 걸어 둔 조건·고른 공고·목록을 내린 자리가 그대로인지 넓은 창과 휴대폰에서 본다.
 */
import { expect, test, type Page } from '@playwright/test';

import { hydrated } from './support/hydrated';
import { card, chip, openWork, rows, tile, total, workReady } from './support/work/work-page';

// dev 서버는 처음 여는 화면을 그때 컴파일한다. 누른 뒤에 컴파일하면 주소가 늦게 바뀐다(#1352).
test.beforeAll(async ({ request }) => {
  await expect(await request.get('/auctions/9302')).toBeOK();
});

const box = (page: Page) => tile(page, 'list').locator('[data-slot="notices-scroll"]');
const backLink = (page: Page) => page.getByRole('link', { name: '돌아가기', exact: true });

/** 조건을 걸고 아래쪽 공고를 고른 뒤, 돌아왔을 때 견줄 것을 돌려준다. */
async function pickDeepNotice(page: Page) {
  await openWork(page, { account: '3' });
  await chip(page, 'item-unknown').click();
  await workReady(page);
  // 휴대폰의 첫 화면은 앞의 20건만 편다.
  const more = page.getByRole('button', { name: '더 보기' });
  if (await more.isVisible()) await more.click();
  const button = rows(page).locator('[data-notice]').nth(40);
  await button.scrollIntoViewIfNeeded();
  await button.click();
  await workReady(page);
  return {
    id: (await button.getAttribute('data-notice'))!,
    name: (await button.innerText()).trim(),
    from: page.url(),
    total: await total(page).innerText(),
    // 휴대폰에서는 상자가 아니라 문서가 움직인다.
    place: await places(page)
  };
}

const places = async (page: Page) => ({
  box: await box(page).evaluate((node) => Math.round(node.scrollTop)),
  document: await page.evaluate(() => Math.round(window.scrollY))
});

async function expectSame(page: Page, left: Awaited<ReturnType<typeof pickDeepNotice>>) {
  await expect(page).toHaveURL(left.from);
  await workReady(page);
  await expect(total(page)).toHaveText(left.total);
  await expect(chip(page, 'item-unknown')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator(`#main-content [data-notice="${left.id}"]`)).toHaveAttribute(
    'aria-current',
    'true'
  );
  await expect.poll(() => places(page)).toEqual(left.place);
}

for (const [name, back] of [
  ['돌아가기 꺾쇠', (page: Page) => backLink(page).click()],
  ['브라우저 뒤로 가기', (page: Page) => page.goBack()]
] as const)
  test(`카드의 학교 이름으로 상세에 갔다가 ${name}로 돌아오면 조건과 고른 공고와 목록 자리가 그대로다`, async ({
    page
  }) => {
    await page.setViewportSize({ width: 1366, height: 633 });
    const left = await pickDeepNotice(page);
    expect(left.place.box).toBeGreaterThan(0);
    await card(page).getByRole('link', { name: left.name, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/auctions/${left.id}\\?biz=\\d+$`));
    await expect(page.getByRole('heading', { level: 1, name: left.name })).toBeVisible();
    await hydrated(backLink(page));
    await back(page);
    await expectSame(page, left);
    await expect(card(page).getByRole('link', { name: left.name, exact: true })).toBeVisible();
  });

test('휴대폰에서도 아래 판의 학교 이름으로 상세에 가고, 상세에는 그 판이 남지 않으며, 돌아오면 고르던 자리다', async ({
  page
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const left = await pickDeepNotice(page);
  const sheet = page.locator('[data-notice-sheet]');
  await sheet.getByRole('link', { name: left.name, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/auctions/${left.id}\\?biz=\\d+$`));
  await expect(page.getByRole('heading', { level: 1, name: left.name })).toBeVisible();
  await expect(sheet.filter({ visible: true })).toHaveCount(0);
  // 판의 뒤 배경이 남으면 상세가 눌리지 않는다.
  await hydrated(backLink(page));
  await backLink(page).click();
  await expectSame(page, left);
  // 떠날 때 열려 있던 판도 그대로 열려 있어 값을 이어서 본다.
  await expect(sheet.getByRole('link', { name: left.name, exact: true })).toBeVisible();
});
