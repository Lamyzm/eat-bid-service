/**
 * @module 책임: 공고 상세의 돌아가기 꺾쇠(#983)가 앱 안에서 온 사람은 보던 주소 조건과 스크롤 그대로 돌려보내고, 바깥에서 상세로 바로
 * 들어온 사람은 넣을 공고로 보내는지 검사한다. 상세에서 칸을 여럿 펼친 뒤에도, 새 탭으로 연 상세에서도 온 화면으로 가는지 본다(#1405).
 */
import { expect, test, type Locator, type Page } from '@playwright/test';

import { pickedCell, toggle } from './support/auction-board/board-page';
import { homeReady, openHome, pickBusiness, signInHome } from './support/home/home-page';
import { hydrated } from './support/hydrated';
import { FIXTURE_SCHOOL_ID } from './support/organization-ledger-fixture';
import { openResults, resultsReady } from './support/result-board/page';
import { OWNER_SESSION_COOKIE_PREFIX, signedInStorageState } from './support/session-fixture';
import { card, openWork, rows as workRows, workReady } from './support/work/work-page';

test.use({
  storageState: signedInStorageState('127.0.0.1', `${OWNER_SESSION_COOKIE_PREFIX}2`),
  // 적은 줄로도 문서가 세로로 밀려야 스크롤이 남는지 볼 수 있다.
  viewport: { width: 1366, height: 360 }
});

/** 개찰 전 공고와 그 학교다(`auction-board` 표본). */
const UPCOMING_AUCTION_ID = '9302';
const UPCOMING_SCHOOL = '가온중학교';

// dev 서버는 처음 여는 화면을 그때 컴파일한다. 줄을 누른 뒤에 컴파일하면 느린 러너에서 주소가 5초 안에 바뀌지 않아(#1352) 먼저 한 번 연다.
test.beforeAll(async ({ request }) => {
  await expect(await request.get(`/auctions/${UPCOMING_AUCTION_ID}`)).toBeOK();
});

const chevron = (page: Page) => page.getByRole('link', { name: '돌아가기', exact: true });
const scrollTop = (page: Page) => page.evaluate(() => Math.round(window.scrollY));

/** 서버가 그린 링크는 붙기 전에도 눌려 `/work`로 간다. 판정을 검사하려면 React가 붙은 뒤에 눌러야 한다. */
async function clickChevron(page: Page) {
  await hydrated(chevron(page));
  await chevron(page).click();
}

/** 홈의 이번 달 낙찰 표에서 첫 공고를 펴고, 그 안의 공고 링크를 돌려준다. */
async function openedNoticeLink(page: Page): Promise<Locator> {
  const line = page.locator('[data-expanded] [data-slot="tile-sheet"]').getByRole('listitem');
  const press = line.locator('button[aria-expanded]').first();
  await hydrated(press);
  await press.click();
  await expect(press).toHaveAttribute('aria-expanded', 'true');
  return line.getByRole('link', { name: /공고 보기$/ }).first();
}

/** 누를 줄을 화면 위쪽에 맞춰 스크롤한 채로 상세에 갔다가 꺾쇠로 돌아온다. */
async function roundTrip(page: Page, link: Locator) {
  const from = page.url();
  await link.evaluate((node) => {
    window.scrollTo(0, node.getBoundingClientRect().top + window.scrollY - 180);
  });
  // 누르기 직전의 자동 스크롤까지 담으려고 누름 순간의 값을 잰다.
  await page.evaluate(() => {
    document.addEventListener(
      'click',
      () => sessionStorage.setItem('scroll-at-leave', String(Math.round(window.scrollY))),
      { capture: true, once: true }
    );
  });
  await link.click();
  await expect(page).toHaveURL(/\/auctions\/\d+/);
  const before = Number(await page.evaluate(() => sessionStorage.getItem('scroll-at-leave')));
  expect(before).toBeGreaterThan(0);
  await clickChevron(page);
  await expect(page).toHaveURL(from);
  await expect
    .poll(async () => Math.abs((await scrollTop(page)) - before), { timeout: 10_000 })
    .toBeLessThanOrEqual(2);
}

test('결과의 넣은 공고에서 칩을 걸고 들어간 상세의 꺾쇠는 칸이 펼쳐지고 칩이 남은 결과로 돌아온다', async ({
  page
}) => {
  await page.goto('/results?open=mylist&f=below-floor');
  const list = page.locator('#main-content [data-tile="mylist"]');
  const rows = list.locator('[data-row-pick]');
  await rows.nth(1).click();
  const picked = await rows.nth(1).getAttribute('data-row-pick');
  const count = await rows.count();
  const link = list
    .getByRole('region', { name: '고른 공고' })
    .locator(`a[href="/auctions/${picked}"]`, { hasText: '공고 상세 보기' });
  // 고른 공고의 카드가 그 공고로 바뀐 뒤에 누른다.
  await expect(link).toBeVisible();
  await link.click();
  // 느린 러너에서는 dev 서버가 상세를 만드는 동안 주소가 늦게 바뀌므로 이동만 오래 기다린다.
  await expect(page).toHaveURL(/\/auctions\/\d+/, { timeout: 60_000 });
  await clickChevron(page);
  await expect(page).toHaveURL(/open=mylist/);
  await expect(page).toHaveURL(/f=below-floor/);
  await expect(rows).toHaveCount(count);
});

