/**
 * @module 책임: 새 홈(`/home`)의 펼친 칸을 휴대폰에서 손가락으로 밀어 본다 — 그림 위에서도 칸이 스크롤되는지, 끝까지 내려도 닫기가 남는지. 누를 자리의 크기는
 * `home-touch.spec.ts`가 본다.
 */
import { expect, test, type Page } from '@playwright/test';

import { HOME_TILES, openHome, toggle } from './support/home/home-page';
import { recountDay } from './support/home/recount';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 664 } });

/** 손가락을 대고 옮긴 뒤 뗀다. 스크롤로 넘길지는 브라우저가 정한다. */
async function swipe(page: Page, from: { x: number; y: number }, dx: number, dy: number) {
  const client = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', share: number) =>
    client.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x: from.x + dx * share, y: from.y + dy * share }]
    });
  await send('touchStart', 0);
  for (let step = 1; step <= 10; step += 1) await send('touchMove', step / 10);
  await send('touchEnd', 1);
  await client.detach();
}

/** 손을 뗀 뒤에도 미끄러지는 스크롤이 멎을 때까지 기다린다. 느린 기계에서는 다음 손짓까지 남아 있다. */
async function untilStill(read: () => Promise<number>) {
  let before = Number.NaN;
  await expect
    .poll(async () => {
      const last = before;
      before = await read();
      return before - last;
    })
    .toBe(0);
}

test('시계의 다이얼 위를 위로 밀면 칸이 스크롤되고, 옆으로 끌거나 누르면 시각을 고른다', async ({
  page
}) => {
  await openHome(page, { search: '?open=clock' });
  const body = page.locator('[data-expanded] > [data-slot="tile-body"]');
  const scrolled = () => body.evaluate((node) => node.scrollTop);
  const hour = page.locator('[data-slot="dial-hour"]');
  const { x, y, width, height } = (await page.locator('[data-slot="dial"]').boundingBox())!;
  const first = await hour.textContent();
  await swipe(page, { x: x + width * 0.3, y: y + height * 0.75 }, 0, -200);
  await expect.poll(scrolled).toBeGreaterThan(100);
  await untilStill(scrolled);
  await expect(hour).toHaveText(first!);
  await body.evaluate((node) => node.scrollTo(0, 0));
  await untilStill(scrolled);
  expect(await scrolled()).toBe(0);
  await swipe(page, { x: x + width * 0.2, y: y + height * 0.3 }, 220, 0);
  await expect(hour).not.toHaveText(first!);
  expect(await scrolled()).toBe(0);
  await page.touchscreen.tap(x + width * 0.2, y + height * 0.8);
  await expect(hour).toHaveText(`${recountDay(10).hours[0]}시`);
});

test('칸이 스크롤되지 않는 창에서는 다이얼을 위로 밀어도 바늘이 따라온다', async ({ page }) => {
  for (const size of [
    { width: 1180, height: 820 },
    { width: 844, height: 390 }
  ]) {
    await page.setViewportSize(size);
    await openHome(page, { search: '?open=clock' });
    const hour = page.locator('[data-slot="dial-hour"]');
    const first = await hour.textContent();
    const { x, y, width, height } = (await page.locator('[data-slot="dial-ring"]').boundingBox())!;
    const client = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', share: number) =>
      client.send('Input.dispatchTouchEvent', {
        type,
        touchPoints:
          type === 'touchEnd' ? [] : [{ x: x + width * 0.02, y: y + height * (0.7 - 0.4 * share) }]
      });
    await touch('touchStart', 0);
    for (let step = 1; step <= 10; step += 1) await touch('touchMove', step / 10);
    // 아직 떼지 않았다.
    await expect(hour).not.toHaveText(first!);
    await touch('touchEnd', 1);
    await client.detach();
  }
});

for (const { id, name } of HOME_TILES)
  test(`${name} 칸을 끝까지 내려도 닫기 단추는 제자리에 남는다`, async ({ page }) => {
    await openHome(page, { search: `?open=${id}` });
    const before = await toggle(page, id).boundingBox();
    await page
      .locator('[data-expanded] > [data-slot="tile-body"]')
      .evaluate((node) => node.scrollTo(0, node.scrollHeight));
    expect(await toggle(page, id).boundingBox()).toEqual(before);
    await toggle(page, id).tap();
    await expect(page).toHaveURL(/\/home$/);
  });
