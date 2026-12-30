/**
 * @module 책임: 결과 펼침판(`/results`, #1180)을 실제 브라우저에서 열어, 여섯 칸의 숫자가 원천 줄과 맞는지와 여닫기·기간과 사업장 고르기·칸 안에서 하는 일·빈
 * 상황과 실패를 확인한다. 창 열한 가지의 넘침은 `result-windows.spec.ts`가 본다. 숫자는 가짜 응답을 만든 함수가 아니라 따로 적은 규칙(`support/result-board/recount.ts`)으로 다시 센다.
 */
import {
  myResultAuctionsV1Operations,
  myValueMethodWinsV1Operations
} from '@eatbid/contracts/api/v1/me';
import { expect, test, type Page } from '@playwright/test';

import { documentHeight, pickBusiness, settled } from './support/home/home-page';
import { exactly, grouped, items, sourceOf } from './support/home/recount';
import {
  openResults,
  pressResultTile,
  RESULT_TILES,
  resultsReady,
  tile,
  toggleOf
} from './support/result-board/page';
import { inSpan, recountReplay, recountSpan, topWinner } from './support/result-board/recount';
import { collectConsoleErrors } from './support/screen-checks';

const MONTH = '2026-12';

test.use({ viewport: { width: 1366, height: 633 } });

const numberOf = (page: Page, id: (typeof RESULT_TILES)[number]['id']) =>
  tile(page, id).locator('[data-slot="tile-number"]').first();

test.describe('화면 숫자', () => {
  test('사업장 10곳 계정의 여섯 칸 숫자가 원천 줄에서 다시 센 값과 같다', async ({ page }) => {
    // 셸의 provider 세션 hook이 읽는 경로를 fixture 서버가 재현하지 않아 404가 콘솔 오류로 남는다. 로그인하지 않은 답(null)을 준다.
    await page.route('**/api/auth/get-session', (route) => route.fulfill({ json: null }));
    const errors = collectConsoleErrors(page);
    const auctions = inSpan(sourceOf(10), MONTH);
    await openResults(page);
    const month = recountSpan(auctions);
    await expect(numberOf(page, 'wins')).toHaveText(items(month.won));
    await expect(tile(page, 'wins')).toContainText(exactly(month.above));
    await expect(tile(page, 'wins')).toContainText(exactly(month.below));
    await expect(numberOf(page, 'near')).toHaveText(items(month.near));
    const replay = recountReplay(auctions, 'selected');
    await expect(numberOf(page, 'model')).toHaveText(items(replay.won));
    await expect(tile(page, 'taker')).toContainText(exactly(items(topWinner(auctions).count)));
    errors.expectNone();
  });

  test('방식을 바꾸면 그 방식으로 센 낙찰과 결과가 달라진 공고 수가 원천과 같다', async ({
    page
  }) => {
    const auctions = inSpan(sourceOf(10), MONTH);
    await openResults(page, { search: '?open=model' });
    const model = tile(page, 'model');
    // 이 달은 모든 사업장이 K2를 골라 K2 단추가 따로 서지 않는다(#1406).
    for (const [name, method] of [
      ['eatbid 추천 K2', 'selected'],
      ['B0', 'b0'],
      ['V6', 'v6']
    ] as const) {
      // 단추 이름은 방식 이름 뒤에 한 줄 설명이 붙는다.
      await model.getByRole('button', { name: new RegExp(`^${name}`, 'u') }).click();
      const counted = recountReplay(auctions, method);
      await expect(numberOf(page, 'model')).toHaveText(items(counted.won));
      await expect(model.getByRole('heading', { level: 3 }).last()).toContainText(
        exactly(items(counted.replayOnly + counted.mineOnly))
      );
      await expect(model).toContainText(
        `eatbid 값이 있는 ${grouped(counted.compared)}건을 비교했어요`
      );
    }
    await expect(page).toHaveURL(/v=v6/);
  });
});

