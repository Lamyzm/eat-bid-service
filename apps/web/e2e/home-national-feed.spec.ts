/**
 * @module 책임: `전국 현황판`(#1182)의 섞인 목록을 실제 브라우저에서 확인한다 — 묶음의 차례와 한 줄의 글, 더 보기, 공고에 다녀온 뒤의 자리, 새 소식이 들어올 때
 * 보던 줄이 밀리지 않는지, 수집 build가 바뀔 때의 다시 읽기.
 */
import type { IntakeRegionsV1Response } from '@eatbid/contracts/api/v1/intake';
import { expect, test, type Locator, type Page } from '@playwright/test';

import { lookAgain, resultsArrive, stopRewriting } from './support/home/home-intake';
import {
  documentHeight,
  homeReady,
  openHome,
  settled,
  sheet,
  tileBoxes,
  toggle,
  watchShifts
} from './support/home/home-page';
import {
  board,
  countsOf,
  groups,
  items,
  listedCount,
  listScroll,
  listTitle,
  newsButton,
  numberIn,
  regionOf,
  rows,
  sidoMap,
  watchIntakeReads
} from './support/home/national-board';
import { HOME_TODAY } from './support/home/source';
import type { PickedRegion } from './support/national/regions';
import { USUAL_THROUGH } from './support/national/scene';
import { NOTICE_SOURCE, RESULT_SOURCE, type NoticeSource } from './support/national/source';
import { fetchRoute } from './support/fetch-route';

const OPEN = '?open=national';

test.afterEach(stopRewriting);

const shownRows = (group: Locator) =>
  group.locator('[data-slot="feed-row"]').filter({ visible: true });
const rowOf = (page: Page, { auctionAttemptId }: { readonly auctionAttemptId: string }) =>
  sheet(page)
    .locator('[data-slot="feed-row"]')
    .filter({ has: page.locator(`a[href*="/auctions/${auctionAttemptId}"]`) });
const more = (scope: Page | Locator) => scope.getByRole('button', { name: /더 보기$/ });
/** 원천에서 가장 늦게 들어온 새 공고 묶음이다. */
const latestNotices = NOTICE_SOURCE.filter(
  ({ arrivedAt }) => arrivedAt === NOTICE_SOURCE[0]!.arrivedAt
);
/** 원천의 묶음 수다. 같은 시각에 들어온 새 공고와 결과는 다른 묶음이다. */
const SOURCE_GROUPS = [NOTICE_SOURCE, RESULT_SOURCE].reduce(
  (sum, source) => sum + new Set(source.map(({ arrivedAt }) => arrivedAt)).size,
  0
);
/** 다 그린 목록의 묶음 수다. 목록은 앞의 몇 묶음부터 이어 붙이고, 그동안 `aria-busy`로 알린다. */
async function groupCount(page: Page): Promise<number> {
  await expect(sheet(page).locator('[data-live-region][aria-busy=false]')).toBeAttached();
  return groups(page).count();
}
/** 이어 받기를 볼 때 첫 답에 남길 시각의 수다. 노트북 창보다 길다. */
const FIRST_PAGE = 8;
/** 오늘 들어온 소식이 없어 어제의 목록을 보이는 계정이다. */
const PAST_LIST = '3-off-holiday';
const pastDay = (page: Page) => sheet(page).getByRole('heading', { name: '12월 22일 화요일' });

/** 지난 날의 목록을 주다가, 돌려준 함수를 부른 뒤부터는 오늘 첫 소식(새 공고 한 묶음)이 들어온 답을 준다. */
async function serveTodayOnceTurned(page: Page): Promise<() => void> {
  let isTurned = false;
  await page.route('**/api/v1/intake/status*', async (route) => {
    const response = await fetchRoute(route);
    const status = await response.json();
    if (isTurned) {
      status.visible.openAuctionBuildId = '7002';
      status.visible.roundSummaryBuildId = '7003';
    }
    await route.fulfill({ response, json: status });
  });
  await page.route('**/api/v1/intake/feed*', async (route) => {
    const response = await fetchRoute(route);
    const feed = await response.json();
    if (isTurned) {
      const first = feed.groups.find(
        (group: { readonly kind: string }) => group.kind === 'notices'
      );
      feed.listedDay = HOME_TODAY;
      feed.meta.lineage.notices.buildId = '7002';
      feed.meta.lineage.results.buildId = '7003';
      feed.groups =
        first === undefined
          ? []
          : [{ ...first, arrivedAt: '2026-12-23T02:20:00Z', count: first.rows.length }];
      feed.before = null;
    }
    await route.fulfill({ response, json: feed });
  });
  return () => {
    isTurned = true;
  };
}
/** 그 시도의 목록을 묻는 주소인가다. 물음의 차례에 기대지 않는다. */
const isFeedOf =
  ({ sido }: PickedRegion) =>
  ({ pathname, searchParams }: URL) =>
    pathname.endsWith('/intake/feed') && searchParams.get('sido') === sido;
