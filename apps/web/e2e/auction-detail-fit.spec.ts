/**
 * @module 책임: 공고 상세(`/auctions/[auctionId]`, #1181·#1183)를 실제 창 크기 열한 가지에서 열어, 접힌 판과 펼친 칸 다섯에 가로 넘침, 글자 겹침, 잘린 글, 12px보다
 * 작은 글자가 없는지 잰다. 펼친 칸의 누를 수 있는 것이 모두 손 모양 커서인지, 가만히 둔 칸이 다시 그려지지 않는지도 본다(#1405). 사업장이 열 곳인 계정이 기본이다.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';

import {
  DETAIL_TILES,
  type DetailTileId,
  NOTICE,
  openNotice,
  opened,
  pressTile,
  tile,
  toggle,
  toTop
} from './support/auction-board/board-page';
import { settled } from './support/home/home-page';
import { expectWindowFit, WINDOW_SIZES } from './support/window-fit';

/** 손 모양이 아닌 커서로 남은 누를 것이다. 이름을 함께 돌려줘 어느 것인지 보인다. */
const plainCursorsIn = (area: Locator) =>
  area
    .locator('button, select, a, [role="radio"], [role="switch"], [role="checkbox"]')
    .evaluateAll((all) =>
      all
        .filter((element) => !element.matches(':disabled, [aria-disabled="true"], [data-disabled]'))
        .map((element) => [
          getComputedStyle(element).cursor,
          element.getAttribute('aria-label') ?? element.textContent?.trim()
        ])
        .filter(([cursor]) => cursor !== 'pointer')
    );
const plainCursors = (page: Page, id: DetailTileId) => plainCursorsIn(tile(page, id));

test('펼친 칸 다섯에서 누를 수 있는 것은 모두 손 모양 커서다', async ({ page }) => {
  await openNotice(page, NOTICE.opened);
  let popups = 0;
  for (const id of DETAIL_TILES) {
    await pressTile(page, id);
    await opened(page, id);
    expect(await plainCursors(page, id), id).toEqual([]);
    // 고르는 판은 칸 밖에 뜨고 열어야 문서에 생긴다.
    const pickers = tile(page, id).locator('button[aria-haspopup="dialog"]');
    for (const picker of await pickers.all()) {
      await picker.click();
      const popup = page.locator('[data-slot="popover-content"]');
      await expect(popup).toBeVisible();
      expect(await plainCursorsIn(popup), `${id}의 고르는 판`).toEqual([]);
      popups += 1;
      await page.keyboard.press('Escape');
      await expect(popup).toHaveCount(0);
    }
    await page.keyboard.press('Escape');
    await settled(page);
  }
  expect(popups).toBeGreaterThan(0);
});

test('지역 칸의 지역·품목·기간을 고르는 판에서도 누를 수 있는 것은 모두 손 모양 커서다', async ({
  page
}) => {
  await openNotice(page, NOTICE.opened);
  await toggle(page, 'region').click();
  await opened(page, 'region');
  const area = tile(page, 'region');
  const panel = area.locator('[data-slot="region-panel"]');
  // 이 판들은 칸 안에서 조건 목록과 자리를 바꾼다. 같은 조건의 단추가 좁은 화면용으로도 있어 보이는 것을 누른다.
  for (const key of ['area', 'items', 'period']) {
    await area.locator(`[data-condition="${key}"]`).filter({ visible: true }).click();
    await expect(panel).toBeVisible();
    // 달 고르기는 기간 판에만 있다. 이것이 없으면 아래 검사가 브라우저 기본 고르기 칸을 보지 않은 것이다.
    if (key === 'period') await expect(panel.locator('select')).toBeVisible();
    expect(await plainCursorsIn(panel), `${key} 고르는 판`).toEqual([]);
    await panel.getByRole('button', { name: /고르기 끝내고 돌아가기$/ }).click();
    await expect(panel).toHaveCount(0);
  }
});

test('달마다의 지역 낙찰률을 펼쳐 두면 아무것도 누르지 않는 동안 화면이 다시 그려지지 않는다', async ({
  page
}) => {
  await openNotice(page, NOTICE.opened);
  await toggle(page, 'region').click();
  await opened(page, 'region');
  await page.getByRole('radio', { name: '월 평균선' }).click();
  await expect(page.getByRole('table', { name: '월별 낙찰률과 낙찰 건수' })).toBeVisible();
  await settled(page);
  // 끝 달의 손잡이가 밖으로 나가면 자료 판에 가로 스크롤 막대가 생긴다.
  expect(
    await tile(page, 'region')
      .locator('[data-slot="tile-sheet-scroll"]')
      .evaluate((sheet) => sheet.scrollWidth - sheet.clientWidth)
  ).toBe(0);
  const changes = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        let count = 0;
        const watch = new MutationObserver((records) => (count += records.length));
        watch.observe(document.querySelector('[data-tile="region"]')!, {
          subtree: true,
          childList: true,
          attributes: true,
          characterData: true
        });
        setTimeout(() => resolve(count), 1000);
      })
  );
  expect(changes).toBe(0);
});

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
      await pressTile(page, id);
      await opened(page, id);
      await toTop(page);
      await expectWindowFit(page, `${where} · ${id}`);
      await page.keyboard.press('Escape');
      await settled(page);
    }
  }
});

