/**
 * @module 책임: 새 홈(`/home`, #1179)의 내 칸 넷을 펼친 뒤 그 안에서 하는 일 — 시각·날·방식·공고·업체 고르기, 여러 사업장의 값 짝, 새 결과 확인, 보는
 * 동안 들어온 결과 — 을 실제 브라우저에서 확인한다.
 */
import { expect, test, type Page } from '@playwright/test';

import { lookAgain, watchBuild } from './support/home/home-intake';
import {
  frame,
  homeReady,
  openHome,
  pickBusiness,
  settled,
  sheet,
  tileBoxes,
  toggle,
  watchShifts
} from './support/home/home-page';
import {
  exactly,
  items,
  percent,
  recountMonth,
  recountNews,
  recountToday,
  sourceOf
} from './support/home/recount';
import { AWAY_SEEN, LAST_SEEN } from './support/my-home-fixture';

/** 확인한 결과는 계정에 남으므로 시험마다, 다시 돌릴 때마다 새 계정을 쓴다. */
const freshAccount = (account = '10-usual') => `${account}-${crypto.randomUUID().slice(0, 8)}`;

test.use({ viewport: { width: 1366, height: 633 } });

/** 달력의 하루다. 날짜는 `2026-12-23` 꼴로 준다. */
const calendarDay = (page: Page, day: string) =>
  page.getByRole('button', {
    name: new RegExp(`^${Number(day.slice(5, 7))}월 ${Number(day.slice(8))}일 `)
  });

/** 하루치 목록에서 개찰 시각마다의 묶음이다. */
const openingHours = (page: Page, hour?: number) =>
  sheet(page).locator(hour === undefined ? '[data-opening-hour]' : `[data-opening-hour="${hour}"]`);

/** 자료 판의 위 끝에 걸려 학교 이름이 보이지 않는 결과 줄의 수다. */
const rowsCutAtTop = (page: Page) =>
  sheet(page)
    .locator('[data-slot="tile-sheet-scroll"]')
    .evaluate((view) => {
      const edge = view.getBoundingClientRect().top;
      return [...view.querySelectorAll('[data-slot="collapsible"]')].filter((row) => {
        const { top, bottom } = row.getBoundingClientRect();
        return top < edge - 2 && bottom > edge + 2;
      }).length;
    });

/** 새 결과인 공고 옆의 점이다. 읽기 도구에는 `새 결과`로 읽힌다. */
const newMarks = (page: Page) => sheet(page).getByText('새 결과', { exact: true });

