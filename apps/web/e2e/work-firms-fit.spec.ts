/**
 * @module 책임: 펼친 `사업장별 eatbid 추천`(PDR-0053 결정 4, #1557)이 창 크기마다 겹치거나 잘리지 않는지, 스크롤한 뒤에도 무엇을 보고 있는지 알 수 있는지를 실제
 * 브라우저에서 확인한다. 값과 오가는 길은 `work-firms.spec.ts`가 본다.
 */
import { expect, test, type Page } from '@playwright/test';

import { settled } from './support/home/home-page';
import { hydrated } from './support/hydrated';
import {
  items,
  openWork,
  RECENT,
  RECENT_AREAS,
  RECENT_KINDS,
  recount,
  tile,
  tileToggle
} from './support/work/work-page';

const value = (page: Page) => tile(page, 'value');
const sheet = (page: Page) => value(page).locator('[data-slot="tile-sheet-scroll"]');
const firmHeads = (page: Page) =>
  value(page).getByRole('table').getByRole('columnheader').getByRole('button');
const list = (page: Page) => value(page).locator('[data-slot="firm-list"]');
const firmRows = (page: Page) => list(page).locator('[data-slot="firm-row"]');
const side = (page: Page) => value(page).getByRole('list', { name: '사업장', exact: true });