test.describe('여닫기', () => {
  test('칸마다 펼치면 주소에 남고 문서 높이가 그대로이며 Esc로 닫으면 초점이 누른 단추로 돌아온다', async ({
    page
  }) => {
    await openResults(page);
    const height = await documentHeight(page);
    for (const { id, name } of RESULT_TILES) {
      const toggle = toggleOf(page, id);
      await expect(toggle).toHaveAccessibleName(name);
      await toggle.focus();
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(new RegExp(`open=${id}`));
      await resultsReady(page);
      expect(await documentHeight(page), id).toBe(height);
      await page.keyboard.press('Escape');
      await expect(page).not.toHaveURL(/open=/);
      await expect(toggle).toBeFocused();
      await settled(page);
      expect(await documentHeight(page), id).toBe(height);
    }
  });

  test('뒤로 가기로 닫히고 앞으로 가면 다시 펼쳐지며, 주소로 열면 펼친 채 선다', async ({
    page
  }) => {
    await openResults(page);
    await toggleOf(page, 'model').click();
    await expect(page).toHaveURL(/open=model/);
    await page.goBack();
    await expect(toggleOf(page, 'model')).toHaveAttribute('aria-expanded', 'false');
    await page.goForward();
    await expect(toggleOf(page, 'model')).toHaveAttribute('aria-expanded', 'true');
    await page.reload();
    await resultsReady(page);
    await expect(toggleOf(page, 'model')).toHaveAttribute('aria-expanded', 'true');
  });
});

test.describe('기간과 사업장', () => {
  test('앞 달로 가면 칸이 함께 바뀌고 주소에 남으며 문서 높이는 그대로다', async ({ page }) => {
    await openResults(page);
    const height = await documentHeight(page);
    await page.getByRole('button', { name: '이전 달' }).click();
    await expect(page).toHaveURL(/m=2026-11/);
    await expect(toggleOf(page, 'wins')).toHaveAccessibleName('11월 낙찰');
    const auctions = inSpan(sourceOf(10), '2026-11');
    await expect(numberOf(page, 'wins')).toHaveText(items(recountSpan(auctions).won));
    await expect(numberOf(page, 'near')).toHaveText(items(recountSpan(auctions).near));
    await expect(numberOf(page, 'model')).toHaveText(
      items(recountReplay(auctions, 'selected').won)
    );
    await expect(numberOf(page, 'mylist')).toHaveText(items(auctions.length));
    expect(await documentHeight(page)).toBe(height);

    await page.getByRole('button', { name: '연', exact: true }).click();
    await expect(page).toHaveURL(/m=2026(&|$)/);
    await page.getByRole('button', { name: '전체', exact: true }).click();
    await expect(page).toHaveURL(/m=all/);
    await resultsReady(page);
    expect(await documentHeight(page)).toBe(height);
  });

  test('사업장 하나를 고르면 그 사업장이 넣은 공고만 센다', async ({ page }) => {
    await openResults(page);
    const before = await numberOf(page, 'mylist').textContent();
    await pickBusiness(page, /해오름푸드/);
    await expect(page).toHaveURL(/biz=301/);
    await expect(numberOf(page, 'mylist')).not.toHaveText(before!);
    const mine = inSpan(sourceOf(10), MONTH).filter(({ bids }) =>
      bids.some(({ businessId }) => businessId === '301')
    );
    const counted = mine.filter(({ stage }) => stage !== 'before-opening').length;
    await expect(numberOf(page, 'mylist')).toHaveText(items(counted));
  });

  test('사업장이 하나면 사업장 고르기가 없다', async ({ page }) => {
    await openResults(page, { account: '1' });
    await expect(page.getByRole('button', { name: /사업장 고르기/ })).toHaveCount(0);
  });
});