test.describe('새 결과', () => {
  test('다른 칸을 펼치는 것은 확인이 아니고, 이번 달 칸을 펼쳤다 닫으면 사라지며 칸은 움직이지 않는다', async ({
    page
  }) => {
    await openHome(page, { account: freshAccount() });
    const badge = frame(page, 'results').getByText(/^새 결과 \d+건$/);
    await expect(badge).toBeVisible();
    const before = await tileBoxes(page);
    await toggle(page, 'rank').click();
    await homeReady(page);
    await page.keyboard.press('Escape');
    await settled(page);
    await expect(badge).toBeVisible();

    await toggle(page, 'results').click();
    await homeReady(page);
    await expect(newMarks(page)).not.toHaveCount(0);
    await page.keyboard.press('Escape');
    await settled(page);
    await expect(badge).toHaveCount(0);
    expect(await tileBoxes(page)).toEqual(before);
    await page.reload();
    await homeReady(page);
    await expect(badge).toHaveCount(0);
  });

  test('새 결과가 여러 날이면 가장 최근 날을 먼저 열고, 다른 날도 닫을 때까지 달력과 공고 줄에 점으로 남는다', async ({
    page
  }) => {
    const days = [...recountNews(sourceOf(10), LAST_SEEN)];
    expect(days.length).toBeGreaterThan(1);
    await openHome(page, { account: freshAccount(), search: '?open=results' });
    await expect(sheet(page).getByRole('heading')).toHaveText('12월 23일 수요일');
    await expect(newMarks(page)).toHaveCount(days.at(-1)![1]);
    for (const [day, count] of days)
      await expect(calendarDay(page, day)).toHaveAccessibleName(
        new RegExp(`새 결과 ${items(count)}$`)
      );
    await calendarDay(page, days[0]![0]).click();
    await expect(newMarks(page)).toHaveCount(days[0]![1]);
    await expect(calendarDay(page, days.at(-1)![0])).toHaveAccessibleName(/새 결과 \d+건$/);
  });

  test('새 결과가 지난달 것이면 지난달을 열고, 이번 달로 넘겼다 돌아와도 어느 날의 것인지 보인다', async ({
    page
  }) => {
    const days = [...recountNews(sourceOf(1, 'away'), AWAY_SEEN)];
    const total = days.reduce((sum, [, count]) => sum + count, 0);
    await openHome(page, { account: freshAccount('1-away') });
    const results = frame(page, 'results');
    await expect(results).toContainText('이번 달은 아직 개찰된 공고가 없어요');
    await expect(results).toContainText(`새 결과 ${items(total)}`);
    await toggle(page, 'results').click();
    await homeReady(page);
    await expect(sheet(page).getByRole('heading')).toHaveText(/^11월 30일/);
    await expect(newMarks(page)).toHaveCount(days.at(-1)![1]);
    await page.getByRole('button', { name: '다음 달' }).click();
    await homeReady(page);
    await expect(sheet(page)).toContainText('이 달에는 넣은 공고가 없어요');
    await page.getByRole('button', { name: '이전 달' }).click();
    await homeReady(page);
    for (const [day, count] of days)
      await expect(calendarDay(page, day)).toHaveAccessibleName(
        new RegExp(`새 결과 ${items(count)}$`)
      );
  });

  test('사업장을 좁혀 보는 동안에는 새 결과를 말하지 않고, 펼쳐도 확인한 것이 되지 않는다', async ({
    page
  }) => {
    await openHome(page, { account: freshAccount(), search: '?biz=304' });
    const badge = frame(page, 'results').getByText(/^새 결과 \d+건$/);
    await expect(badge).toHaveCount(0);
    await toggle(page, 'results').click();
    await homeReady(page);
    await page.goto('/home');
    await homeReady(page);
    await expect(badge).toBeVisible();
  });

  test('좁혀 펼친 채 전체 사업장으로 넓히면 그때부터 새 결과가 보이고, 닫으면 확인한 것이 된다', async ({
    page
  }) => {
    await openHome(page, { account: freshAccount(), search: '?biz=304&open=results' });
    const [day, count] = [...recountNews(sourceOf(10), LAST_SEEN)].at(-1)!;
    await page.getByRole('button', { name: /사업장 고르기, 온누리미트/ }).click();
    const picker = page.getByRole('dialog', { name: '사업장 고르기' });
    await picker.getByRole('option', { name: /전체/ }).click();
    const saved = page.waitForResponse((response) => response.request().method() === 'POST');
    await picker.getByRole('button', { name: '적용' }).click();
    await saved;
    await expect(calendarDay(page, day)).toHaveAccessibleName(
      new RegExp(`새 결과 ${items(count)}$`)
    );
    await page.keyboard.press('Escape');
    await settled(page);
    await expect(frame(page, 'results').getByText(/^새 결과 \d+건$/)).toHaveCount(0);
  });
});