test.describe('노트북 창', () => {
  test.use({ viewport: { width: 1366, height: 633 } });

  test('사업장 목록에서 표로 돌아오면 보던 자리가 그대로이고, 거름을 바꿨으면 맨 위부터 보인다', async ({
    page
  }) => {
    await openWork(page, { account: '14', search: '?open=value' });
    const last = firmHeads(page).last();
    await hydrated(last);
    // 표는 내리는 만큼 이어 그린다. 처음 그린 줄보다 깊은 자리까지 내린다.
    const down = () =>
      sheet(page).evaluate((node) => {
        node.scrollTo(node.scrollWidth, 2000);
        return node.scrollTop;
      });
    expect(await down()).toBeLessThan(2000);
    await expect.poll(down, { intervals: [50] }).toBe(2000);
    await last.click();
    await expect(list(page)).toBeVisible();
    await page.goBack();
    await expect(firmHeads(page).last()).toBeFocused();
    await expect(firmHeads(page).last()).toBeInViewport({ ratio: 1 });
    expect(await sheet(page).evaluate((node) => node.scrollTop)).toBe(2000);

    await firmHeads(page).last().click();
    await value(page).locator('[data-chip]').nth(1).click();
    await expect(value(page)).toContainText(`마감 전 ${items(recount(RECENT_AREAS).length)}`);
    await settled(page);
    // 뒤로 가기는 거름까지 앞의 것으로 되돌린다. Esc는 바꾼 거름으로 표에 선다.
    await page.keyboard.press('Escape');
    await expect(firmHeads(page).last()).toBeVisible();
    await expect(value(page)).toContainText(`마감 전 ${items(recount(RECENT_AREAS).length)}`);
    expect(await sheet(page).evaluate((node) => node.scrollTop)).toBe(0);
  });

  test('끝까지 내린 뒤 거름을 바꾸면 표를 처음부터 다시 나눠 그린다', async ({ page }) => {
    await openWork(page, { account: '14', search: '?open=value' });
    const lines = value(page).getByRole('table').locator('a[href^="/auctions/"]');
    await hydrated(firmHeads(page).first());
    const first = await lines.count();
    await expect
      .poll(
        async () => {
          await lines.last().scrollIntoViewIfNeeded();
          return lines.count();
        },
        { intervals: [50] }
      )
      .toBe(recount(RECENT).length);
    await firmHeads(page).first().click();
    await value(page).locator('[data-chip]').nth(1).click();
    await expect(value(page)).toContainText(`마감 전 ${items(recount(RECENT_AREAS).length)}`);
    await settled(page);
    await page.keyboard.press('Escape');
    await expect(lines.first()).toBeVisible();
    await settled(page);
    expect(await lines.count()).toBeLessThanOrEqual(first);
  });

  test('목록에서 사업장을 바꾸고 표로 돌아오면 바꾼 사업장의 머리가 보인다', async ({ page }) => {
    await openWork(page, { account: '14', search: '?open=value' });
    await hydrated(firmHeads(page).first());
    await expect(firmHeads(page).last()).not.toBeInViewport({ ratio: 1 });
    await firmHeads(page).first().click();
    await side(page).getByRole('button').last().click();
    await settled(page);
    await page.keyboard.press('Escape');
    await expect(firmHeads(page).last()).toBeFocused();
    await expect(firmHeads(page).last()).toBeInViewport({ ratio: 1 });
  });

  test('표를 내려도 마감 시각이 머리 아래에 남는다', async ({ page }) => {
    await openWork(page, { search: '?open=value' });
    const title = value(page).getByRole('rowheader').filter({ hasText: '뒤' }).first();
    await expect(title).toBeVisible();
    await sheet(page).evaluate((node) => node.scrollTo(0, 400));
    await expect(title).toBeInViewport({ ratio: 1 });
    const head = (await firmHeads(page).first().boundingBox())!;
    const box = (await title.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(head.y + head.height);
  });

  test('글쇠로 위로 올라가도 초점이 붙박인 날짜 줄에 가리지 않는다', async ({ page }) => {
    await openWork(page, { search: '?open=value&only=301' });
    const start = firmRows(page).nth(20).locator('[data-slot="school-link"]');
    await hydrated(start);
    await start.focus();
    for (let step = 0; step < 30; step += 1) {
      await page.keyboard.press('Shift+Tab');
      const hidden = await page.evaluate(() => {
        const focused = document.activeElement!;
        const { left, top, width } = focused.getBoundingClientRect();
        const front = document.elementFromPoint(left + width / 2, top + 1);
        return focused.contains(front) ? null : focused.textContent;
      });
      expect(hidden).toBeNull();
    }
  });

  test('전체 공고로 넓혀도 사업장 줄이 밀리지 않는다', async ({ page }) => {
    await openWork(page, { search: '?open=value&only=301' });
    await settled(page);
    const before = await side(page).getByRole('button').first().boundingBox();
    await value(page)
      .getByRole('button', { name: /^전체 [\d,]+건 보기$/ })
      .click();
    await expect(value(page).getByText('마감이 빠른 100건 기준', { exact: true })).toBeVisible();
    await expect(value(page)).toContainText(`마감 전 ${items(recount({}).length)}`);
    expect(await side(page).getByRole('button').first().boundingBox()).toEqual(before);
  });
});

for (const [width, height] of [
  [390, 844],
  [360, 740],
  [820, 1100]
] as const)
  test(`${width}×${height} 창에서 목록을 내려도 사업장 이름과 마감 날이 남고 닫기가 줄의 단추를 덮지 않는다`, async ({
    page
  }) => {
    await page.setViewportSize({ width, height });
    await openWork(page, { search: '?open=value&only=301' });
    const title = value(page).locator('[data-slot="tile-sheet"] h3');
    const back = value(page).getByRole('button', { name: '표로 돌아가기' });
    await expect(back).toBeInViewport({ ratio: 1 });
    const close = (await tileToggle(page, 'value').boundingBox())!;
    const beside = (await back.boundingBox())!;
    expect(beside.x + beside.width).toBeLessThanOrEqual(close.x);
    for (const top of [1200, 1263, 1311, 1374, 2400]) {
      await value(page)
        .locator('[data-slot="tile-body"]')
        .evaluate((node, y) => node.scrollTo(0, y), top);
      await expect(title).toBeInViewport({ ratio: 1 });
      const days = value(page).locator('[data-slot="notice-day"]');
      expect(
        await days.evaluateAll((all) =>
          all.some((day) => {
            const box = day.getBoundingClientRect();
            return box.top >= 0 && box.top < 60;
          })
        )
      ).toBe(true);
      // 닫기의 자리마다 바로 아래에 무엇이 있는지 본다. 줄의 단추가 비치면 닫으려다 복사한다.
      const under = await tileToggle(page, 'value').evaluate((button) => {
        const box = button.getBoundingClientRect();
        const points = [0.1, 0.5, 0.9].flatMap((x) =>
          [0.1, 0.5, 0.9].map((y) => [box.left + box.width * x, box.top + box.height * y] as const)
        );
        return points.flatMap(([x, y]) => {
          const behind = document.elementsFromPoint(x, y).find((node) => !button.contains(node));
          return behind?.closest('[data-slot="firm-row"]') ? [behind.textContent] : [];
        });
      });
      expect(under, `${top}px 내린 자리`).toEqual([]);
    }
  });

test.describe('옆으로 미는 표', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('오른쪽 끝의 사업장을 보며 내려도 공고를 이어 그리고 다음 쪽을 읽는다', async ({ page }) => {
    await openWork(page, { search: '?area=all&open=value' });
    const lines = value(page).getByRole('table').locator('a[href^="/auctions/"]');
    await hydrated(firmHeads(page).first());
    const down = () =>
      sheet(page).evaluate((node) => {
        node.scrollTo(node.scrollWidth, node.scrollHeight);
        return node.querySelectorAll('tbody a[href^="/auctions/"]').length;
      });
    // 한 쪽은 100건이다.
    await expect
      .poll(down, { intervals: [100], timeout: 30_000 })
      .toBe(recount(RECENT_KINDS).length);
    expect(await sheet(page).evaluate((node) => node.scrollLeft)).toBeGreaterThan(400);
  });
});