const startsWithSchool = ({ title, organization }: NoticeSource) =>
  title!.startsWith(organization!.label!);
/** 뒤늦게 들어온 소식을 다른 시험과 나누지 않는 계정이다. */
const ownAccount = () => `3-usual-${crypto.randomUUID().slice(0, 8)}`;

test.use({ viewport: { width: 1366, height: 633 } });

test.describe('목록', () => {
  test('묶음은 늦게 들어온 것부터 서고, 같은 시각이면 새 공고 다음에 결과가 선다', async ({
    page
  }) => {
    await openHome(page, { search: OPEN });
    await expect(groups(page)).toHaveCount(SOURCE_GROUPS);
    const heads = await groups(page).getByRole('heading').allTextContents();
    const instants = [...NOTICE_SOURCE, ...RESULT_SOURCE].map(({ arrivedAt }) => arrivedAt);
    const latest = [...new Set(instants)].toSorted().toReversed();
    const expected = latest.flatMap((arrivedAt) =>
      (
        [
          ['새 공고', NOTICE_SOURCE],
          ['결과', RESULT_SOURCE]
        ] as const
      ).flatMap(([name, source]) => {
        const count = source.filter((row) => row.arrivedAt === arrivedAt).length;
        const at = new Date(Date.parse(arrivedAt) + 9 * 3_600_000).toISOString().slice(11, 16);
        return count === 0 ? [] : [`${at} ${name} ${items(count)}`];
      })
    );
    expect(heads).toEqual(expected);
  });

  test('결과 한 건은 학교·낙찰률·지역·품목·참여 업체 수·낙찰 업체를, 새 공고 한 건은 기초금액과 마감을 원천대로 보인다', async ({
    page
  }) => {
    await openHome(page, { search: OPEN });
    const notice = latestNotices.find(({ itemLabel }) => itemLabel !== null)!;
    await more(groups(page).first()).click();
    for (const text of [
      notice.organization!.label!,
      `${Number(notice.baseAmount!.amount).toLocaleString('ko-KR')}원`,
      `${notice.region.sido!.label} ${notice.region.sigungu!.label}`,
      notice.itemLabel!.replaceAll(' , ', ', '),
      /\d{1,2}일 \d{2}:\d{2} 마감/
    ])
      await expect(rowOf(page, notice)).toContainText(text);

    await newsButton(page, '결과').click();
    const result = RESULT_SOURCE[0]!;
    await expect(rows(page).first()).toContainText(result.organization!.label!);
    for (const text of [
      `${result.awardedBidRate!.value.slice(0, -1)}%`,
      `${result.region.sido!.label} ${result.region.sigungu!.label}`,
      `${result.listCount}곳 참여`,
      result.winner!.label!.replace('주식회사 ', '')
    ])
      await expect(rowOf(page, result)).toContainText(text);

    const openedYesterday = RESULT_SOURCE.find(({ openedAt }) => openedAt! < HOME_TODAY)!;
    await expect(rowOf(page, openedYesterday)).toContainText('12월 22일 개찰');
    await expect(rowOf(page, result)).not.toContainText(/일 개찰/);
  });

  test('품목이 없는 공고는 둘째 줄에 공고 제목을 보이고, 제목 앞의 학교 이름은 뺀다', async ({
    page
  }) => {
    await openHome(page, { search: OPEN });
    await more(groups(page).first()).click();
    const untold = latestNotices.filter(({ itemLabel }) => itemLabel === null);
    expect(untold.some(startsWithSchool)).toBe(true);
    expect(untold.some((row) => !startsWithSchool(row))).toBe(true);
    for (const row of untold) {
      const title = row.title!.replace(row.organization!.label!, '').trim();
      await expect(rowOf(page, row).getByText(title, { exact: true })).toBeVisible();
    }
    await expect(sheet(page)).not.toContainText('품목 미표시');
  });

  test('묶음마다 앞의 몇 건만 보이고, 더 보기를 누르면 나머지가 모두 펴지며 초점이 새로 보인 첫 줄로 간다', async ({
    page
  }) => {
    for (const [height, first] of [
      [945, 6],
      [633, 4]
    ] as const) {
      await page.setViewportSize({ width: height === 945 ? 1920 : 1366, height });
      await openHome(page, { search: OPEN });
      const group = groups(page).first();
      await expect(shownRows(group)).toHaveCount(first);
      const button = more(group);
      await expect(button).toHaveAccessibleName(
        `새 공고 ${items(latestNotices.length - first)} 더 보기`
      );
      await button.press('Enter');
      await expect(shownRows(group)).toHaveCount(latestNotices.length);
      await expect(button).toHaveCount(0);
      await expect(shownRows(group).nth(first).getByRole('link').first()).toBeFocused();
    }
  });

  test('목록 끝에 닿기 전에는 더 이른 소식을 받지 않고, 끝까지 내리면 이어 받는다', async ({
    page
  }) => {
    const asked: string[] = [];
    let firstEnd = '';
    await page.route('**/api/v1/intake/feed*', async (route) => {
      const before = new URL(route.request().url()).searchParams.get('before');
      if (before !== null) {
        asked.push(before);
        return route.continue();
      }
      const response = await fetchRoute(route);
      const feed = await response.json();
      const instants = feed.groups.map(
        ({ arrivedAt }: { readonly arrivedAt: string }) => arrivedAt
      );
      firstEnd = [...new Set<string>(instants)][FIRST_PAGE - 1]!;
      feed.groups = feed.groups.filter(
        ({ arrivedAt }: { readonly arrivedAt: string }) => arrivedAt >= firstEnd
      );
      feed.before = firstEnd;
      await route.fulfill({ response, json: feed });
    });
    await openHome(page, { search: OPEN });
    const earlier = sheet(page).getByRole('button', { name: '이전 소식 더 보기' });
    await expect(earlier).toBeAttached();
    expect(await groupCount(page)).toBeLessThan(SOURCE_GROUPS);
    await settled(page);
    expect(asked).toEqual([]);

    await listScroll(page).evaluate((node) => node.scrollTo({ top: node.scrollHeight }));
    await expect(groups(page)).toHaveCount(SOURCE_GROUPS);
    await expect(earlier).toHaveCount(0);
    expect(asked).toEqual([firstEnd]);
  });

  test('공고에 다녀오면 고른 소식과 지역, 펴 둔 묶음, 보던 자리가 그대로다', async ({ page }) => {
    await openHome(page, { search: OPEN });
    await newsButton(page, '결과').click();
    await sidoMap(page)
      .getByRole('button', { name: /^경기 / })
      .press('Enter');
    await expect(listTitle(page)).toHaveText('경기 전체');
    await expect.poll(() => listedCount(page)).toBe(countsOf(regionOf('경기')).results);
    // 나머지 줄은 누른 뒤에 받는다. 다 보이기 전에 자리를 재면 뒤늦게 끼어든 줄이 고른 줄을 밀어낸다.
    const button = more(sheet(page)).first();
    const left = numberIn(await button.innerText());
    const opened = (await rows(page).count()) + left;
    await button.click();
    await expect(rows(page)).toHaveCount(opened);
    const row = rows(page).nth(9);
    await row.scrollIntoViewIfNeeded();
    const before = await listScroll(page).evaluate((node) => node.scrollTop);
    const count = await rows(page).count();
    expect(before).toBeGreaterThan(0);
    await row.getByRole('link').first().click();
    // 개발 서버는 공고 상세를 처음 열 때 화면을 짓느라 몇 초 걸린다.
    await page.waitForURL(/\/auctions\//, { timeout: 30_000 });
    await page.goBack();
    await homeReady(page);
    await expect(listTitle(page)).toHaveText('경기 전체');
    await expect(newsButton(page, '결과')).toHaveAttribute('aria-pressed', 'true');
    await expect(rows(page)).toHaveCount(count);
    expect(await listScroll(page).evaluate((node) => node.scrollTop)).toBe(before);
  });
});

for (const [width, height, low] of [
  [1366, 633, 32],
  [390, 664, 44]
] as const)
  test(`${width}×${height}에서 목록의 링크마다 누를 높이가 ${low}px 이상이다`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openHome(page, { search: OPEN });
    expect(await groupCount(page)).toBe(SOURCE_GROUPS);
    const short = await sheet(page)
      .getByRole('link')
      .evaluateAll(
        (links, low) =>
          links.flatMap((link) => {
            link.scrollIntoView({ block: 'center' });
            const { left, top, width, height } = link.getBoundingClientRect();
            // 글자 뒤에 깔린 누름 자리까지 세려고 가운데 세로줄을 1px씩 눌러 본다.
            const hits = [...Array(Math.round(height) + 40).keys()].filter((step) =>
              link.contains(document.elementFromPoint(left + width / 2, top - 20 + step))
            );
            return hits.length < low ? [`${link.textContent} ${hits.length}px`] : [];
          }),
        low
      );
    expect(short).toEqual([]);
  });

