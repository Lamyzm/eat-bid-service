/**
 * @module 책임: `넣은 공고` 칸의 점 그림(#1180)에서 넣은 것으로 볼 값을 바꾸면 건수가 원천과 맞게 바뀌고, 점이 옮겨 가는 중에 되돌려도 처음 자리로 돌아오며,
 * 그 사이 화면이 밀리지 않는지 확인한다.
 */
import { expect, test } from '@playwright/test';

import { items, sourceOf } from './support/home/recount';
import { openResults, tile } from './support/result-board/page';
import { inSpan, recountReplay } from './support/result-board/recount';

test.use({ viewport: { width: 1366, height: 633 }, contextOptions: { reducedMotion: 'reduce' } });

/** 그려진 점을 견줄 수 있게 canvas의 그림을 글로 바꾼다. */
const picture = (canvas: HTMLCanvasElement | SVGElement) =>
  (canvas as HTMLCanvasElement).toDataURL();

test('값을 바꾸면 비교한 공고에서 센 낙찰이 원천과 같고 고른 방식이 다른 칸에도 쓰인다', async ({
  page
}) => {
  const auctions = inSpan(sourceOf(10), '2026-12');
  await openResults(page, { search: '?open=mylist' });
  const mylist = tile(page, 'mylist');
  await mylist.getByRole('button', { name: 'eatbid 값과 비교', exact: true }).click();
  await expect(page).toHaveURL(/s=dots/);
  const { won, replayOnly, mineOnly, compared } = recountReplay(auctions, 'selected');
  await expect(mylist).toContainText(`비교한 공고 ${items(compared)}`);
  await expect(mylist.getByRole('status')).toContainText(
    `낙찰 ${items(won - replayOnly + mineOnly)},`
  );
  await mylist.getByRole('button', { name: 'V6', exact: true }).click();
  const v6 = recountReplay(auctions, 'v6');
  await expect(mylist).toContainText(`비교한 공고 ${items(v6.compared)}`);
  await expect(mylist.getByRole('status')).toContainText(`낙찰 ${items(v6.won)},`);
  await expect(page).toHaveURL(/v=v6/);
  await expect(
    mylist.getByRole('heading', { name: `낙찰됐을 공고 ${items(v6.won)}` })
  ).toBeVisible();
});

test('그림을 주소로 바로 열어도 그림이 뒤늦게 커져 아래를 밀지 않는다', async ({ page }) => {
  await page.addInitScript(() => {
    const seen = { shift: 0 };
    Object.assign(window, { seen });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries())
        seen.shift += (entry as PerformanceEntry & { value: number }).value;
    }).observe({ type: 'layout-shift', buffered: true });
  });
  await openResults(page, { search: '?open=mylist&s=dots' });
  await expect(tile(page, 'mylist').getByRole('listitem').getByRole('link').first()).toBeVisible();
  expect(
    await page.evaluate(() => (window as unknown as { seen: { shift: number } }).seen.shift)
  ).toBeLessThan(0.01);
});

test('옮겨 가는 중에 되돌려도 점이 처음 자리로 돌아오고 화면이 밀리지 않는다', async ({ page }) => {
  // 그림 아래의 공고 목록까지 한 화면에 드는 창이라야 목록의 이동도 잡힌다.
  await page.setViewportSize({ width: 1920, height: 945 });
  await openResults(page, { search: '?open=mylist&s=dots' });
  const mylist = tile(page, 'mylist');
  const canvas = mylist.locator('[data-slot="value-field"] canvas');
  await expect(canvas).toBeVisible();
  await expect(mylist.getByRole('listitem').getByRole('link').first()).toBeVisible();
  const before = await canvas.evaluate(picture);
  await page.evaluate(() => {
    const seen = { shift: 0 };
    Object.assign(window, { seen });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries())
        seen.shift += (entry as PerformanceEntry & { value: number }).value;
    }).observe({ type: 'layout-shift', buffered: false });
  });
  await mylist.getByRole('button', { name: 'eatbid 추천 K2', exact: true }).click();
  await expect.poll(async () => await canvas.evaluate(picture)).not.toBe(before);
  await mylist.getByRole('button', { name: '내가 넣은 값', exact: true }).click();
  await expect.poll(async () => await canvas.evaluate(picture)).toBe(before);
  expect(
    await page.evaluate(() => (window as unknown as { seen: { shift: number } }).seen.shift)
  ).toBe(0);
});
