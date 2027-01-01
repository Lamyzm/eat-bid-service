/**
 * @module 책임: 개찰 전 공고 상세의 맨 위 칸에서 고른 사업장의 값(넣지 않았으면 `eatbid 추천`, 넣었으면 넣은 값과 다른 추천)을 누르지 않고 읽는지, 사업장 칸을 누르면 따라
 * 바뀌는지, 복사하면 eaT 입력 칸에 붙는 추천 숫자만 담기는지 실제 브라우저에서 확인한다(#1547). 학교, 업체, 숫자는 모두 지어낸 것이다.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';

import {
  businessCell,
  leadNumber,
  NOTICE,
  opened,
  openNotice,
  pickedCell,
  pickStanding,
  standingValue,
  tile,
  toggle
} from './support/auction-board/board-page';
import { settled, watchShifts } from './support/home/home-page';

test.use({ viewport: { width: 1366, height: 768 } });

/** 주소로 첫 사업장(해오름푸드)을 고른 공고다. 고르지 않으면 이미 넣은 사업장이 먼저 선다. */
const FIRST = `${NOTICE.upcoming}?biz=301`;
const EXPANDED = '[data-slot="board-tile"][data-expanded]';

const copyAmount = (page: Page) => standingValue(page).getByRole('button', { name: /추천 복사$/ });
const clipboard = (page: Page) => page.evaluate(() => navigator.clipboard.readText());
const sizeOf = (target: Locator) =>
  target.evaluate((node) => Number.parseFloat(getComputedStyle(node).fontSize));

/** 마우스를 올린 칸은 조금 떠오르므로 비켜 두고 잰다. */
async function placesOf(page: Page) {
  await page.mouse.move(0, 0);
  await settled(page);
  return tile(page, 'roster').evaluate((area) =>
    ['notice-number', 'value-main', 'value-money', 'cells-head', 'business-cells'].map((slot) => {
      const { x, y } = area.querySelector(`[data-slot="${slot}"]`)!.getBoundingClientRect();
      return `${slot} ${Math.round(x)},${Math.round(y)}`;
    })
  );
}

test('개찰 전 공고를 열면 고른 사업장의 이번 추천 비율과 금액이 첫 화면에 선다', async ({
  page
}) => {
  await openNotice(page, FIRST, { account: '10-yet' });
  await expect(standingValue(page)).toBeInViewport({ ratio: 1 });
  await expect(standingValue(page)).toContainText(/해오름푸드\s*eatbid 추천/);
  await expect(standingValue(page)).toContainText('88.139%');
  await expect(standingValue(page)).toContainText('7,561,233원');
  await expect(standingValue(page)).not.toContainText('넣은 값');
});

test('이미 넣은 사업장을 누르면 실제로 넣은 값이 크게 서고 다른 추천은 그 아래에 남는다', async ({
  page
}) => {
  await openNotice(page, FIRST, { account: '10-yet' });
  await pickStanding(page, '온누리미트');
  await expect(page).toHaveURL(/biz=304/);
  const value = standingValue(page);
  await expect(value.locator('[data-slot="value-head"]')).toHaveText(/온누리미트\s*넣은 값/);
  await expect(value.locator('[data-slot="value-main"]')).toContainText('87.880%');
  await expect(value.locator('[data-slot="value-below"]')).toHaveText(/추천\s*88\.659%\s*[\d,]+원/);
  // 칸도 같은 값을 말한다.
  await expect(pickedCell(page)).toContainText('87.880');
  await expect(pickedCell(page)).toContainText('넣음');
});

test('사업장을 어느 곳으로 바꿔도 시간과 값, 사업장 칸의 자리가 그대로고 화면이 밀리지 않는다', async ({
  page
}) => {
  for (const account of ['10-yet', '10-partial', '10-nopass']) {
    await openNotice(page, FIRST, { account });
    const before = await placesOf(page);
    const shifts = await watchShifts(page, { countAfterInput: true });
    for (const name of ['들꽃축산', '맑은샘식품', '온누리미트', '소담축산']) {
      await pickStanding(page, name);
      expect(await placesOf(page), `${account} ${name}`).toEqual(before);
    }
    expect(await shifts(), account).toBe(0);
  }
});

test('모든 사업장이 같은 추천을 받은 공고에서도 칸마다 같은 값이 서고 사업장을 바꿔 고를 수 있다', async ({
  page
}) => {
  await openNotice(page, FIRST, { account: '3-same' });
  await pickStanding(page, '맑은샘식품');
  await expect(standingValue(page)).toContainText('89.325%');
  for (const name of ['들꽃축산', '맑은샘식품'])
    await expect(businessCell(page, name)).toContainText('89.325');
});