test.describe('보는 동안 들어온 결과', () => {
  test('수집 표지가 새 결과를 가리키면 새로고침 없이 숫자를 다시 읽고 칸은 움직이지 않는다', async ({
    page
  }) => {
    const build = await watchBuild(page);
    const firstStatus = page.waitForResponse('**/api/v1/intake/status*');
    await openHome(page, { account: freshAccount() });
    await firstStatus;
    const { won } = recountMonth(sourceOf(10));
    await expect(frame(page, 'results')).toContainText(exactly(items(won)));
    const before = await tileBoxes(page);
    await lookAgain(page);
    await settled(page);
    expect(build.homeReads).toBe(0);

    build.buildId = '41';
    const shifts = await watchShifts(page);
    await lookAgain(page);
    await expect(frame(page, 'results')).toContainText(exactly(items(won + 1)));
    expect(build.homeReads).toBe(1);
    expect(await tileBoxes(page)).toEqual(before);
    expect(await shifts()).toEqual(0);
  });

  test('칸을 펼쳐 보는 동안 다시 읽어도 고른 달과 날, 내려 둔 자리가 그대로다', async ({
    page
  }) => {
    const build = await watchBuild(page);
    const firstStatus = page.waitForResponse('**/api/v1/intake/status*');
    await openHome(page, { account: '10-quiet', search: '?open=results' });
    await firstStatus;
    await page.getByRole('button', { name: '이전 달' }).click();
    await homeReady(page);
    await calendarDay(page, '2026-11-12').click();
    await homeReady(page);
    const heading = sheet(page).getByRole('heading');
    await expect(heading).toHaveText('11월 12일 목요일');
    const list = sheet(page).locator('[data-slot="tile-sheet-scroll"]');
    await list.evaluate((node) => {
      node.scrollTop = 240;
    });

    build.buildId = '41';
    const again = page.waitForResponse('**/api/v2/me/home*');
    await lookAgain(page);
    await again;
    await homeReady(page);
    expect(build.homeReads).toBe(1);
    await expect(heading).toHaveText('11월 12일 목요일');
    expect(await list.evaluate((node) => node.scrollTop)).toBe(240);
  });
});