test.describe('결과에서 사업장을 고르고 연 공고', () => {
  test.use({ viewport: { width: 1366, height: 768 } });

  test('고른 둘째 사업장으로 열리고, 꺾쇠로 돌아오면 사업장과 달과 찾기 글자가 그대로다', async ({
    page
  }) => {
    await openResults(page, { search: '?m=2026-11&open=mylist' });
    await pickBusiness(page, /들꽃축산/);
    await expect(page).toHaveURL(/biz=302/);
    const list = page.locator('#main-content [data-tile="mylist"]');
    const search = list.getByRole('searchbox', { name: '학교 이름으로 찾기' });
    await search.fill('중학교');
    await expect(page).toHaveURL(/q=/);
    await resultsReady(page);
    const from = page.url();
    const count = await list.locator('[data-row-pick]').count();
    expect(count).toBeGreaterThan(0);

    const link = list.locator('tbody a[href^="/auctions/"]').first();
    await expect(link).toHaveAttribute('href', /\?biz=302$/);
    await link.click();
    await expect(page).toHaveURL(/\/auctions\/\d+\?biz=302/, { timeout: 60_000 });
    await expect(pickedCell(page)).toContainText('들꽃축산');

    await clickChevron(page);
    await expect(page).toHaveURL(from);
    await expect(search).toHaveValue('중학교');
    await expect(list.locator('[data-row-pick]')).toHaveCount(count);
    await expect(page.getByRole('button', { name: /사업장 고르기/ })).toContainText('들꽃축산');
  });

  test('카드의 공고 상세 보기도 고른 사업장으로 연다', async ({ page }) => {
    await openResults(page, { search: '?open=mylist&biz=302' });
    const card = page
      .locator('#main-content [data-tile="mylist"]')
      .getByRole('region', { name: '고른 공고' });
    await card.getByRole('link', { name: '공고 상세 보기' }).click();
    await expect(page).toHaveURL(/\/auctions\/\d+\?biz=302/, { timeout: 60_000 });
    await expect(pickedCell(page)).toContainText('들꽃축산');
  });

  test('내 사업장이 아닌 번호로 열면 주소에 사업장이 없을 때와 같은 사업장이 선다', async ({
    page
  }) => {
    await signInHome(page, '10');
    await page.goto('/auctions/9301');
    const first = (await pickedCell(page).textContent())!;
    await page.goto('/auctions/9301?biz=999');
    await expect(pickedCell(page)).toHaveText(first);
  });
});

test.describe('홈에서 사업장을 고르고 연 공고', () => {
  test.use({ viewport: { width: 1366, height: 768 } });

  test('고른 둘째 사업장으로 열리고, 꺾쇠로 돌아오면 고른 사업장과 펼친 칸이 그대로다', async ({
    page
  }) => {
    await openHome(page, { search: '?open=results' });
    await pickBusiness(page, /들꽃축산/);
    await expect(page).toHaveURL(/biz=302/);
    await homeReady(page);
    const from = page.url();

    const link = await openedNoticeLink(page);
    await expect(link).toHaveAttribute('href', /\?biz=302$/);
    await link.click();
    await expect(page).toHaveURL(/\/auctions\/\d+\?biz=302/, { timeout: 60_000 });
    await expect(pickedCell(page)).toContainText('들꽃축산');

    await clickChevron(page);
    await expect(page).toHaveURL(from);
    await expect(page.getByRole('button', { name: /사업장 고르기/ })).toContainText('들꽃축산');
  });

  test('넣지 않은 공고가 섞인 전국 소식에서도 고른 사업장으로 열린다', async ({ page }) => {
    await openHome(page, { search: '?open=national&biz=302' });
    const link = page.locator('[data-slot="feed-row"] a[href^="/auctions/"]').first();
    await expect(link).toHaveAttribute('href', /\?biz=302$/);
    await link.click();
    await expect(page).toHaveURL(/\/auctions\/\d+\?biz=302/, { timeout: 60_000 });
    await expect(pickedCell(page)).toContainText('들꽃축산');
  });

  for (const tile of ['clock', 'missed'] as const)
    test(`${tile} 칸을 펼친 표의 공고 링크는 모두 고른 사업장을 넘긴다`, async ({ page }) => {
      await openHome(page, { search: `?open=${tile}&biz=302` });
      const links = page.locator('[data-expanded] a[href^="/auctions/"]');
      await expect(links.first()).toBeVisible();
      const hrefs = await links.evaluateAll((all) => all.map((node) => node.getAttribute('href')));
      expect(hrefs.filter((href) => !href?.endsWith('?biz=302'))).toEqual([]);
    });
});

