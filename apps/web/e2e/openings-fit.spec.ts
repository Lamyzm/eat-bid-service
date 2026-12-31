/**
 * @module 책임: 전국 개찰(`/openings`, #1453)이 실제 창 크기마다 넘치거나 겹치거나 잘리지 않는지, 그림과 표를 바꾸거나 날을 옮겨도 그림 자리가 그대로인지를 실제
 * 브라우저에서 잰다.
 */
import { expect, test } from '@playwright/test';

import { documentHeight, watchShifts } from './support/home/home-page';
import {
  choice,
  drawnStill,
  openOpenings,
  openingsReady,
  stage
} from './support/openings/openings-page';
import { expectWindowFit, WINDOW_SIZES } from './support/window-fit';

// dev 서버는 처음 여는 화면을 그때 컴파일한다. 누른 뒤에 컴파일하면 주소가 5초 안에 바뀌지 않아(#1560) 도착 화면을 먼저 한 번 연다.
test.beforeAll(async ({ request }) => {
  await expect(await request.get('/auctions/9302')).toBeOK();
});

/** 단추가 그림 위에 뜨는 폭(`md`)이다. */
const PHONE = 768;

for (const { width, height } of WINDOW_SIZES) {
  test(`${width}×${height} 창에서 그림과 표의 글이 넘치거나 겹치거나 잘리지 않는다`, async ({
    page
  }) => {
    await page.setViewportSize({ width, height });
    // 휴대폰에서는 `오늘 결과 8건`이 표 위에 떠 있어 겹침으로 잡힌다. 그 단추가 없는 오늘을 잰다.
    await openOpenings(page, width < PHONE ? 'today' : 'usual', { view: 'picture' });
    await expectWindowFit(page, `${width} 그림`);
    await choice(page, '보는 꼴', '표').click();
    await expect(stage(page).getByRole('table')).toBeVisible();
    await expectWindowFit(page, `${width} 표`);
  });
}

test('그림과 표, 순서와 날을 바꿔도 그림 자리와 화면 높이가 그대로다', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 633 });
  await openOpenings(page, 'few');
  const [box, height] = [await stage(page).boundingBox(), await documentHeight(page)];
  const shifted = await watchShifts(page);
  const same = async () => {
    await openingsReady(page);
    expect(await stage(page).boundingBox()).toEqual(box);
    expect(await documentHeight(page)).toBe(height);
  };
  await choice(page, '보는 꼴', '표').click();
  await same();
  await choice(page, '보는 꼴', '그림').click();
  await choice(page, '순서', '업체 적은 순').click();
  await same();
  await drawnStill(page);
  expect(await shifted()).toBe(0);
  // 날을 옮기면 건수의 자릿수가 달라져 옆 글자가 가로로 몇 px 움직인다. 브라우저는 누른 뒤 0.5초 안의 밀림을 세지 않으므로 그 합은 기계의
  // 속도에 따라 달라진다. 날을 옮길 때는 그림 자리와 화면 높이만 잰다.
  await page.getByRole('button', { name: '다음 개찰일' }).click();
  await same();
  await page.getByRole('button', { name: '이전 개찰일', exact: true }).click();
  await same();
});

test('휴대폰 폭에서는 표로 열리고 공고를 누르면 공고 상세로 간다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await openOpenings(page, 'usual');
  const [first] = await stage(page).getByRole('link').all();
  await first!.click();
  await expect(page).toHaveURL(/\/auctions\/\d+$/);
});