test('큰 값 옆의 복사는 쉼표와 원을 뺀 숫자만 담고 칸은 펼쳐지지 않는다', async ({
  page,
  context
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openNotice(page, FIRST, { account: '10-yet' });
  await copyAmount(page).click();
  await expect(copyAmount(page)).toHaveText('복사됨');
  expect(await clipboard(page)).toBe('7561233');
  await expect(page.locator(EXPANDED)).toHaveCount(0);
});

test('넣은 값이 크게 선 사업장에서도 복사하는 것은 추천 금액이고, 사업장을 바꾸면 복사됨이 지워진다', async ({
  page,
  context
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openNotice(page, FIRST);
  await expect(standingValue(page)).toContainText('7,604,135원');
  await expect(copyAmount(page)).toHaveText('추천 복사');
  await copyAmount(page).click();
  await expect(copyAmount(page)).toHaveText('복사됨');
  expect(await clipboard(page)).toBe('7561233');
  await pickStanding(page, '들꽃축산');
  await expect(copyAmount(page)).toHaveText('추천 복사');
});

test('칸 안의 복사는 그 사업장의 추천 금액을 담고 기준 사업장은 바꾸지 않는다', async ({
  page,
  context
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openNotice(page, FIRST);
  const shifts = await watchShifts(page, { countAfterInput: true });
  await businessCell(page, '온누리미트')
    .getByRole('button', { name: '온누리미트 추천 복사' })
    .click();
  await expect(
    tile(page, 'roster').getByRole('status').filter({ hasText: '온누리미트' })
  ).toHaveText('온누리미트 추천 7,605,885원을 복사했어요');
  expect(await clipboard(page)).toBe('7605885');
  await expect(pickedCell(page)).toContainText('해오름푸드');
  await expect(page.locator(EXPANDED)).toHaveCount(0);
  expect(await shifts()).toBe(0);
});

test('아직 계산하지 않은 사업장은 계산 전이라고 적고 복사 단추를 두지 않는다', async ({ page }) => {
  await openNotice(page, FIRST, { account: '10-yet' });
  await pickStanding(page, '들꽃축산');
  await expect(standingValue(page)).toContainText('계산 전');
  await expect(standingValue(page).getByRole('button')).toHaveCount(0);
  await expect(businessCell(page, '들꽃축산').getByRole('button')).toHaveCount(1);
});

test('이용권이 없는 계정은 넣지 않은 사업장에 이용권 없음이라고 적고, 넣은 사업장은 넣은 값을 보인다', async ({
  page
}) => {
  await openNotice(page, NOTICE.upcoming, { account: '10-nopass' });
  await expect(standingValue(page)).toContainText('88.639%');
  await expect(standingValue(page)).toContainText('이용권이 있으면 추천을 볼 수 있어요');
  await pickStanding(page, '맑은샘식품');
  await expect(standingValue(page)).toContainText('이용권 없음');
  await expect(standingValue(page)).not.toContainText('%');
  // 흐린 숫자는 자리 표시다. 읽기 도구에는 까닭만 들린다.
  await expect(pickedCell(page).getByRole('button')).toHaveAccessibleName(
    /맑은샘식품\s*이용권 없음/
  );
  await expect(tile(page, 'roster').getByRole('button', { name: /복사/ })).toHaveCount(0);
});

test('다른 사업장에는 있는 추천이 고른 사업장에만 없으면 넣은 값만 보이고 복사 단추를 두지 않는다', async ({
  page
}) => {
  await openNotice(page, NOTICE.upcoming, { account: '10-partial' });
  await pickStanding(page, '들꽃축산');
  await expect(standingValue(page)).toContainText('89.012%');
  await expect(standingValue(page)).not.toContainText('추천');
  await expect(standingValue(page).getByRole('button')).toHaveCount(0);
});

test('하한율 88%라 값을 내지 않는 공고는 넣은 사업장에 넣은 값을, 넣지 않은 사업장에 값 없음과 까닭을 적는다', async ({
  page
}) => {
  for (const width of [1366, 390]) {
    await page.setViewportSize({ width, height: 768 });
    await openNotice(page, NOTICE.upcomingOtherFloor);
    await expect(standingValue(page)).toContainText(/해오름푸드\s*넣은 값/);
    await expect(standingValue(page)).toContainText('하한율 88% 공고는 값이 없어요');
    await pickStanding(page, '맑은샘식품');
    await expect(standingValue(page)).toContainText('값 없음');
    await expect(standingValue(page)).toContainText('하한율 88% 공고는 값이 없어요');
    await expect(tile(page, 'roster').getByRole('button', { name: /복사/ })).toHaveCount(0);
  }
});

test('휴대폰에서 다른 칸을 펼쳐도 첫 칸의 시간이 커지지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openNotice(page, NOTICE.upcoming);
  const before = await sizeOf(leadNumber(page));
  await toggle(page, 'firms').click();
  await opened(page, 'firms');
  expect(await sizeOf(leadNumber(page))).toBe(before);
});

test('개찰한 뒤 명단을 기다리는 공고는 값을 보이되 복사 단추를 두지 않는다', async ({ page }) => {
  await openNotice(page, NOTICE.waiting);
  await expect(standingValue(page)).toContainText(/넣은 값\s*\d{2}\.\d{3}%/);
  await expect(tile(page, 'roster').getByRole('button', { name: /복사/ })).toHaveCount(0);
});

test('지난 낙찰 그림의 값표 위에는 그 값이 나온 공고의 날짜가 선다', async ({ page }) => {
  await openNotice(page, NOTICE.upcoming);
  await expect(tile(page, 'past').locator('[data-slot="past-tag-date"]')).toHaveText(
    /^\d{1,2}월 \d{1,2}일$/
  );
});