test.describe('펼친 칸 안에서 하는 일', () => {
  for (const businesses of [10, 3]) {
    test(`사업장 ${businesses}곳 계정의 시계를 펼치면 오늘 내 공고가 시각 순서로 모두 있고, 다음 개찰이 보이는 데서 시작한다`, async ({
      page
    }) => {
      const { total, nextHour } = recountToday(sourceOf(businesses));
      await openHome(page, { account: `${businesses}-usual`, search: '?open=clock' });
      await expect(sheet(page).getByRole('heading', { level: 3 })).toHaveText(
        `다음 개찰 ${nextHour}:00`
      );
      const heads = await openingHours(page).evaluateAll((all) =>
        all.map((each) => /^(\d\d:\d\d) (\d+)건/.exec(each.textContent ?? '')?.slice(1) ?? [])
      );
      const times = heads.map(([time]) => time);
      expect(times).toEqual(times.toSorted());
      expect(heads.reduce((sum, [, count]) => sum + Number(count), 0)).toBe(total);
      await expect(openingHours(page, nextHour)).toBeInViewport({ ratio: 1 });
      expect(await rowsCutAtTop(page)).toBe(0);
    });
  }

  test('시계의 시각을 누르면 목록이 그 시각 공고로 이동한다', async ({ page }) => {
    const at = recountToday(sourceOf(10)).at;
    await openHome(page, { search: '?open=clock' });
    await expect(openingHours(page, 9)).not.toBeInViewport();
    const nine = page.getByRole('button', { name: `9시 ${at(9)}건, 결과 나옴` });
    await nine.click();
    await expect(nine).toHaveAttribute('aria-pressed', 'true');
    await expect(openingHours(page, 9)).toBeInViewport({ ratio: 1 });
    await page.getByRole('button', { name: `15시 ${at(15)}건, 개찰 전` }).focus();
    await page.keyboard.press('Enter');
    await expect(openingHours(page, 15)).toBeInViewport({ ratio: 1 });
    await expect(openingHours(page, 9)).not.toBeInViewport();
  });

  test('시계를 돌린 뒤 사업장을 바꾸면 바늘도 목록도 그 사업장의 다음 개찰로 가고, 같은 시간대에 끝난 개찰이 있어도 다음 개찰이 보인다', async ({
    page
  }) => {
    // 시험 자료의 개찰은 모두 정시라, 다음 개찰을 결과가 나온 11:00과 같은 시간대인 11:30으로 옮긴다.
    const half = '2026-12-23T02:30:00Z';
    const { nextHour } = recountToday(sourceOf(10));
    await page.route('**/api/v2/me/home*', async (route) => {
      const response = await route.fetch();
      const home = await response.json();
      const { next, rows, hours } = home.openingDay;
      for (const row of rows) if (row.openedAt === next.openedAt) row.openedAt = half;
      next.openedAt = half;
      home.openingDay.hours = hours.filter((entry: { hour: number }) => entry.hour !== nextHour);
      await route.fulfill({ response, json: home });
    });
    await openHome(page, { search: '?biz=304&open=clock' });
    const beads = page.getByRole('group', { name: '개찰 시각' }).getByRole('button');
    await beads.first().click();
    await expect(beads.first()).toHaveAttribute('aria-pressed', 'true');
    await pickBusiness(page, /^전체 사업장/);
    await homeReady(page);
    await expect(sheet(page).getByRole('heading', { level: 3 })).toHaveText('다음 개찰 11:30');
    await expect(page.getByRole('button', { name: /^11시 / })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await expect(openingHours(page, 11)).toHaveCount(2);
    await expect(openingHours(page, 11).last()).toBeInViewport({ ratio: 1 });
    expect(await rowsCutAtTop(page)).toBe(0);
  });

  test('이번 달 칸에서 지난달로 넘기고 하루를 누르면 그날 공고가 달력의 건수만큼 나온다', async ({
    page
  }) => {
    await openHome(page, { account: '10-quiet', search: '?open=results' });
    await page.getByRole('button', { name: '이전 달' }).click();
    await homeReady(page);
    const day = page.getByRole('button', { name: /^11월 \d+일 .요일 개찰 \d+건/ }).first();
    const count = Number(/개찰 (\d+)건/.exec((await day.getAttribute('aria-label')) ?? '')?.[1]);
    await day.click();
    await homeReady(page);
    await expect(sheet(page).locator('[data-tip]')).not.toHaveCount(0);
    await expect(sheet(page).getByRole('listitem')).toHaveCount(count);
  });

  test('사업장 여럿이 넣은 공고는 내 값 하나만 보이고, 누르면 사업장마다 넣은 값과 eatbid 값, 공고로 가는 링크가 펴진다', async ({
    page
  }) => {
    const notice = sourceOf(10).find(
      ({ day, stage, bids }) =>
        day === '2026-12-22' &&
        stage === 'awarded' &&
        bids.length === 2 &&
        bids.every(({ values }) => values.k2 !== null)
    )!;
    await openHome(page, { account: '10-quiet', search: '?open=results' });
    await calendarDay(page, notice.day).click();
    await homeReady(page);
    const dot = ({ rate }: (typeof notice.bids)[number]) =>
      page.locator(`[data-tip$=" ${percent(rate)}"]`);
    const [first, second] = notice.bids as [
      (typeof notice.bids)[number],
      (typeof notice.bids)[number]
    ];
    const line = sheet(page)
      .getByRole('listitem')
      .filter({ has: dot(first) })
      .filter({ has: dot(second) });
    const press = line.getByRole('button', {
      name: new RegExp(`^${notice.school}.*내 사업장 2곳`)
    });
    await expect(press).toHaveAttribute('aria-expanded', 'false');
    await expect(line).not.toContainText('eatbid');
    await line.locator('[data-tip]').first().scrollIntoViewIfNeeded();
    await line.locator(`[data-tip$=" ${percent(first.rate)}"]`).hover({ force: true });
    await expect(page.locator('[data-slot="tooltip-content"]')).toContainText(percent(first.rate));

    await press.click();
    await expect(press).toHaveAttribute('aria-expanded', 'true');
    for (const { rate, values } of notice.bids)
      await expect(
        line.getByRole('row', {
          name: new RegExp(`${percent(rate)} ${percent(values.k2!).slice(0, -2)}\\d%$`)
        })
      ).toHaveCount(1);
    await expect(line.getByRole('link', { name: `${notice.school} 공고 보기` })).toHaveAttribute(
      'href',
      `/auctions/${notice.auctionId}`
    );
  });

  test('판 아래쪽 줄을 펴면 편 내용이 다 보이게 올라오고, 한 곳만 넣은 공고는 표 없이 eatbid 값만 더한다', async ({
    page
  }) => {
    const notice = sourceOf(10).findLast(
      ({ day, stage, bids }) =>
        day === '2026-12-22' && stage === 'awarded' && bids.length === 1 && bids[0]?.values.k2
    )!;
    await openHome(page, { account: '10-quiet', search: '?open=results' });
    await calendarDay(page, notice.day).click();
    await homeReady(page);
    const line = sheet(page)
      .getByRole('listitem')
      .filter({ has: page.locator(`[data-tip$=" ${percent(notice.bids[0]!.rate)}"]`) });
    // 줄의 아래 끝이 판의 아래 끝에 걸리게 둔 채 편다.
    await line.evaluate((node) => node.scrollIntoView({ block: 'end' }));
    await line.getByRole('button').click();
    await expect(line).toContainText(
      new RegExp(`eatbid 값 ${percent(notice.bids[0]!.values.k2!).slice(0, -2)}\\d%`)
    );
    await expect(line.getByRole('table')).toHaveCount(0);
    await expect(line).toBeInViewport({ ratio: 1 });
  });

  test('놓쳤지만 칸에서 공고를 누르면 값 자가 그 공고로 바뀌고, 아래 방향키로 다음 공고로 간다', async ({
    page
  }) => {
    await openHome(page, { search: '?open=missed' });
    const notice = (order: number) => sheet(page).getByRole('row').nth(order).getByRole('button');
    const heading = sheet(page).getByRole('heading');
    const schools = await Promise.all([2, 3].map((order) => notice(order).textContent()));
    await notice(2).click();
    await expect(heading).toHaveText(schools[0]!);
    await page.keyboard.press('ArrowDown');
    await expect(notice(3)).toBeFocused();
    await expect(notice(3)).toHaveAttribute('aria-pressed', 'true');
    await expect(heading).toHaveText(schools[1]!);
  });

  test('순위 칸에서 달을 누르면 그달까지의 누적으로, 업체를 누르면 그 업체 단추로 바뀐다', async ({
    page
  }) => {
    await openHome(page, { search: '?open=rank' });
    await page.getByRole('button', { name: '2026년 3월' }).click();
    await expect(sheet(page).getByRole('heading')).toHaveText('2026년 3월까지 누적');
    await sheet(page)
      .getByRole('button', { name: /다라유통/ })
      .click();
    await expect(sheet(page).getByRole('link', { name: '다라유통 보기' })).toBeVisible();
  });

  test('순위 칸의 내 사업장은 순위가 높은 세 곳이 먼저 서고, 나머지는 눌러서 그 자리에서 편다', async ({
    page
  }) => {
    await openHome(page, { search: '?open=rank' });
    const rest = page.getByRole('list', { name: '나머지 내 사업장 순위' });
    await expect(page.getByRole('list', { name: '내 사업장 순위' }).getByText(/위$/)).toHaveCount(
      3
    );
    await page.getByRole('button', { name: '내 사업장 7곳 더 보기' }).click();
    await expect(rest.getByText(/^\d+건$/)).toHaveCount(7);
    await expect(rest).toBeInViewport();
    const fold = rest.getByRole('button', { name: '접기' });
    await expect(fold).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(rest).toHaveCount(0);
    await expect(page.getByRole('button', { name: '내 사업장 7곳 더 보기' })).toBeFocused();
  });
});