for (const [width, height] of [
  [640, 360],
  [667, 375],
  [740, 360],
  [844, 390],
  [1180, 750],
  [1366, 633]
] as const)
  test(`${width}×${height} 창에서 사업장마다의 이름과 수가 잘리지 않는다`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openWork(page, { account: '14', search: '?open=value&only=301' });
    await expect(side(page).getByRole('button').last()).toContainText(/추천 \d+건넣음 \d+건/);
    const cut = await side(page)
      .getByRole('button')
      .evaluateAll((all) =>
        all.flatMap((button) => {
          const inside = button.getBoundingClientRect();
          const isCut = [...button.querySelectorAll(':scope > span:not([data-slot])')].some(
            (count) => count.getBoundingClientRect().right > inside.right
          );
          const name = button.querySelector('b')!;
          // 여섯 글자가 넘는 이름은 줄이고 전체 이름을 `title`에 둔다.
          const isShort = name.scrollWidth > name.clientWidth && name.textContent!.length <= 5;
          return isCut || isShort ? [button.textContent] : [];
        })
      );
    expect(cut).toEqual([]);
  });

for (const [width, height] of [
  [1180, 750],
  [820, 1100],
  [390, 844],
  [360, 740]
] as const)
  test(`${width}×${height} 창의 사업장별 목록에서도 금액과 복사가 겹치지 않고 모두 보인다`, async ({
    page
  }) => {
    await page.setViewportSize({ width, height });
    await openWork(page, { search: '?open=value&only=301' });
    const wrong = await firmRows(page).evaluateAll((all) =>
      all.slice(0, 40).flatMap((row) => {
        const box = (slot: string) =>
          row.querySelector(`[data-slot="${slot}"]`)?.getBoundingClientRect();
        const [money, copy, percent] = ['firm-row-money', 'firm-row-copy', 'firm-row-value'].map(
          box
        );
        if (money === undefined || copy === undefined || percent === undefined) return [];
        const isApart =
          money.right <= copy.left + 0.5 ||
          money.bottom <= copy.top + 0.5 ||
          copy.bottom <= money.top + 0.5;
        const isInside = copy.right <= row.getBoundingClientRect().right + 0.5;
        return isApart && isInside && percent.width > 0 ? [] : [row.textContent];
      })
    );
    expect(wrong).toEqual([]);
  });