test.describe('새 소식이 들어올 때', () => {
  test('목록을 내려 읽는 중이면 건수만 바뀌고 보던 줄은 그대로이며, 단추를 누르면 새 소식이 맨 위에 보인다', async ({
    page
  }) => {
    await openHome(page, { account: ownAccount(), search: OPEN });
    await expect(rows(page).first()).toBeVisible();
    await listScroll(page).evaluate((node) => node.scrollTo({ top: 400 }));
    await settled(page);
    const seen = () =>
      listScroll(page).evaluate((node) => {
        const { top } = node.getBoundingClientRect();
        const row = [...node.querySelectorAll('[data-slot="feed-row"]')].find(
          (each) => each.getBoundingClientRect().top >= top
        )!;
        return [row.textContent, Math.round(row.getBoundingClientRect().top - top)];
      });
    const resultCount = async () =>
      numberIn(await newsButton(page, '결과').getAttribute('aria-label'));
    const [before, results] = [await seen(), await resultCount()];
    const height = await documentHeight(page);
    const boxes = await tileBoxes(page);
    const shifts = await watchShifts(page);
    await resultsArrive(page);
    const waiting = sheet(page).getByRole('button', { name: /^새로 들어온 \d+건 보기$/ });
    await expect(waiting).toBeVisible();
    await expect.poll(resultCount).toBeGreaterThan(results);
    expect(await seen()).toEqual(before);
    expect(await documentHeight(page)).toBe(height);
    expect(await tileBoxes(page)).toEqual(boxes);
    expect(await shifts()).toBe(0);

    await waiting.click();
    await expect(waiting).toHaveCount(0);
    await expect.poll(() => listScroll(page).evaluate((node) => node.scrollTop)).toBe(0);
    await expect(groups(page).first()).toHaveAccessibleName(/^11:2\d 결과 3건$/);
    expect(await documentHeight(page)).toBe(height);
  });

  test('목록 맨 위를 보고 있으면 바로 위에 들어오고, 마우스를 올려 두면 뗄 때까지 기다린다', async ({
    page
  }) => {
    await openHome(page, { account: ownAccount(), search: OPEN });
    const first = groups(page).first();
    const waiting = sheet(page).getByRole('button', { name: /^새로 들어온/ });
    await page.mouse.move(2, 2);
    const before = await groupCount(page);
    await resultsArrive(page);
    await expect(groups(page)).toHaveCount(before + 1);
    await expect(first).toHaveAccessibleName(/ 결과 3건$/);
    await expect(waiting).toHaveCount(0);
    await expect(sheet(page).getByRole('status').first()).toHaveText('새로 들어온 3건');

    await rows(page).nth(1).hover();
    await resultsArrive(page);
    await expect(waiting).toHaveText('새로 들어온 3건 보기');
    await expect(groups(page)).toHaveCount(before + 1);
    await page.mouse.move(2, 2);
    await expect(groups(page)).toHaveCount(before + 2);
    await expect(waiting).toHaveCount(0);
  });

  test('공고를 눌러 다녀온 뒤에도 목록 맨 위를 보고 있으면 새 소식이 바로 들어온다', async ({
    page
  }) => {
    await openHome(page, { account: ownAccount(), search: OPEN });
    // 마우스를 줄 위에 둔 채 떠난다.
    await rows(page).first().getByRole('link').first().click();
    await page.waitForURL(/\/auctions\//, { timeout: 30_000 });
    await page.mouse.move(2, 2);
    await page.goBack();
    await homeReady(page);
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    const before = await groupCount(page);
    await resultsArrive(page);
    await expect(groups(page)).toHaveCount(before + 1);
    await expect(sheet(page).getByRole('button', { name: /^새로 들어온/ })).toHaveCount(0);
  });

  test('펴 둔 묶음에서 공고가 빠지면 이어 받은 줄에서도 빠지고, 몇 건만 남아도 빠진 공고가 남지 않는다', async ({
    page
  }) => {
    const ids = latestNotices.map(({ auctionAttemptId }) => auctionAttemptId);
    let [build, gone] = [null as string | null, new Set<string>()];
    await page.route('**/api/v1/intake/status*', async (route) => {
      const response = await fetchRoute(route);
      const status = await response.json();
      if (build !== null) status.visible.openAuctionBuildId = build;
      await route.fulfill({ response, json: status });
    });
    await page.route('**/api/v1/intake/feed*', async (route) => {
      const response = await fetchRoute(route);
      const feed = await response.json();
      if (build !== null) feed.meta.lineage.notices.buildId = build;
      for (const group of feed.groups) {
        if (group.kind !== 'notices' || group.arrivedAt !== latestNotices[0]!.arrivedAt) continue;
        group.count -= gone.size;
        group.rows = group.rows.filter(
          (row: { readonly auctionAttemptId: string }) => !gone.has(row.auctionAttemptId)
        );
      }
      await route.fulfill({ response, json: feed });
    });
    await openHome(page, { search: OPEN });
    const group = groups(page).first();
    await more(group).click();
    await expect(shownRows(group)).toHaveCount(ids.length);

    [build, gone] = ['7002', new Set(ids.slice(-1))];
    await lookAgain(page);
    await expect(group).toHaveAccessibleName(new RegExp(`새 공고 ${items(ids.length - 1)}$`));
    await expect(shownRows(group)).toHaveCount(ids.length - 1);

    [build, gone] = ['7003', new Set(ids.slice(5))];
    await lookAgain(page);
    await expect(group).toHaveAccessibleName(/새 공고 5건$/);
    await expect(shownRows(group)).toHaveCount(5);
  });

  test('지난 날의 목록을 읽는 중에 오늘 첫 소식이 들어와도 보던 목록과 날짜가 남고, 단추를 누르면 오늘 목록을 보인다', async ({
    page
  }) => {
    const turnDay = await serveTodayOnceTurned(page);
    await openHome(page, { account: PAST_LIST, search: OPEN });
    const day = pastDay(page);
    const waiting = sheet(page).getByRole('button', { name: /^새로 들어온 \d건 보기$/ });
    await expect(day).toBeVisible();
    await listScroll(page).evaluate((node) => node.scrollTo({ top: 400 }));
    await settled(page);
    await expect(day).toBeInViewport();
    const [count, name] = [await groupCount(page), await rows(page).nth(9).textContent()];

    turnDay();
    await lookAgain(page);
    await expect(waiting).toBeVisible();
    await expect(day).toBeInViewport();
    await expect(groups(page)).toHaveCount(count);
    await expect(rows(page).nth(9)).toHaveText(name!);
    expect(await listScroll(page).evaluate((node) => node.scrollTop)).toBe(400);

    await waiting.click();
    await expect(day).toHaveCount(0);
    await expect(groups(page)).toHaveCount(1);
    await expect(waiting).toHaveCount(0);
  });

  test('지난 날의 결과를 읽는 중에 오늘 첫 소식이 새 공고이면, 보던 목록을 두고 오늘 소식을 볼 단추를 보인다', async ({
    page
  }) => {
    const turnDay = await serveTodayOnceTurned(page);
    await openHome(page, { account: PAST_LIST, search: OPEN });
    await newsButton(page, '결과').click();
    await expect(groups(page).first()).toHaveAccessibleName(/ 결과 \d+건$/);
    await listScroll(page).evaluate((node) => node.scrollTo({ top: 200 }));
    await settled(page);
    const count = await groupCount(page);

    turnDay();
    await lookAgain(page);
    const today = sheet(page).getByRole('button', { name: '오늘 소식 보기' });
    await expect(today).toBeVisible();
    await expect(pastDay(page)).toBeInViewport();
    await expect(groups(page)).toHaveCount(count);

    await today.click();
    await expect(sheet(page).getByText('들어온 결과가 아직 없어요')).toBeVisible();
    await expect(today).toHaveCount(0);
  });

  test('지난 날의 목록을 내려 읽는 동안 날짜가 묶음의 머리에 가리지 않는다', async ({ page }) => {
    await openHome(page, { account: PAST_LIST, search: OPEN });
    await expect(pastDay(page)).toBeVisible();
    // 첫 묶음의 끝이 날짜 바로 아래에 오게 내린다. 묶음의 머리는 이때 날짜 자리로 밀려 올라온다.
    await listScroll(page).evaluate((node) => {
      const end = node.querySelector('[data-slot="feed-group"]')!.getBoundingClientRect().bottom;
      node.scrollTop += end - node.getBoundingClientRect().top - 50;
    });
    await settled(page);
    const isOnTop = await pastDay(page).evaluate((node) => {
      const { left, top, height } = node.getBoundingClientRect();
      return node.contains(document.elementFromPoint(left + 40, top + height / 2));
    });
    expect(isOnTop).toBe(true);
  });

  test('수집 build가 그대로면 표지만 다시 읽고, 바뀌면 그 갈래를 쓰는 읽기만 한 번 다시 부른다', async ({
    page
  }) => {
    let noticeBuild: string | null = null;
    await page.route('**/api/v1/intake/status*', async (route) => {
      const response = await fetchRoute(route);
      const status = await response.json();
      if (noticeBuild !== null) status.visible.openAuctionBuildId = noticeBuild;
      await route.fulfill({ response, json: status });
    });
    const first = page.waitForResponse('**/api/v1/intake/status*');
    await openHome(page);
    await first;
    const reads = watchIntakeReads(page);

    await lookAgain(page);
    await settled(page);
    expect(reads.sent).toEqual(['status?include=visible-through']);

    noticeBuild = '7002';
    const regionsRead = page.waitForResponse('**/api/v1/intake/regions*');
    await lookAgain(page);
    await regionsRead;
    await settled(page);
    expect(reads.sent.slice(1).filter((read) => !read.startsWith('status'))).toEqual([
      'regions?include=collected&include=folded-sidos'
    ]);
  });

  // 결과를 수집하면 요약 build는 그대로이고 담은 수집의 시각만 나아간다(ADR 0140). 요약을 새로 만들면 build가 바뀐다.
  for (const [how, renewed] of [
    ['요약을 새로 만들면', { build: '41', through: USUAL_THROUGH }],
    ['요약은 그대로이고 새 결과를 수집하면', { build: '40', through: '2026-12-23T02:24:20Z' }]
  ] as const)
    test(`건수와 목록을 읽는 사이에 ${how} 표지를 바로 다시 읽어, 뒤처진 건수를 다시 받는다`, async ({
      page
    }) => {
      // 펼친 판에서 경남을 골라 그 목록만 새 소식을 읽은 때다. 판을 펼칠 때는 새로 붙는 칸이 표지를 다시 읽으므로 이 다시 읽기를 가려낼 수 없다. 표지와 건수는
      // 그 목록이 온 뒤에 물은 것부터 새 소식을 말한다.
      const picked = regionOf('경남');
      let isKnown = false;
      await page.route('**/api/v1/intake/status*', async (route) => {
        const isRenewed = isKnown;
        const response = await fetchRoute(route);
        const status = await response.json();
        if (isRenewed) {
          status.asOf = '2026-12-23T02:24:40Z';
          status.visible.roundSummaryBuildId = renewed.build;
          status.visible.resultsThrough = renewed.through;
        }
        await route.fulfill({ response, json: status });
      });
      await page.route('**/api/v1/intake/regions*', async (route) => {
        const isRenewed = isKnown;
        const response = await fetchRoute(route);
        const regions: IntakeRegionsV1Response = await response.json();
        const json = {
          ...regions,
          totals: { ...regions.totals, results: regions.totals.results + 5 },
          meta: {
            ...regions.meta,
            asOf: '2026-12-23T02:24:50Z',
            lineage: {
              ...regions.meta.lineage,
              results: { ...regions.meta.lineage.results, buildId: renewed.build }
            },
            collected: { ...regions.meta.collected, resultsThrough: renewed.through }
          }
        };
        await route.fulfill({ response, json: isRenewed ? json : regions });
      });
      await page.route(isFeedOf(picked), async (route) => {
        const response = await fetchRoute(route);
        const feed = await response.json();
        feed.meta.asOf = '2026-12-23T02:24:30Z';
        feed.meta.lineage.results.buildId = renewed.build;
        feed.meta.collected.resultsThrough = renewed.through;
        await route.fulfill({ response, json: feed });
        isKnown = true;
      });
      await openHome(page, { search: OPEN });
      await expect(rows(page).first()).toBeVisible();
      await settled(page);
      const reads = watchIntakeReads(page);
      await sidoMap(page)
        .getByRole('button', { name: /^경남 / })
        .press('Enter');
      await expect(newsButton(page, '결과')).toHaveAccessibleName(
        `결과 ${items(RESULT_SOURCE.length + 5)}`
      );
      await settled(page);
      const doneOf = (name: string) => reads.done.filter((read) => read.startsWith(name));
      expect(doneOf('regions')).toEqual(['regions?include=collected&include=folded-sidos']);
      expect(doneOf('feed')).toEqual([`feed?include=collected&sido=${picked.sido}`]);
      expect(doneOf('status')).toHaveLength(1);
    });

  test('지역을 빠르게 바꾸면 먼저 고른 지역의 답이 늦게 와도 마지막에 고른 지역의 목록만 남는다', async ({
    page
  }) => {
    let isAsked = false;
    let isReleased = false;
    await page.route(isFeedOf(regionOf('경기')), async (route) => {
      isAsked = true;
      await expect.poll(() => isReleased, { timeout: 20_000 }).toBe(true);
      // 조건을 바꾸면 화면이 이 요청을 끊는다. 끊긴 요청에는 답할 수 없다.
      await route.fallback().catch(() => undefined);
    });
    await openHome(page, { search: OPEN });
    for (const name of ['경기', '제주'])
      await sidoMap(page)
        .getByRole('button', { name: new RegExp(`^${name} `) })
        .press('Enter');
    const jeju = countsOf(regionOf('제주'));
    await expect(listTitle(page)).toHaveText('제주 전체');
    await expect.poll(() => listedCount(page)).toBe(jeju.notices + jeju.results);
    expect(isAsked).toBe(true);
    isReleased = true;
    await settled(page);
    await expect(listTitle(page)).toHaveText('제주 전체');
    expect(await listedCount(page)).toBe(jeju.notices + jeju.results);
    await expect(rows(page).filter({ hasNotText: /제주시|서귀포시/ })).toHaveCount(0);
  });

  test('접힌 칸은 목록을 읽지 않고 펼치면 그때 한 번 읽으며, 지역을 고르면 그 지역만 읽는다', async ({
    page
  }) => {
    const reads = watchIntakeReads(page);
    await openHome(page);
    expect(reads.sent.filter((read) => read.startsWith('feed'))).toEqual([]);
    await toggle(page, 'national').click();
    await expect(rows(page).first()).toBeVisible();
    await settled(page);
    expect(reads.done.filter((read) => read.startsWith('feed'))).toEqual([
      'feed?include=collected'
    ]);

    const { sido, sigungus = [] } = regionOf('경남', '김해시');
    await board(page)
      .getByRole('button', { name: /^김해시 / })
      .click();
    await expect(listTitle(page)).toHaveText('경남 김해시');
    await expect
      .poll(() => reads.done.filter((read) => read.startsWith('feed')).at(-1))
      .toBe(`feed?include=collected&sido=${sido}&sigungu=${sigungus[0]}`);
    expect(countsOf(regionOf('경남', '김해시')).results).toBeGreaterThan(0);
  });
});
