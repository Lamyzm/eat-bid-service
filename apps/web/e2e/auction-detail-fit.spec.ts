/**
 * @module 책임: 공고 상세(`/auctions/[auctionId]`, #1181·#1183)를 실제 창 크기 열한 가지에서 열어, 접힌 판과 펼친 칸 다섯에 가로 넘침, 글자 겹침, 잘린 글, 12px보다
 * 작은 글자가 없는지 잰다. 사업장이 열 곳인 계정이 기본이다.
 */
import { test } from '@playwright/test';

import {
  DETAIL_TILES,
  NOTICE,
  openNotice,
  opened,
  toggle,
  toTop
} from './support/auction-board/board-page';
import { settled } from './support/home/home-page';
import { expectWindowFit, WINDOW_SIZES } from './support/window-fit';

test('개찰 뒤 공고는 창 열한 가지에서 접힌 판과 펼친 칸 다섯이 모두 창에 맞는다', async ({
  page
}) => {
  test.setTimeout(240_000);
  await openNotice(page, NOTICE.opened);
  for (const size of WINDOW_SIZES) {
    const where = `${size.width}×${size.height}`;
    await page.setViewportSize(size);
    await settled(page);
    await expectWindowFit(page, `${where} · 접힘`);
    for (const id of DETAIL_TILES) {
      await toggle(page, id).click();
      await opened(page, id);
      await toTop(page);
      await expectWindowFit(page, `${where} · ${id}`);
      await page.keyboard.press('Escape');
      await settled(page);
    }
  }
});

for (const [name, notice] of [
  ['개찰 전', NOTICE.upcoming],
  ['명단 나오기 전', NOTICE.waiting],
  ['유찰', NOTICE.failed],
  ['업체 1곳', NOTICE.oneBidder]
] as const)
  test(`${name} 공고는 창 열한 가지에서 접힌 판과 펼친 첫 칸이 창에 맞는다`, async ({ page }) => {
    test.setTimeout(180_000);
    await openNotice(page, notice);
    for (const size of WINDOW_SIZES) {
      const where = `${size.width}×${size.height}`;
      await page.setViewportSize(size);
      await settled(page);
      await expectWindowFit(page, `${where} · 접힘`);
      await toggle(page, 'roster').click();
      await opened(page, 'roster');
      await toTop(page);
      await expectWindowFit(page, `${where} · 첫 칸`);
      await page.keyboard.press('Escape');
      await settled(page);
    }
  });

test('일부만 읽지 못한 공고도 창 열한 가지에 맞는다', async ({ page }) => {
  await openNotice(page, NOTICE.readFailure);
  for (const size of WINDOW_SIZES) {
    await page.setViewportSize(size);
    await settled(page);
    await expectWindowFit(page, `${size.width}×${size.height} · 실패`);
  }
});
