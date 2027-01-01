/**
 * @module 책임: 개찰된 공고에서 넣지 않은 사업장이 마감 전에 받은 추천을 상세의 사업장 칸, 맨 왼쪽 글, 명단, 지난 낙찰에서 같은 숫자로 읽는지, 받은 추천이 없으면 비워 두는지
 * 확인한다(#1617). 이름과 숫자는 모두 지어낸 것이다.
 */
import { expect, test, type Page } from '@playwright/test';

import {
  leadNumber,
  NOTICE,
  opened,
  openNotice,
  pickedCell,
  pickStanding,
  tile,
  toggle
} from './support/auction-board/board-page';

test.use({ viewport: { width: 1366, height: 768 } });

const NOT_BID = '맑은샘식품';
const leadLines = (page: Page) => tile(page, 'roster').locator('[data-slot="notice-lines"]');
const pastNames = (page: Page) =>
  tile(page, 'past')
    .getByRole('list', { name: '차트에 표시할 값' })
    .getByRole('button', { name: /^(?:eatbid 추천|전국 값)/ });

/** 화면처럼 소수 셋째 자리에서 버린, 응답이 준 추천이다. */
async function receivedRate(page: Page, notice: string, businessId: string): Promise<string> {
  const response = await page.request.get(`/api/v1/me/auctions/${notice}/outcome`);
  expect(response.ok()).toBe(true);
  const { rows } = await response.json();
  const row = rows.find((entry: { businessId: string }) => entry.businessId === businessId);
  return /^\d+\.\d{3}/.exec(row.shownValue.value.rate.value)![0];
}

test('넣지 않은 사업장을 고르면 마감 전에 받은 추천이 칸, 맨 왼쪽, 명단, 지난 낙찰에 같은 숫자로 선다', async ({
  page
}) => {
  await openNotice(page, NOTICE.opened, { account: '3' });
  await pickStanding(page, NOT_BID);
  const received = await receivedRate(page, NOTICE.opened, '303');

  await expect(leadNumber(page)).toHaveText('안 넣음');
  await expect(leadLines(page)).toContainText(`추천 ${received}%`);
  await expect(leadLines(page)).toContainText('넣었으면 낙찰인 값');
  await expect(tile(page, 'roster').locator('[data-slot="notice-plot"]')).toContainText(
    `추천 ${received}`
  );
  await expect(pickedCell(page)).toContainText(new RegExp(`추천\\s*${received}\\s*안 넣음`));
  await expect(
    tile(page, 'past').locator('[data-slot="tile-figure"]').getByText(received, { exact: true })
  ).toBeVisible();

  await toggle(page, 'past').click();
  await opened(page, 'past');
  await expect(pastNames(page).first()).toContainText('eatbid 추천');

  await page.keyboard.press('Escape');
  await openNotice(page, `${NOTICE.opened}?biz=303&open=roster`, { account: '3' });
  await opened(page, 'roster');
  const offer = tile(page, 'roster')
    .getByRole('table')
    .getByRole('row', { name: /eatbid 추천/ });
  await expect(offer).toContainText(`${received}%`);
  await expect(offer).toContainText(/[\d,]+원/);
  await expect(tile(page, 'roster')).not.toContainText('전국 값');
});

test('한 곳만 등록한 계정도 넣지 않은 공고에서 받은 추천과 금액을 읽는다', async ({ page }) => {
  await openNotice(page, NOTICE.notEntered, { account: '1' });
  const received = await receivedRate(page, NOTICE.notEntered, '301');
  await expect(leadNumber(page)).toHaveText('안 넣음');
  await expect(leadLines(page)).toContainText(`추천 ${received}%`);
  await expect(pickedCell(page)).toContainText(/안 넣음\s*[\d,]+원/);
});

test('유찰된 공고도 넣지 않은 한 곳이 받은 추천을 사업장 칸에 보인다', async ({ page }) => {
  await openNotice(page, NOTICE.failedNotEntered, { account: '1' });
  const received = await receivedRate(page, NOTICE.failedNotEntered, '301');
  await expect(pickedCell(page)).toContainText(received);
});

for (const { title, account } of [
  { title: '마감 전에 추천을 본 적이 없으면', account: '3-usual-unseen' },
  { title: '이용권이 없으면', account: '3-usual-nopass' }
])
  test(`${title} 추천 자리를 비우고 전국 값으로 채우지 않는다`, async ({ page }) => {
    await openNotice(page, `${NOTICE.opened}?biz=303&open=roster`, { account });
    await opened(page, 'roster');
    await expect(tile(page, 'roster')).not.toContainText(/추천|전국 값/);
    await openNotice(page, `${NOTICE.opened}?biz=303`, { account });
    await expect(leadNumber(page)).toHaveText('안 넣음');
    await expect(leadLines(page)).toHaveText(/^낙찰 \d+\.\d{3}%$/);
    await expect(pickedCell(page)).toContainText(new RegExp(`${NOT_BID}\\s*안 넣음`));
    await expect(tile(page, 'roster')).not.toContainText('추천');
  });
