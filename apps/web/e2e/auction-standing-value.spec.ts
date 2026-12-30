/**
 * @module 책임: 개찰 전 공고 상세의 첫 화면에서 고른 사업장의 이번 `eatbid 추천`(비율과 금액)을 누르지 않고 읽는지, 사업장을 바꾸면 따라 바뀌는지, 금액을 복사하면 eaT
 * 입력 칸에 붙는 숫자만 담기는지 실제 브라우저에서 확인한다. 학교, 업체, 숫자는 모두 지어낸 것이다.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';

import { NOTICE, opened, openNotice, tile, toggle } from './support/auction-board/board-page';
import { settled } from './support/home/home-page';

test.use({ viewport: { width: 1366, height: 768 } });

/** 주소로 첫 사업장(해오름푸드)을 고른 공고다. 고르지 않으면 이미 넣은 사업장이 먼저 선다. */
const FIRST = `${NOTICE.upcoming}?biz=301`;
const RATES = /\d{2}\.\d{3}%/g;
const standing = (page: Page) =>
  tile(page, 'roster').locator('[data-slot="tile-face"] [data-slot="standing-value"]');
const copyAmount = (page: Page) =>
  standing(page).getByRole('button', { name: /eatbid 추천 금액 복사/ });

const time = (page: Page) => tile(page, 'roster').locator('[data-slot="progress-time"] > p');
const sizeOf = (target: Locator) =>
  target.evaluate((node) => Number.parseFloat(getComputedStyle(node).fontSize));

/** 마우스를 올린 칸은 조금 떠오르므로 비켜 두고 잰다. */
async function placesOf(page: Page) {
  await page.mouse.move(0, 0);
  await settled(page);
  const top = (selector: string) =>
    tile(page, 'roster')
      .locator(selector)
      .first()
      .evaluate((node) => Math.round(node.getBoundingClientRect().top));
  return {
    time: await sizeOf(time(page)),
    value: await top('[data-slot="standing-value"] [data-slot="tile-number"]'),
    steps: await top('[data-slot="progress-steps"]')
  };
}

async function pickStanding(page: Page, name: RegExp): Promise<void> {
  await page
    .getByRole('banner')
    .getByRole('button', { name: /해오름푸드|들꽃축산/ })
    .click();
  await page.getByRole('radio', { name }).click();
  await settled(page);
}

test('개찰 전 공고를 열면 고른 사업장의 이번 추천 비율과 금액이 첫 화면에 선다', async ({
  page
}) => {
  await openNotice(page, FIRST, { account: '10-yet' });
  await expect(standing(page)).toBeInViewport({ ratio: 1 });
  await expect(standing(page).getByRole('heading')).toHaveText(/해오름푸드\s*eatbid 추천/);
  await expect(standing(page)).toContainText('88.139%');
  await expect(standing(page)).toContainText('7,561,233원');
  await expect(standing(page)).not.toContainText('넣은 값');
});

test('사업장을 바꾸면 값이 따라 바뀌고, 이미 넣은 사업장은 넣은 값과 추천을 함께 읽는다', async ({
  page
}) => {
  await openNotice(page, NOTICE.upcoming);
  await expect(standing(page).getByRole('heading')).toHaveText(/해오름푸드\s*eatbid 추천/);
  const first = await standing(page).innerText();
  await pickStanding(page, /들꽃축산/);
  await expect(standing(page).getByRole('heading')).toHaveText(/들꽃축산\s*eatbid 추천/);
  const second = await standing(page).innerText();
  for (const text of [first, second])
    expect(text.replaceAll(/\s+/g, ' ')).toMatch(
      /eatbid 추천 \d{2}\.\d{3}% .*[\d,]+원 .*넣은 값 \d{2}\.\d{3}% [\d,]+원/
    );
  expect(second.match(RATES)).not.toEqual(first.match(RATES));
});

test('사업장을 바꿔도 시간의 크기와 값, 단계의 자리가 그대로다', async ({ page }) => {
  for (const account of ['10-yet', '10-partial']) {
    await openNotice(page, FIRST, { account });
    const before = await placesOf(page);
    await pickStanding(page, /들꽃축산/);
    await expect(standing(page).getByRole('heading')).toHaveText(/들꽃축산/);
    expect(await placesOf(page)).toEqual(before);
  }
});

test('금액을 누르면 쉼표와 원을 뺀 숫자만 복사되고 칸은 펼쳐지지 않는다', async ({
  page,
  context
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openNotice(page, FIRST, { account: '10-yet' });
  await copyAmount(page).click();
  await expect(copyAmount(page)).toContainText('복사됨');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('7561233');
  await expect(page.locator('[data-slot="board-tile"][data-expanded]')).toHaveCount(0);
});

test('복사한 뒤 사업장을 바꾸면 복사됨이 지워진다', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openNotice(page, NOTICE.upcoming);
  await copyAmount(page).click();
  await expect(copyAmount(page)).toContainText('복사됨');
  await pickStanding(page, /들꽃축산/);
  await expect(copyAmount(page)).not.toContainText('복사됨');
});

test('아직 계산하지 않은 사업장은 계산 전, 이용권이 없는 계정은 이용권 없음이라고 적고 복사 단추를 두지 않는다', async ({
  page
}) => {
  await openNotice(page, FIRST, { account: '10-yet' });
  await pickStanding(page, /들꽃축산/);
  await expect(standing(page)).toContainText('계산 전');
  await expect(standing(page).getByRole('button')).toHaveCount(0);
  await openNotice(page, NOTICE.upcoming, { account: '3-nopass' });
  await expect(standing(page)).toContainText('이용권 없음');
  await expect(standing(page).getByRole('button')).toHaveCount(0);
});

test('다른 사업장에는 있는 값이 고른 사업장에만 없으면 값 없음이라고 적는다', async ({ page }) => {
  await openNotice(page, NOTICE.upcoming, { account: '10-partial' });
  await pickStanding(page, /들꽃축산/);
  await expect(standing(page)).toContainText('값 없음');
  await expect(standing(page).getByRole('button')).toHaveCount(0);
});

test('하한율 88%라 값을 내지 않는 공고는 시간을 크게 두고 내가 넣은 값도 그대로 보인다', async ({
  page
}) => {
  for (const width of [1366, 390]) {
    await page.setViewportSize({ width, height: 768 });
    await openNotice(page, NOTICE.upcomingOtherFloor);
    await expect(standing(page)).toHaveCount(0);
    expect(await sizeOf(time(page))).toBeGreaterThan(60);
    await expect(tile(page, 'roster').getByText('해오름푸드')).toBeVisible();
  }
});

test('휴대폰에서 다른 칸을 펼쳐도 첫 칸의 시간이 커지지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openNotice(page, NOTICE.upcoming);
  const before = await sizeOf(time(page));
  await toggle(page, 'firms').click();
  await opened(page, 'firms');
  expect(await sizeOf(time(page))).toBe(before);
});

test('개찰한 뒤 명단을 기다리는 공고는 값을 보이되 복사 단추를 두지 않는다', async ({ page }) => {
  await openNotice(page, NOTICE.waiting);
  await expect(standing(page)).toContainText(/eatbid 추천\s*\d{2}\.\d{3}%/);
  await expect(standing(page).getByRole('button')).toHaveCount(0);
});

test('지난 낙찰 그림의 값표 위에는 그 값이 나온 공고의 날짜가 선다', async ({ page }) => {
  await openNotice(page, NOTICE.upcoming);
  await expect(tile(page, 'past').locator('[data-slot="past-tag-date"]')).toHaveText(
    /^\d{1,2}월 \d{1,2}일$/
  );
});