test('추천과 방식 셋이 모두 따로 서는 계정도 창 열한 가지에서 접힌 판과 값이 서는 칸 셋이 창에 맞는다', async ({
  page
}) => {
  test.setTimeout(240_000);
  await openNotice(page, NOTICE.opened, { account: '10-mixed' });
  for (const size of WINDOW_SIZES) {
    const where = `${size.width}×${size.height}`;
    await page.setViewportSize(size);
    await settled(page);
    await expectWindowFit(page, `${where} · 접힘`);
    for (const id of ['roster', 'past', 'rec'] as const) {
      await pressTile(page, id);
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
  ['명단 나오기 전', NOTICE.waiting]
] as const)
  test(`${name} 공고는 창 열한 가지에서 접힌 판과 펼친 첫 칸이 창에 맞는다`, async ({ page }) => {
    test.setTimeout(180_000);
    await openNotice(page, notice);
    for (const size of WINDOW_SIZES) {
      const where = `${size.width}×${size.height}`;
      await page.setViewportSize(size);
      await settled(page);
      await expectWindowFit(page, `${where} · 접힘`);
      await pressTile(page, 'roster');
      await opened(page, 'roster');
      await toTop(page);
      await expectWindowFit(page, `${where} · 첫 칸`);
      await page.keyboard.press('Escape');
      await settled(page);
    }
  });

for (const [name, notice] of [
  ['유찰', NOTICE.failed],
  ['업체 1곳', NOTICE.oneBidder]
] as const)
  test(`${name} 공고는 펼칠 것이 없어 단추를 두지 않고, 창 열한 가지에서 접힌 판이 창에 맞는다`, async ({
    page
  }) => {
    test.setTimeout(120_000);
    await openNotice(page, notice);
    await expect(toggle(page, 'roster')).toHaveCount(0);
    for (const size of WINDOW_SIZES) {
      await page.setViewportSize(size);
      await settled(page);
      await expectWindowFit(page, `${size.width}×${size.height} · ${name}`);
    }
  });

/** 글이 막대에 덮이면 글끼리는 겹치지 않아 `expectWindowFit`이 지나친다. 기준 글이 차지한 네모와 막대 그림의 네모를 직접 견준다. 낮은 칸에서는 막대가 글의 오른쪽에 선다. */
const coveredCaption = (page: Page) =>
  tile(page, 'rec').evaluate((board) => {
    const bars = board.querySelector('[data-slot="year-pairs"]');
    const caption = board.querySelector('[data-slot="tile-caption"]');
    if (bars === null || caption === null) return '칸에 막대나 기준 글이 없다';
    const words = document.createRange();
    words.selectNodeContents(caption);
    const text = words.getBoundingClientRect();
    const figure = bars.getBoundingClientRect();
    const down = text.bottom - figure.top;
    const across = text.right - figure.left;
    return down > 0 && across > 0
      ? `기준 글이 막대에 아래로 ${down.toFixed(1)}px, 옆으로 ${across.toFixed(1)}px 덮인다`
      : null;
  });

test('높이 700 안팎의 창에서도 최근 1년의 막대가 그 위의 기준 글을 덮지 않는다', async ({
  page
}) => {
  for (const [notice, account] of [
    [NOTICE.opened, '10'],
    [NOTICE.upcoming, '10-yet'],
    [NOTICE.waiting, '10']
  ] as const) {
    await page.setViewportSize({ width: 1366, height: 700 });
    await openNotice(page, notice, { account });
    for (const height of [700, 690, 720, 760]) {
      await page.setViewportSize({ width: 1366, height });
      await settled(page);
      const where = `1366×${height} · ${notice}`;
      expect(await coveredCaption(page), where).toBeNull();
      await expectWindowFit(page, where);
    }
  }
});

test('낮은 노트북 창에서도 최근 1년의 막대가 남고, 달을 짚어 기준 글이 길어져도 막대가 움직이지 않는다', async ({
  page
}) => {
  await openNotice(page, NOTICE.upcoming);
  const bars = tile(page, 'rec').locator('[data-slot="year-pairs"]');
  // 마우스를 올리면 칸이 떠오른다. 칸 안에서의 자리만 견준다.
  const place = () =>
    bars.evaluate((figure) => {
      const board = figure.closest('[data-slot="tile-body"]')!.getBoundingClientRect();
      const { left, top, width, height } = figure.getBoundingClientRect();
      return [left - board.left, top - board.top, width, height].map(Math.round);
    });
  for (const [width, height] of [
    [1366, 768],
    [1366, 633],
    [1280, 585]
  ] as const) {
    const where = `${width}×${height}`;
    await page.setViewportSize({ width, height });
    await page.mouse.move(0, 0);
    await settled(page);
    const before = await place();
    expect(before[3], `${where} 막대 그림의 높이`).toBeGreaterThan(50);
    await bars.locator('[data-slot="year-month"]').nth(9).hover();
    await expect(tile(page, 'rec').locator('[data-slot="tile-caption"]')).toContainText(
      /월, 비교한/
    );
    await settled(page);
    expect(await place(), `${where} 달을 짚은 뒤`).toEqual(before);
    expect(await coveredCaption(page), where).toBeNull();
  }
});

/** 사업장 칸에서 값 옆의 말(`넣음`·`하한 아래`)이 잘린 칸이다. */
const cutMarks = (page: Page) =>
  tile(page, 'roster')
    .locator('[data-slot="cell-value"] *')
    .evaluateAll((parts) =>
      parts
        .filter((part) => part.clientWidth > 1 && part.scrollWidth > part.clientWidth + 1)
        .map((part) => part.closest('[data-slot="business-cell"]')?.textContent)
    );

test('좁은 창에서도 사업장 열 곳의 값 옆에 선 말이 잘리지 않는다', async ({ page }) => {
  for (const [notice, width, height] of [
    [NOTICE.opened, 1280, 800],
    [NOTICE.upcoming, 1200, 768]
  ] as const) {
    await page.setViewportSize({ width, height });
    await openNotice(page, notice);
    await settled(page);
    expect(await cutMarks(page), `${width}×${height} · ${notice}`).toEqual([]);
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