test.describe('펼친 칸 안에서 하는 일', () => {
  test('넣은 공고는 칩과 학교 이름으로 걸러지고, 공고를 고르면 그 공고의 값이 카드에 선다', async ({
    page
  }) => {
    const auctions = inSpan(sourceOf(10), MONTH);
    await openResults(page, { search: '?open=mylist' });
    const list = tile(page, 'mylist');
    const chips = list.getByRole('group', { name: '결과' });
    await chips.getByRole('button', { name: /^낙찰/ }).click();
    await expect(page).toHaveURL(/f=won/);
    const rows = list.locator('[data-row-pick]');
    // 줄은 끝이 가까워질 때 이어 붙는다. 끝까지 내려 센 뒤 처음으로 돌아온다.
    await expect
      .poll(async () => {
        // 새 답이 표를 바꾸는 사이에 떨어져 나간 줄이어도 실패하지 않게 줄이 스스로 내리게 한다.
        await rows.last().evaluate((row) => row.scrollIntoView());
        return rows.count();
      })
      .toBe(recountSpan(auctions).won);
    await rows.nth(1).click();
    await expect(rows.nth(1)).toHaveAttribute('aria-pressed', 'true');
    const picked = await rows.nth(1).getAttribute('data-row-pick');
    await expect(list.getByRole('link', { name: '공고 상세 보기' })).toHaveAttribute(
      'href',
      `/auctions/${picked}`
    );
    // 고른 줄에서 화살표로 다음 공고에 간다.
    await page.keyboard.press('ArrowDown');
    await expect(rows.nth(2)).toHaveAttribute('aria-pressed', 'true');
    await list.getByRole('searchbox', { name: '학교 이름으로 찾기' }).fill('없는학교이름');
    await expect(list.getByText('이 조건에 맞는 공고가 없어요.')).toBeVisible();
  });

  test('목록의 학교 이름은 옆 카드를 바꾸지 않고 바로 공고 상세로 가며, 돌아오면 고른 공고와 거름이 그대로다', async ({
    page
  }) => {
    await openResults(page, { search: '?open=mylist&f=won' });
    const list = tile(page, 'mylist');
    const rows = list.locator('[data-row-pick]');
    const names = list.locator('tbody a[href^="/auctions/"]');
    // 줄의 이름 아닌 자리를 누르면 고르기만 한다.
    await rows.nth(2).click({ position: { x: 5, y: 5 } });
    await expect(rows.nth(2)).toHaveAttribute('aria-pressed', 'true');
    await expect(page).toHaveURL(/open=mylist/);
    const other = await rows.nth(1).getAttribute('data-row-pick');
    await names.nth(1).hover();
    await expect(names.nth(1)).toHaveCSS('text-decoration-line', 'underline');
    await names.nth(1).click();
    await expect(page).toHaveURL(new RegExp(`/auctions/${other}$`), { timeout: 60_000 });
    await page.goBack();
    await expect(page).toHaveURL(/f=won/);
    await expect(rows.nth(2)).toHaveAttribute('aria-pressed', 'true');
  });

  test('자판으로도 공고 고르기와 공고 상세로 가기를 따로 한다', async ({ page }) => {
    await openResults(page, { search: '?open=mylist' });
    const list = tile(page, 'mylist');
    const rows = list.locator('[data-row-pick]');
    const names = list.locator('tbody a[href^="/auctions/"]');
    await rows.first().focus();
    await page.keyboard.press('ArrowDown');
    await expect(rows.nth(1)).toBeFocused();
    await expect(rows.nth(1)).toHaveCSS('outline-style', 'solid');
    await expect(rows.nth(1)).toHaveAttribute('aria-pressed', 'true');
    // 고른 줄의 단추 다음은 그 줄의 학교 이름이다. 다른 줄의 이름은 Tab 길에 없다.
    await page.keyboard.press('Tab');
    await expect(names.nth(1)).toBeFocused();
    await expect(names.first()).toHaveAttribute('tabindex', '-1');
    // 이름에 초점이 있어도 화살표로 옆 공고로 간다.
    await page.keyboard.press('ArrowUp');
    await expect(rows.first()).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Tab');
    const picked = await rows.nth(1).getAttribute('data-row-pick');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(new RegExp(`/auctions/${picked}$`), { timeout: 60_000 });
  });

  test('휴대폰에서 학교 이름은 손가락으로 누를 만큼 높고 옆 카드의 값이 단추에 가리지 않는다', async ({
    page
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openResults(page, { search: '?open=mylist' });
    const list = tile(page, 'mylist');
    const name = await list.locator('tbody a[href^="/auctions/"]').first().boundingBox();
    expect(name!.height).toBeGreaterThanOrEqual(44);
    const hidden = await list
      .getByRole('region', { name: '고른 공고' })
      .evaluate((card) =>
        Math.max(...[...card.children].map((part) => part.scrollHeight - part.clientHeight))
      );
    expect(hidden).toBe(0);
  });

  for (const size of [
    { width: 1366, height: 768 },
    { width: 1280, height: 720 }
  ])
    test(`목록의 학교 이름은 여덟 글자까지 잘리지 않는다 (${size.width}px)`, async ({ page }) => {
      await page.setViewportSize(size);
      await openResults(page, { search: '?open=mylist' });
      // 지어낸 자료의 이름은 여섯 글자까지라 첫 줄의 이름을 여덟 글자로 바꿔 잰다.
      const cut = await tile(page, 'mylist')
        .locator('tbody a[href^="/auctions/"] span')
        .first()
        .evaluate((name) => {
          name.textContent = '가온나래고등학교';
          return name.scrollWidth - name.clientWidth;
        });
      expect(cut).toBe(0);
    });

  for (const size of [
    { width: 1366, height: 768 },
    { width: 390, height: 844 }
  ])
    test(`목록의 학교 이름 옆에 화살표가 보이고, 학교를 찾아도 첫 줄의 자리가 그대로다 (${size.width}px)`, async ({
      page
    }) => {
      const school = '가온중학교';
      const found = inSpan(sourceOf(10), MONTH).filter(
        (auction) => auction.school === school && auction.stage !== 'before-opening'
      );
      await page.setViewportSize(size);
      await openResults(page, { search: '?open=mylist' });
      const list = tile(page, 'mylist');
      await expect(list.locator('tbody a[href^="/auctions/"] svg').first()).toBeVisible();
      const top = async () => (await list.locator('[data-row-pick]').first().boundingBox())!.y;
      const before = await top();
      await list.getByRole('searchbox', { name: '학교 이름으로 찾기' }).fill(school);
      // 찾은 수가 선 뒤에 잰다. 그 전에 재면 찾기 전 목록의 자리를 두 번 재게 된다.
      await expect(
        list.getByRole('group', { name: '결과' }).getByRole('button', { name: /^전체/ })
      ).toHaveText(`전체${grouped(found.length)}`);
      expect(await top()).toBe(before);
    });

  for (const size of [
    { width: 1366, height: 633 },
    { width: 2560, height: 1303 },
    { width: 1024, height: 700 },
    { width: 390, height: 664 }
  ])
    test(`찾기 칸은 누르면 넓어지고 글이 있으면 넓은 채로 남으며 다른 것은 움직이지 않는다 (${size.width}px)`, async ({
      page
    }) => {
      await page.setViewportSize(size);
      // 한 해를 고른 때의 제목이 가장 길다.
      await openResults(page, { search: '?open=mylist&m=2026' });
      const list = tile(page, 'mylist');
      const search = list.getByRole('searchbox', { name: '학교 이름으로 찾기' });
      const widthOf = async () => Math.round((await search.boundingBox())!.width);
      const rest = () =>
        list.evaluate((element) =>
          [
            ...element.querySelectorAll(
              '[data-slot="wide-head"] button, [data-slot="wide-bar"], [data-slot="tile-sheet-scroll"], [data-row-pick]'
            )
          ].map((one) => {
            const { x, y, width, height } = one.getBoundingClientRect();
            return [x, y, width, height].map(Math.round).join(',');
          })
        );
      const narrow = await widthOf();
      const before = await rest();
      await search.click();
      // 빈자리가 있는 창에서는 이름을 열두 자 넘게 적을 만큼 넓어진다. 태블릿과 휴대폰에서는 처음부터 남는 폭을 다 쓴다. 제목의 글꼴에 따라 몇 px 달라 여유를 둔다.
      await expect.poll(widthOf).toBeGreaterThanOrEqual(size.width === 1024 ? 150 : 195);
      if (size.width > 1024) expect(narrow).toBeLessThan(200);
      // 넓어지는 동안의 폭이 아니라 다 넓어진 폭을 잰다.
      let last = -1;
      await expect
        .poll(async () => {
          const previous = last;
          last = await widthOf();
          return last === previous;
        })
        .toBe(true);
      const wide = last;
      expect(await rest()).toEqual(before);
      // 넓어진 칸이 제목을 덮지 않고 판 안에 다 보인다.
      const title = await list
        .locator('[data-slot="wide-head"] h3')
        .first()
        .evaluate((h3) => {
          const range = document.createRange();
          range.selectNodeContents(h3);
          const { right, bottom } = range.getBoundingClientRect();
          return { right, bottom };
        });
      const box = (await search.boundingBox())!;
      expect(box.x >= title.right + 8 || box.y > title.bottom).toBe(true);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(size.width);
      await search.blur();
      await expect.poll(widthOf).toBe(narrow);
      expect(await rest()).toEqual(before);
      await search.fill('초');
      await search.blur();
      await expect.poll(widthOf).toBe(wide);
    });

  test('목록을 끝까지 내리면 받은 줄이 붙고, 이어서 다음 쪽의 줄이 붙는다', async ({ page }) => {
    await openResults(page, { search: '?open=mylist' });
    const list = tile(page, 'mylist').locator('[data-slot="tile-sheet-scroll"]');
    const rowsAfterScroll = async () => {
      await list.evaluate((node) => node.scrollTo({ top: node.scrollHeight, behavior: 'instant' }));
      return list.locator('[data-row-pick]').count();
    };
    // 한 쪽은 50줄이다.
    await expect.poll(rowsAfterScroll).toBeGreaterThan(50);
  });

  test('점 그림을 누르면 공고가 골라지고 화살표로 옆 공고로 간다', async ({ page }) => {
    await openResults(page, { search: '?open=near' });
    const near = tile(page, 'near');
    const field = near.locator('[data-slot="near-field"]');
    const box = (await field.boundingBox())!;
    await field.click({ position: { x: box.width / 3, y: box.height / 3 } });
    const slider = near.getByRole('slider');
    const at = Number(await slider.inputValue());
    await page.keyboard.press('ArrowRight');
    await expect(slider).toHaveValue(String(at + 1));
    await near.getByRole('button', { name: '가까운 순' }).click();
    await expect(near.getByRole('button', { name: '가까운 순' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  test('순위에서 업체를 고르면 그 업체가 낙찰받은 내 공고가 선다', async ({ page }) => {
    await openResults(page, { search: '?open=taker' });
    const taker = tile(page, 'taker');
    const second = taker.getByRole('list').getByRole('button').nth(1);
    await second.click();
    await expect(second).toHaveAttribute('aria-pressed', 'true');
    await expect(taker.getByRole('table')).toBeVisible();
  });

  test('월별 낙찰은 연도별로 바꿔 볼 수 있고 고른 달의 리포트로 이어진다', async ({ page }) => {
    await openResults(page, { search: '?open=trend&m=2026-11' });
    const trend = tile(page, 'trend');
    await expect(trend.getByRole('link', { name: /11월 리포트/ })).toBeVisible();
    await trend.getByRole('button', { name: '연도별' }).click();
    await expect(trend.getByRole('heading', { name: /연도별 낙찰/ })).toBeVisible();
    await expect(trend.getByRole('link', { name: /리포트/ })).toHaveCount(0);
  });
});

test.describe('빈 상황과 실패', () => {
  test('등록한 사업장이 없으면 사업장 추가로 이어 준다', async ({ page }) => {
    await openResults(page, { account: '0' });
    await expect(page.getByRole('link', { name: '사업장 추가' })).toHaveAttribute(
      'href',
      '/account'
    );
  });

  test('넣은 공고가 없는 계정은 넣을 공고로 이어 준다', async ({ page }) => {
    await openResults(page, { account: '10-zero' });
    await expect(
      page.getByRole('heading', { name: '넣은 공고가 개찰되면 여기에 모여요' })
    ).toBeVisible();
    await expect(page.getByRole('link', { name: '넣을 공고 보기' })).toHaveAttribute(
      'href',
      /^\/work/
    );
  });

  test('기간 집계만 끊기면 그 숫자를 쓰는 칸만 실패를 말하고 나머지 칸은 선다', async ({
    page
  }) => {
    await openResults(page, { account: '10-down' });
    await expect(tile(page, 'wins').getByRole('button', { name: /다시/ })).toBeVisible();
    await expect(tile(page, 'taker').locator('[data-failed]')).toHaveCount(0);
  });

  test('사업장 표의 eatbid 열만 읽지 못하면 값이 없는 것과 다르게 말하고 그 자리에서 다시 읽는다', async ({
    page
  }) => {
    const path = `**${myValueMethodWinsV1Operations.getMyValueMethodWins.openApiPath}?*`;
    await openResults(page);
    await page.route(path, (route) => route.fulfill({ status: 503, json: {} }));
    await toggleOf(page, 'wins').click();
    const wins = tile(page, 'wins');
    await expect(wins.getByText('사업장별 eatbid 값 결과를 불러오지 못했어요')).toBeVisible({
      timeout: 20_000
    });
    await expect(wins.getByText('불러오지 못함').first()).toBeVisible();
    await page.unroute(path);
    await wins.getByRole('button', { name: '다시 시도' }).click();
    await expect(wins.getByText('불러오지 못함')).toHaveCount(0);
  });

  test('목록을 읽지 못하면 그 자리에서 다시 읽을 수 있다', async ({ page }) => {
    await openResults(page);
    const path = `**${myResultAuctionsV1Operations.listMyResultAuctions.openApiPath}?*`;
    await page.route(path, (route) => route.fulfill({ status: 503, json: {} }));
    await pressResultTile(page, 'mylist');
    await tile(page, 'mylist')
      .getByRole('button', { name: /^낙찰/ })
      .click();
    const retry = tile(page, 'mylist').getByRole('button', { name: /다시/ });
    await expect(retry).toBeVisible({ timeout: 15_000 });
    await page.unroute(path);
    await retry.click();
    await expect(tile(page, 'mylist').locator('[data-row-pick]').first()).toBeVisible();
  });

  test('다음 쪽을 읽지 못하면 받은 줄을 둔 채 말하고, 자판으로 다시 읽으면 줄이 늘고 초점은 단추에 남는다', async ({
    page
  }) => {
    let cut = true;
    await page.route(
      `**${myResultAuctionsV1Operations.listMyResultAuctions.openApiPath}?*cursor=*`,
      (route) => (cut ? route.fulfill({ status: 503, json: {} }) : route.fallback())
    );
    await openResults(page, { search: '?open=mylist&p=all' });
    const mylist = tile(page, 'mylist');
    const list = mylist.locator('[data-slot="tile-sheet-scroll"]');
    const rows = list.locator('[data-row-pick]');
    const toEnd = () =>
      list.evaluate((node) => node.scrollTo({ top: node.scrollHeight, behavior: 'instant' }));
    const more = list.getByRole('button', { name: /^(다시 시도|더 보기)$/ });
    await expect(async () => {
      await toEnd();
      await expect(more).toHaveText('다시 시도', { timeout: 500 });
    }).toPass({ timeout: 20_000 });
    await expect(list.getByRole('alert')).toHaveText('공고를 더 불러오지 못했어요');
    const read = await rows.count();
    expect(read).toBeGreaterThan(0);

    cut = false;
    await more.focus();
    await page.keyboard.press('Enter');
    await expect(list.getByRole('alert')).toHaveCount(0);
    await expect.poll(() => rows.count()).toBeGreaterThan(read);
    await expect(more).toBeFocused();
  });
});

test('옛 주소 /today는 결과로 영구 이동한다', async ({ page }) => {
  await page.goto('/today');
  await expect(page).toHaveURL(/\/results$/);
});
