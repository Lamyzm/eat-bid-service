/**
 * @module 책임: 새 홈(`/home`, #1179)의 내 칸 넷을 펼친 뒤 그 안에서 하는 일 — 시각·날·방식·공고·업체 고르기, 여러 사업장의 값 짝, 새 결과 확인, 보는
 * 동안 들어온 결과 — 을 실제 브라우저에서 확인한다.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';

import { lookAgain, stopRewriting, watchBuild } from './support/home/home-intake';
import { looksDuring } from './support/home/home-motion';
import {
  drawRows,
  frame,
  homeReady,
  openHome,
  pressTile,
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
  recountDay,
  recountMonth,
  recountNews,
  sourceOf
} from './support/home/recount';
import { AWAY_SEEN, LAST_SEEN } from './support/my-home-fixture';
import { noticePercent } from './support/notice-value';

/** 확인한 결과는 계정에 남으므로 시험마다, 다시 돌릴 때마다 새 계정을 쓴다. */
const freshAccount = (account = '10-usual') => `${account}-${crypto.randomUUID().slice(0, 8)}`;

test.afterEach(stopRewriting);

test.use({ viewport: { width: 1366, height: 633 } });

// dev 서버는 처음 여는 화면을 그때 컴파일한다. 누른 뒤에 컴파일하면 주소가 5초 안에 바뀌지 않아(#1560) 도착 화면을 먼저 한 번 연다.
test.beforeAll(async ({ request }) => {
  await expect(await request.get('/auctions/9302')).toBeOK();
});

/** 달력의 하루다. 날짜는 `2026-12-23` 꼴로 준다. */
const calendarDay = (page: Page, day: string) =>
  page.getByRole('button', {
    name: new RegExp(`^${Number(day.slice(5, 7))}월 ${Number(day.slice(8))}일 `)
  });

/** 펼친 시계에서 시각을 고르는 단추다. */
const dialHour = (page: Page, hour: number | string) =>
  page
    .getByRole('group', { name: '마감 시각', exact: true })
    .getByRole('button', { name: new RegExp(`^${hour}시 `) });

/** 하루치 목록에서 시각마다의 묶음이다. 고른 시각이 맨 위에 선다. */
const hourSections = (page: Page) => sheet(page).getByRole('region', { name: /^\d+시$/ });

/** 자료 판을 얼마나 내려 두었는지다. */
const scrolled = (page: Page) =>
  sheet(page)
    .locator('[data-slot="tile-sheet-scroll"]')
    .evaluate((view) => Math.round(view.scrollTop));

/** 품목을 적지 않은 공고의 제목에서 학교 이름을 뺀 나머지다(`support/home/source.ts`). */
const TITLE_REST = '2027년 1월 학교급식 식재료 구매 입찰 공고';