test.describe('사업장 셋 계정', () => {
  test.use({ storageState: signedInStorageState('127.0.0.1', `${OWNER_SESSION_COOKIE_PREFIX}3`) });

  test('학교 상세에서 들어간 상세의 꺾쇠는 조건과 스크롤이 남은 학교 상세로 돌아온다', async ({
    page
  }) => {
    await page.goto(`/organizations/${FIXTURE_SCHOOL_ID}`);
    const record = page.locator('[data-slot="school-record"]');
    await record.getByRole('button', { name: /사업장/ }).click();
    await page.getByRole('radio', { name: /솔향유통/ }).click();
    await expect(page).toHaveURL(/firm=21/);
    await page.keyboard.press('Escape');
    const table = page.locator('[data-slot="school-table"]');
    await expect(table.locator('thead')).toContainText('솔향유통');
    await roundTrip(page, table.locator('tbody a[href^="/auctions/"]').last());
    await expect(table.locator('thead')).toContainText('솔향유통');
  });
});

test('바깥에서 상세로 바로 들어온 사람의 꺾쇠는 넣을 공고로 간다', async ({ page }) => {
  // 직전 기록이 다른 origin인 상태를 만든다. 기록 수만 세는 판정이면 여기서 앱 밖으로 나간다.
  await page.goto('data:text/html,<title>outside</title>');
  await page.goto(`/auctions/${UPCOMING_AUCTION_ID}`);
  await expect(page.getByRole('heading', { name: UPCOMING_SCHOOL, level: 1 })).toBeVisible();
  await clickChevron(page);
  // dev 서버는 넣을 공고를 이 누름에서 처음 컴파일할 수 있어 이동만 오래 기다린다.
  await expect(page).toHaveURL(/\/work$/, { timeout: 60_000 });
});

/** 화면마다 공고 링크 하나를 보이게 하고 돌려준다. */
const ENTRANCES = [
  {
    name: '홈',
    path: /\/home$/,
    enter: async (page: Page) => {
      await openHome(page, { account: '10-quiet', search: '?open=results' });
      return await openedNoticeLink(page);
    }
  },
  {
    name: '결과',
    path: /\/results$/,
    enter: async (page: Page) => {
      await signInHome(page, '10');
      await page.goto('/results?open=mylist');
      const link = page.locator('#main-content [data-tile="mylist"] a[href^="/auctions/"]').first();
      await hydrated(link);
      return link;
    }
  },
  {
    name: '넣을 공고',
    path: /\/work$/,
    enter: async (page: Page) => {
      await openWork(page, { account: '3' });
      // 맨 위 공고는 시험 도중 마감 시각이 지나 상세를 받지 못할 수 있어, 늦게 마감되는 줄을 고른다.
      await workRows(page).locator('[data-notice]').nth(40).click();
      await workReady(page);
      return card(page).locator('a[href^="/auctions/"]').first();
    }
  }
] as const;

/**
 * 상세의 칸 둘을 차례로 펼친다. 처음 펼칠 때만 방문 기록이 하나 늘고, 다른 칸으로 바꾸면 그 기록의 주소만 바뀐다. 앞 화면도 숨은 채 문서에 남아 있어 상세에만 있는 칸으로 집는다. 새 탭은 화면을 처음부터 받으므로
 * React가 붙기까지 오래 기다린다.
 */
async function openTwoTiles(page: Page) {
  await expect(page).toHaveURL(/\/auctions\/\d+/);
  for (const id of ['past', 'region'] as const) {
    await hydrated(toggle(page, id), { timeout: 30_000 });
    await toggle(page, id).click();
    await expect(page).toHaveURL(new RegExp(`open=${id}`));
  }
}

test.describe('들어온 화면으로 돌아가기', () => {
  test.use({ viewport: { width: 1366, height: 768 } });

  for (const { name, path, enter } of ENTRANCES) {
    test(`${name} 화면에서 들어간 상세에서 칸을 여럿 펼친 뒤 꺾쇠를 한 번 누르면 보던 주소로 돌아온다`, async ({
      page
    }) => {
      const link = await enter(page);
      const from = page.url();
      await link.click();
      await openTwoTiles(page);
      await clickChevron(page);
      await expect(page).toHaveURL(from);
    });

    test(`${name} 화면에서 새 탭으로 연 상세의 꺾쇠는 ${name} 화면으로 간다`, async ({ page }) => {
      const link = await enter(page);
      const [opened] = await Promise.all([
        page.context().waitForEvent('page'),
        link.click({ modifiers: ['ControlOrMeta'] })
      ]);
      // 뒤에 있는 탭은 브라우저가 느리게 돌려 React가 늦게 붙는다.
      await opened.bringToFront();
      await openTwoTiles(opened);
      await clickChevron(opened);
      // dev 서버는 이 화면을 여기서 처음 컴파일할 수 있어 이동만 오래 기다린다.
      await expect(opened).toHaveURL((url) => path.test(url.pathname), { timeout: 60_000 });
    });
  }
});