/** 링크로 다른 화면에 갔다가 뒤로 가기로 홈에 돌아온다. */
async function visitAndReturn(page: Page, link: Locator): Promise<void> {
  await link.click();
  await expect(page).not.toHaveURL(/\/home/);
  await page.goBack();
  await homeReady(page);
}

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
    await pressTile(page, 'rank');
    await homeReady(page);
    await page.keyboard.press('Escape');
    await settled(page);
    await expect(badge).toBeVisible();

    await pressTile(page, 'results');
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
    await pressTile(page, 'results');
    await homeReady(page);
    await expect(sheet(page).getByRole('heading')).toHaveText(/^11월 30일/);
    await expect(newMarks(page)).toHaveCount(days.at(-1)![1]);
    await page.getByRole('button', { name: '다음 달' }).click();
    await homeReady(page);
    await expect(sheet(page)).toContainText('이 달에는 넣은 공고가 없어요');
    await expect(results).toContainText('개찰 0건 중 낙찰 0건');
    await page.getByRole('button', { name: '이전 달' }).click();
    await homeReady(page);
    for (const [day, count] of days)
      await expect(calendarDay(page, day)).toHaveAccessibleName(
        new RegExp(`새 결과 ${items(count)}$`)
      );
  });

  test('수집이 멈춰 이번 달 결과를 하나도 못 읽었으면 0건이나 넣은 공고가 없다고 하지 않는다', async ({
    page
  }) => {
    await openHome(page, { account: freshAccount('1-away-stalled') });
    const results = frame(page, 'results');
    await expect(results.locator('[data-slot="tile-number"]')).toHaveText('–건수 모름');
    // 지난달의 새 결과가 함께 서므로 어느 달의 결과가 없는지 밝힌다.
    await expect(results).toContainText(/이번 달 결과는 아직 안 들어왔어요새 결과 \d+건/);
    await pressTile(page, 'results');
    await homeReady(page);
    // 새 결과가 있는 지난달이 먼저 열린다. 지난달은 다 읽은 달이라 합계를 그대로 쓴다.
    await expect(results).toContainText(/개찰 \d+건 중/);
    await page.getByRole('button', { name: '다음 달' }).click();
    await homeReady(page);
    await expect(sheet(page)).toContainText('들어온 결과가 아직 없어요');
    await expect(results).not.toContainText('개찰 0건 중');
  });

  test('사업장을 좁혀 보는 동안에는 새 결과를 말하지 않고, 펼쳐도 확인한 것이 되지 않는다', async ({
    page
  }) => {
    await openHome(page, { account: freshAccount(), search: '?biz=304' });
    const badge = frame(page, 'results').getByText(/^새 결과 \d+건$/);
    await expect(badge).toHaveCount(0);
    await pressTile(page, 'results');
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
  for (const [what, arrived] of [
    ['다시 만든 요약을 가리키면', { buildId: '41' }],
    ['요약은 그대로이고 방금 수집한 결과를 담았으면', { resultsThrough: '2026-12-23T02:24:00Z' }]
  ] as const) {
    test(`수집 표지가 ${what} 새로고침 없이 숫자를 다시 읽고 칸은 움직이지 않는다`, async ({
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

      Object.assign(build, arrived);
      const shifts = await watchShifts(page);
      await lookAgain(page);
      await expect(frame(page, 'results')).toContainText(exactly(items(won + 1)));
      expect(build.homeReads).toBe(1);
      expect(await tileBoxes(page)).toEqual(before);
      expect(await shifts()).toEqual(0);
    });
  }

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
  for (const businesses of [10, 3, 1]) {
    test(`사업장 ${businesses}곳 계정의 시계를 펼치면 오늘 공고가 다음 마감 시각부터 모두 서고, 제목은 그 시각의 건수를 말한다`, async ({
      page
    }) => {
      const { nextHour, at, hours } = recountDay(businesses);
      await openHome(page, { account: `${businesses}-usual`, search: '?open=clock' });
      await expect(sheet(page).getByRole('heading', { level: 3 })).toHaveText(
        `${nextHour}시 ${items(at(nextHour))}`
      );
      const place = hours.indexOf(nextHour);
      const inOrder = [...hours.slice(place), ...hours.slice(0, place)];
      const sections = hourSections(page);
      await expect(sections).toHaveCount(hours.length);
      for (const [index, hour] of inOrder.entries()) {
        const section = sections.nth(index);
        await expect(section).toHaveAccessibleName(`${hour}시`);
        await expect(section.locator('a[href^="/auctions/"]')).toHaveCount(at(hour));
      }
    });
  }

  test('시계의 시각을 누르거나 자판으로 고르면 그 시각 공고가 목록 맨 위에 선다', async ({
    page
  }) => {
    const { at } = recountDay(10);
    await openHome(page, { search: '?open=clock' });
    const title = sheet(page).getByRole('heading', { level: 3 });
    await dialHour(page, 9).click();
    await expect(dialHour(page, 9)).toHaveAttribute('aria-pressed', 'true');
    await expect(title).toHaveText(`9시 ${items(at(9))}`);
    await expect(hourSections(page).first()).toHaveAccessibleName('9시');
    // 마감한 공고는 넣을 때 보는 기초금액 대신 언제 개찰하는지를 말한다.
    const line = hourSections(page).first().getByRole('link').first();
    await expect(line).toContainText(/\d{2}:\d{2} 개찰/);
    await expect(line).not.toContainText('기초금액');
    await dialHour(page, 15).focus();
    await page.keyboard.press('Enter');
    await expect(title).toHaveText(`15시 ${items(at(15))}`);
    await expect(hourSections(page).first()).toHaveAccessibleName('15시');
    await expect(line).toContainText('기초금액');
    await expect(dialHour(page, 15)).toBeFocused();
  });

  test('좁은 PC 창에서도 펼친 시계의 학교 이름과 금액은 잘리지 않는다', async ({ page }) => {
    for (const account of ['10-usual', '1-usual']) {
      await openHome(page, { account, search: '?open=clock' });
      await expect(hourSections(page).first()).toBeVisible();
      for (const width of [1024, 1100, 1180, 1280]) {
        await page.setViewportSize({ width, height: 768 });
        await settled(page);
        const cut = await sheet(page)
          .locator('a[href^="/auctions/"] > span:first-child')
          .evaluateAll((lines) =>
            lines.flatMap((line) => {
              const [name, fact] = line.children;
              // `scrollWidth`는 반올림해 1px이 안 되게 모자란 줄을 놓친다. 글자가 쓰는 폭을 그대로 잰다.
              const text = document.createRange();
              text.selectNodeContents(name!);
              const isNameCut =
                text.getBoundingClientRect().width > name!.getBoundingClientRect().width + 0.05;
              const isFactCut =
                fact!.lastElementChild!.getBoundingClientRect().right >
                line.getBoundingClientRect().right + 0.5;
              return isNameCut || isFactCut ? [line.textContent] : [];
            })
          );
        expect(cut, `${account} ${width}`).toEqual([]);
      }
    }
  });

  test('접힌 시계는 자판만으로 시각을 고르고 그 시각의 공고를 연다', async ({ page }) => {
    const { nextHour, at } = recountDay(10);
    await openHome(page);
    const bead = page
      .getByRole('group', { name: '마감 시각마다 공고 수' })
      .getByRole('button', { name: new RegExp(`^${nextHour}시 `) });
    await bead.focus();
    await page.keyboard.press('Enter');
    const notices = page.getByRole('dialog').getByRole('link');
    await expect(notices).toHaveCount(at(nextHour!));
    await expect(notices.first()).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(bead).toBeFocused();
    await expect(notices).toHaveCount(0);
    await page.keyboard.press('Enter');
    await expect(notices.first()).toBeFocused();
    await page.keyboard.press('Enter');
    await page.waitForURL(/\/auctions\/\d+/);
  });

  test('시각을 가리켜 뜬 목록은 눌러도 그대로 열려 있고 다시 누르기, Esc, 바깥 누르기로만 닫힌다', async ({
    page
  }) => {
    const { nextHour, at } = recountDay(10);
    await openHome(page);
    const line = page.getByRole('group', { name: '마감 시각마다 공고 수' });
    const bead = line.getByRole('button', { name: new RegExp(`^${nextHour}시 `) });
    const list = page.getByRole('dialog');
    const away = () => page.mouse.move(8, 700);
    // 가리키기만 하면 손이 떠날 때 닫힌다.
    await bead.hover();
    await expect(list.getByRole('link')).toHaveCount(at(nextHour!));
    // 다이얼은 둥글어 뜬 목록이 구슬 몇을 덮는다. 덮이지 않은 구슬로 본다.
    const clear = await line.getByRole('button').evaluateAll((all) =>
      all.findIndex((button) => {
        if (button.getAttribute('aria-expanded') === 'true') return false;
        const { x, y, width, height } = button.getBoundingClientRect();
        return button.contains(document.elementFromPoint(x + width / 2, y + height / 2));
      })
    );
    expect(clear).toBeGreaterThanOrEqual(0);
    const other = line.getByRole('button').nth(clear);
    await away();
    await expect(list).toHaveCount(0);

    const closings = [
      () => bead.click(),
      () => page.keyboard.press('Escape'),
      () => page.mouse.click(8, 700)
    ];
    for (const close of closings) {
      await bead.hover();
      await expect(list).toHaveCount(1);
      // Base UI는 뜬 지 500ms가 지난 판을 누르면 닫는다. 목록을 읽고 나서 누르는 사람이 그렇다.
      await page.waitForTimeout(800);
      await bead.click();
      await away();
      await page.waitForTimeout(600);
      await expect(bead).toHaveAttribute('aria-expanded', 'true');
      await expect(list.getByRole('link')).toHaveCount(at(nextHour!));
      // 고정한 동안 다른 시각을 가리켜도 목록이 겹쳐 뜨지 않는다.
      await other.hover();
      await page.waitForTimeout(400);
      await expect(list).toHaveCount(1);
      await expect(other).toHaveAttribute('aria-expanded', 'false');
      await close();
      await expect(list).toHaveCount(0);
      await away();
    }
    // 다른 시각을 누르면 한 번에 그 시각으로 옮는다.
    await bead.click();
    await other.click();
    await expect(other).toHaveAttribute('aria-expanded', 'true');
    await expect(list).toHaveCount(1);
  });

  test('가리켜 뜬 목록을 누른 뒤 Tab을 누르면 목록 안의 공고로 가고, 목록을 지나면 그 목록은 닫히고 다음 시각만 뜬다', async ({
    page
  }) => {
    await openHome(page, { account: '3' });
    const line = page.getByRole('group', { name: '마감 시각마다 공고 수' });
    // 바로 다음 구슬이 공고 하나뿐인 시각이라 초점만 가도 카드가 뜨는 자리다.
    const single = line.getByRole('link').nth(1);
    const bead = line.getByRole('button').first();
    const list = page.getByRole('dialog');
    const shown = page.locator(
      '[data-slot=popover-content]:visible, [data-slot=hover-card-content]:visible'
    );
    await bead.hover();
    await expect(list).toHaveCount(1);
    await page.waitForTimeout(800);
    await bead.click();
    await page.mouse.move(8, 700);
    const links = list.getByRole('link');
    const count = await links.count();
    await expect(links.first()).toBeFocused();
    for (let step = 1; step < count; step += 1) await page.keyboard.press('Tab');
    await expect(links.last()).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(single).toBeFocused();
    await expect(list).toHaveCount(0);
    await expect(shown).toHaveCount(1);
  });

  test('가리켜 뜬 목록은 공고에 다녀오면 닫혀 있고, 눌러 고정한 목록은 그대로 있다', async ({
    page
  }) => {
    await openHome(page, { account: '3' });
    const line = page.getByRole('group', { name: '마감 시각마다 공고 수' });
    const shown = page.locator(
      '[data-slot=popover-content]:visible, [data-slot=hover-card-content]:visible'
    );
    const goAndReturn = async (link: Locator) => {
      await link.click();
      await page.waitForURL(/\/auctions\//);
      await page.mouse.move(8, 700);
      await page.goBack();
      await homeReady(page);
    };
    const single = line.getByRole('link').nth(1);
    await single.hover();
    await expect(shown).toHaveCount(1);
    await goAndReturn(single);
    await expect(shown).toHaveCount(0);

    await line.getByRole('button').first().click();
    await goAndReturn(shown.getByRole('link').first());
    await expect(shown).toHaveCount(1);
  });

  test('목록을 내린 뒤 다른 시각을 고르면 그 시각의 첫 공고부터 보인다', async ({ page }) => {
    await openHome(page, { search: '?open=clock' });
    await hourSections(page).last().scrollIntoViewIfNeeded();
    expect(await scrolled(page)).toBeGreaterThan(0);
    await dialHour(page, 14).click();
    await expect.poll(() => scrolled(page)).toBe(0);
    await expect(hourSections(page).first().getByRole('link').first()).toBeInViewport({ ratio: 1 });
  });

  test('시계를 돌린 뒤 사업장을 바꾸면 바늘도 목록도 그 사업장의 다음 마감으로 돌아간다', async ({
    page
  }) => {
    await openHome(page, { search: '?biz=304&open=clock' });
    const beads = page.getByRole('group', { name: '마감 시각', exact: true }).getByRole('button');
    await beads.last().click();
    await expect(beads.last()).toHaveAttribute('aria-pressed', 'true');
    await pickBusiness(page, /^전체 사업장/);
    await homeReady(page);
    const { nextHour, at } = recountDay(10);
    await expect(sheet(page).getByRole('heading', { level: 3 })).toHaveText(
      `${nextHour}시 ${items(at(nextHour))}`
    );
    await expect(dialHour(page, nextHour)).toHaveAttribute('aria-pressed', 'true');
  });

  test('시계를 돌려 본 공고에 다녀오면 바늘과 목록이 떠날 때 그대로다', async ({ page }) => {
    await openHome(page, { search: '?open=clock' });
    await dialHour(page, 15).click();
    const link = hourSections(page).first().getByRole('link').last();
    await link.scrollIntoViewIfNeeded();
    const before = await scrolled(page);
    await visitAndReturn(page, link);
    await expect(dialHour(page, 15)).toHaveAttribute('aria-pressed', 'true');
    expect(await scrolled(page)).toBe(before);
  });

  test('공고 줄에는 사업장마다 값이 서고, 넣은 사업장은 넣은 값을, 추천과 다르게 넣었으면 추천도 함께 보인다', async ({
    page
  }) => {
    await openHome(page, { search: '?open=clock' });
    const waiting = sourceOf(10).filter(
      ({ day, stage }) => day === '2026-12-23' && stage === 'before-opening'
    );
    const entered = waiting.flatMap(({ auctionId, bids }) =>
      bids.map(({ businessId, rate }) => ({ auctionId, businessId, rate }))
    );
    // 나란히 서는 두 값은 셋째 자리에서 버린다.
    const cut = (value: number) => (Math.floor(value * 1_000) / 1_000).toFixed(3);
    const recommended = (auctionId: string, businessId: string) =>
      cut(noticePercent(auctionId, Number(businessId) - 301));
    expect(entered.length).toBeGreaterThan(0);
    let differs = 0;
    for (const { auctionId, businessId, rate } of entered) {
      const line = sheet(page)
        .getByRole('listitem')
        .filter({ has: page.locator(`a[href="/auctions/${auctionId}"]`) });
      const cell = line.getByRole('listitem').nth(Number(businessId) - 301);
      const shown = cut(rate / 10_000);
      await expect(cell).toContainText(shown);
      await expect(cell).toContainText('넣음');
      const value = recommended(auctionId, businessId);
      if (shown === value) continue;
      differs += 1;
      await expect(cell).toContainText(`추천 ${value}`);
    }
    expect(differs).toBeGreaterThan(0);
  });

  test('줄을 여럿 편 채 위 줄의 공고에 다녀와도 목록이 아래 줄로 끌려가지 않는다', async ({
    page
  }) => {
    await openHome(page, { account: '10-quiet', search: '?open=results' });
    await calendarDay(page, '2026-12-22').click();
    await homeReady(page);
    const lines = sheet(page)
      .getByRole('listitem')
      .filter({ has: page.locator('[data-tip]') });
    const upper = lines.first();
    for (const line of [lines.nth(5), upper]) {
      await line.getByRole('button').first().click();
      await expect(line.getByRole('link', { name: / 공고 보기$/ })).toBeInViewport();
    }
    await settled(page);
    const before = await scrolled(page);
    await visitAndReturn(page, upper.getByRole('link', { name: / 공고 보기$/ }));
    await expect(lines.nth(5).getByRole('button').first()).toHaveAttribute('aria-expanded', 'true');
    // 끌려간다면 부드럽게 움직이므로 다 움직인 뒤에 잰다.
    await page.waitForTimeout(600);
    expect(await scrolled(page)).toBe(before);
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
    // 소수점 자리에서 멈추면 아래 선이 1px 안쪽으로 가려진다.
    await expect(line).toBeInViewport({ ratio: 0.99 });
  });

  test('품목을 적지 않은 공고는 품목 자리에 학교 이름을 뺀 공고 제목을 한 줄로 보이고, 줄 높이는 다른 공고와 같다', async ({
    page
  }) => {
    const untold = (row: Locator) => row.filter({ hasText: TITLE_REST });
    const notice = sourceOf(10).find(
      ({ day, stage, itemLabel }) =>
        day.startsWith('2026-12') && stage === 'awarded' && itemLabel === null
    )!;
    await openHome(page, { account: '10-quiet', search: '?open=results' });
    await calendarDay(page, notice.day).click();
    await homeReady(page);
    const lines = sheet(page)
      .getByRole('listitem')
      .filter({ has: page.locator('[data-tip]') });
    const line = untold(lines).filter({ hasText: notice.school }).first();
    await expect(line.getByTitle(notice.title)).toHaveText(TITLE_REST);
    const heights = await lines.evaluateAll((all) =>
      all.map((row) => row.getBoundingClientRect().height)
    );
    // 줄 사이의 선 1px은 끝 줄에 없다. 품목이 두 줄이 되면 스무 px 가까이 벌어진다.
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(1);
  });

  test('eatbid 값이었다면 낙찰 칸에서 공고를 누르면 값 자가 그 공고로 바뀌고, 아래 방향키로 다음 공고로 간다', async ({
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

  test('eatbid 값이었다면 낙찰 표를 내려 공고를 고른 뒤 사업장이나 묶음을 바꿨다 돌아와도 첫 공고부터 보이고 첫 공고가 골라져 있다', async ({
    page
  }) => {
    await openHome(page, { search: '?open=missed' });
    const rows = sheet(page).getByRole('row');
    const group = (name: RegExp) => sheet(page).getByRole('button', { name });
    const pickLast = async () => {
      await drawRows(page, 120);
      await rows.last().getByRole('button').click();
      await expect(rows.last().getByRole('button')).toHaveAttribute('aria-pressed', 'true');
      expect(await scrolled(page)).toBeGreaterThan(0);
    };
    const startsAtFirst = async () => {
      await expect.poll(() => scrolled(page)).toBe(0);
      await expect(rows.nth(1)).toBeInViewport({ ratio: 1 });
      await expect(rows.nth(1).getByRole('button')).toHaveAttribute('aria-pressed', 'true');
    };
    await pickLast();
    await group(/^내 값만 낙찰/).click();
    await startsAtFirst();
    await group(/^eatbid 값만 낙찰/).click();
    await startsAtFirst();
    await pickLast();
    await pickBusiness(page, /^해오름푸드/);
    await startsAtFirst();
  });

  test('옆으로 비킨 칸은 맨 아래 끝을 눌러도 판이 닫히지 않고 그 칸이 열린다', async ({ page }) => {
    await openHome(page);
    await pressTile(page, 'results');
    await settled(page);
    const { x, y, width, height } = (await frame(page, 'missed').boundingBox())!;
    // 마우스를 올리면 칸의 안쪽이 떠오르고 누름 단추는 제자리에 있다. 다 떠오른 뒤에 누른다.
    const button = '[data-tile="missed"] [data-slot="tile-toggle"]';
    const seen = await looksDuring(
      page,
      { '누름 단추': { selector: button, read: 'box' } },
      async () => await page.mouse.move(x + width / 2, y + height / 2)
    );
    expect(seen).toEqual({ '누름 단추': 1 });
    await expect(frame(page, 'missed').locator('[data-slot="tile-body"]')).toHaveCSS(
      'translate',
      '0px -2px'
    );
    await page.mouse.click(x + width / 2, y + height - 0.5);
    await expect(toggle(page, 'missed')).toHaveAttribute('aria-expanded', 'true');
  });

  test('마우스를 둔 자리로 칸이 돌아오는 동안에는 떠오름 그림자가 먼저 뜨지 않는다', async ({
    page
  }) => {
    await openHome(page);
    const place = page.locator('[data-slot="board-cell"]:has(> [data-tile="national"])');
    const { x, y, width, height } = (await place.boundingBox())!;
    await pressTile(page, 'rank');
    await settled(page);
    await page.mouse.move(x + width / 2, y + height / 2);
    const frames = await place.evaluateHandle((node) => {
      const seen: { readonly away: number; readonly shadow: number }[] = [];
      const look = () => {
        // 펼쳐 둔 동안에는 자리가 네모를 갖지 않아 잴 것이 없다.
        if (!document.querySelector('[data-expanded]')) {
          const [here, tile] = [node, node.firstElementChild!].map((it) =>
            it.getBoundingClientRect()
          );
          seen.push({
            away: Math.hypot(tile!.x - here!.x, tile!.y - here!.y),
            shadow: Number(getComputedStyle(node, '::before').opacity)
          });
        }
        requestAnimationFrame(look);
      };
      look();
      return seen;
    });
    await page.keyboard.press('Escape');
    await expect.poll(() => frames.evaluate((seen) => seen.at(-1)?.shadow)).toBe(1);
    const coming = (await frames.jsonValue()).filter(({ away }) => away > 10);
    expect(coming.length).toBeGreaterThan(0);
    expect(coming.filter(({ shadow }) => shadow > 0)).toEqual([]);
  });

  test('eatbid 값이었다면 낙찰 칸의 값 자에 적힌 값은 두 번 눌러 고르고 복사할 수 있다', async ({
    page
  }) => {
    await openHome(page, { search: '?open=missed' });
    const values = sheet(page)
      .locator('b')
      .filter({ hasText: /^\d+\.\d+%$/ });
    // 하한, 낙찰, eatbid, 내 값이다.
    await expect(values).toHaveCount(4);
    for (const value of await values.all()) {
      await value.dblclick();
      const [picked, written] = await Promise.all([
        page.evaluate(() => getSelection()?.toString().trim() ?? ''),
        value.innerText()
      ]);
      expect(picked).not.toBe('');
      expect(written).toContain(picked);
    }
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
