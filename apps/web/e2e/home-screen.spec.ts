/**
 * @module 책임: 새 홈(`/home`, #1179)의 내 칸 넷을 실제 브라우저에서 열어, 화면 숫자가 원천 줄과 맞는지와 여닫기·사업장 고르기·머리 자리·빈 상황·실제 창
 * 열한 가지에서의 넘침을 확인한다. 펼친 칸 안에서 하는 일은 `home-tiles.spec.ts`가 본다. 숫자는 가짜 응답을 만든 함수가 아니라 따로 적은 규칙(`support/home/recount.ts`)으로 다시 센다.
 */
import { myResultAuctionsV1Operations, resultAuctionsPageSize } from '@eatbid/contracts/api/v1/me';
import { expect, test, type Page } from '@playwright/test';

import {
  documentHeight,
  drawRows,
  frame,
  HOME_TILES,
  homeReady,
  openHome,
  pressTile,
  settled,
  sheet,
  signInHome,
  tileBoxes,
  toggle,
  watchShifts
} from './support/home/home-page';
import {
  enteredBy,
  exactly,
  grouped,
  items,
  recountDay,
  recountMethod,
  recountMonth,
  recountWinners,
  sourceOf
} from './support/home/recount';
import { hydrated } from './support/hydrated';
import { slowDevice } from './support/slow-device';
import { expectWindowFit, WINDOW_SIZES } from './support/window-fit';

const LAPTOP = { width: 1366, height: 633 } as const;

/** 만 원 단위로 반올림한다: 17억 1,250만 5,057원 → `17억 1,251만 원`. */
function roughWon(amount: number): string {
  const man = Math.round(amount / 10_000);
  const eok = Math.floor(man / 10_000);
  return `${eok === 0 ? '' : `${eok}억 `}${grouped(man % 10_000)}만 원`;
}

const hourBeads = (page: Page) => page.getByRole('group', { name: '마감 시각마다 공고 수' });
/** 펼친 시계의 다이얼 아래에서 오늘 공고를 나눠 센 줄이다. */
const dayLines = (page: Page) => frame(page, 'clock').locator('[data-slot="day-lines"]');
/** 내 낙찰과 eatbid 값의 낙찰이다. */
const wins = (page: Page) => frame(page, 'missed').locator('[data-slot="tile-facts"] dd');
/** 누적 곡선의 끝에 선 두 수다. 많은 쪽이 위라 차례가 바뀔 수 있다. */
const totals = (page: Page) =>
  frame(page, 'missed').locator('[data-slot="rise-totals"] > b').allTextContents();

test.use({ viewport: LAPTOP });

test.describe('화면 숫자', () => {
  test('사업장 10곳 계정의 네 칸 숫자가 원천 줄에서 다시 센 값과 같다', async ({ page }) => {
    const auctions = sourceOf(10);
    await openHome(page);

    const today = recountDay(10);
    const clock = frame(page, 'clock');
    await expect(clock.locator('[data-slot="dial-center"]')).toContainText(
      `${today.nextHour}:00에 ${today.atNext}건`
    );
    await expect(clock.locator('[data-slot="tile-number"]')).toHaveText(items(today.open));
    await expect(clock.locator('[data-slot="dial-bead"]')).toHaveText(
      today.hours.map((hour) => grouped(today.at(hour)))
    );
    const beads = await hourBeads(page)
      .getByRole('button')
      .or(hourBeads(page).getByRole('link'))
      .all();
    expect(beads).toHaveLength(today.hours.length);
    for (const [index, hour] of today.hours.entries())
      await expect(beads[index]!).toHaveAccessibleName(
        new RegExp(`^${hour}시 ${items(today.at(hour))}(,|$)`)
      );

    const month = recountMonth(auctions);
    const results = frame(page, 'results');
    await expect(results.locator('[data-slot="tile-number"]')).toHaveText(items(month.won));
    await expect(results).toContainText(`개찰 ${items(month.opened)} 중`);
    const squares = results.locator('[data-slot="waffle"] > *');
    await expect(squares).toHaveCount(month.opened);
    await expect(results.locator('[data-slot="waffle"] > .bg-tile-won')).toHaveCount(month.won);

    const year = recountMethod(auctions, 'selected');
    await expect(wins(page)).toHaveText([items(year.mine), items(year.won)]);
    await expect(frame(page, 'missed')).toContainText(
      `최근 1년, 비교한 공고 ${items(year.compared)} 기준`
    );

    const [first, second] = recountWinners(auctions);
    const rank = frame(page, 'rank');
    await expect(rank).toContainText(`내가 넣은 공고에서 ${items(first!.count)} 낙찰`);
    await expect(rank.getByRole('listitem').first()).toContainText(exactly(second!.count));

    // 오늘 공고를 나눠 센 줄은 시계를 펼쳐야 나온다.
    await expect(dayLines(page)).toHaveCount(0);
    await pressTile(page, 'clock');
    await expect(dayLines(page)).toContainText(`명단 나오기 전${items(today.rosterPending)}`);
    await expect(dayLines(page)).toContainText(`결과 나옴${items(today.resulted)}`);
  });

  for (const account of ['10', '3', '1'])
    test(`사업장 ${account}곳 계정의 누적 곡선은 큰 숫자 둘에서 끝나고, 짚은 달까지 쌓은 수가 원천과 같다`, async ({
      page
    }) => {
      const auctions = sourceOf(Number(account));
      const year = recountMethod(auctions, 'selected');
      await openHome(page, { account });
      await expect(wins(page)).toHaveText([items(year.mine), items(year.won)]);
      expect((await totals(page)).toSorted()).toEqual(
        [grouped(year.mine), grouped(year.won)].toSorted()
      );
      const until = recountMethod(
        auctions.filter(({ day }) => day < '2026-07'),
        'selected'
      );
      const june = frame(page, 'missed')
        .getByRole('listitem')
        .filter({ hasText: /^6월까지/ });
      await expect(june).toContainText(
        `6월까지 내 낙찰 ${items(until.mine)}, eatbid 값이었다면 ${items(until.won)}`
      );
      const { x, y, width, height } = (await june.boundingBox())!;
      await page.mouse.move(x + width / 2, y + height / 2);
      await page.mouse.move(x + width / 2 + 1, y + height / 2);
      await expect(wins(page)).toHaveText([items(until.mine), items(until.won)]);
      await expect(frame(page, 'missed').locator('[data-slot="tile-caption"]')).toHaveText(
        `6월까지, 비교한 공고 ${items(until.compared)} 기준`
      );
      await page.mouse.move(2, 2);
      await expect(wins(page)).toHaveText([items(year.mine), items(year.won)]);
    });

  test('접힌 홈은 비교한 공고의 목록을 읽지 않고, 칸을 펼치면 그때 읽는다', async ({ page }) => {
    const { listMyResultAuctions } = myResultAuctionsV1Operations;
    const asked: string[] = [];
    page.on('request', (request) => {
      const { pathname } = new URL(request.url());
      if (pathname === listMyResultAuctions.openApiPath) asked.push(pathname);
    });
    await openHome(page);
    expect(asked).toEqual([]);
    await pressTile(page, 'missed');
    await expect(sheet(page).getByRole('row').nth(1)).toBeVisible();
    expect(asked).toHaveLength(1);
  });

  test('펼친 칸의 세 묶음을 더하면 내 낙찰과 eatbid 낙찰이 되고, 누른 묶음의 공고로 표가 바뀐다', async ({
    page
  }) => {
    const year = recountMethod(sourceOf(10), 'selected');
    const both = year.won - year.missedWon;
    await openHome(page, { search: '?open=missed' });
    const groups = sheet(page)
      .getByRole('group', { name: '내 값과 eatbid 값 비교' })
      .getByRole('button');
    await expect(groups).toHaveText([
      `eatbid 값만 낙찰${grouped(year.missedWon)}`,
      `내 값만 낙찰${grouped(year.mine - both)}`,
      `둘 다 낙찰${grouped(both)}`
    ]);
    const table = sheet(page).getByRole('table');
    await expect(table).toHaveAttribute('aria-rowcount', String(1 + year.missedWon));
    await groups.nth(1).click();
    await expect(groups.nth(1)).toHaveAttribute('aria-pressed', 'true');
    // 하나는 머리 줄이다.
    await expect(table).toHaveAttribute('aria-rowcount', String(1 + year.mine - both));
  });

  test('시계를 펼치면 오늘 마감하지 않은 오늘 개찰 공고도 목록 끝에 있어, 오늘 개찰한 공고를 모두 찾을 수 있다', async ({
    page
  }) => {
    const { others } = recountDay(10);
    expect(others).toBeGreaterThan(0);
    await openHome(page);
    await pressTile(page, 'clock');
    const last = frame(page, 'clock').getByRole('region').last();
    await expect(last).toHaveAccessibleName('오늘 개찰하는 다른 공고');
    await expect(last.getByRole('heading')).toHaveText(`오늘 개찰하는 다른 공고 ${items(others)}`);
    await expect(last.getByRole('link')).toHaveCount(others);
  });

  for (const account of ['10', '3', '1'])
    test(`사업장 ${account}곳 계정의 오늘 넣을 공고 수는 넣을 공고 화면에서 오늘을 골랐을 때의 수와 같다`, async ({
      page
    }) => {
      await openHome(page, { account });
      const { open } = recountDay(Number(account));
      await expect(frame(page, 'clock').locator('[data-slot="tile-number"]')).toHaveText(
        items(open)
      );
      await page.goto('/work?day=2026-12-23');
      await expect(page.locator('#main-content')).toContainText(exactly(items(open)));
    });

  test('eatbid 값이었다면 낙찰 칸의 자세히 보기는 고른 사업장 그대로 결과를 연다(#1403)', async ({
    page
  }) => {
    await openHome(page, { search: '?open=missed&biz=304,310' });
    const link = frame(page, 'missed').getByRole('link', { name: '결과 화면에서 자세히 보기' });
    await expect(link).toHaveAttribute('href', '/results?open=model&biz=304%2C310');
  });

  test('eatbid 값이었다면 낙찰 칸의 자세히 보기로 간 결과에서 값마다의 표가 보인다(#1355)', async ({
    page
  }) => {
    await openHome(page, { search: '?open=missed' });
    await frame(page, 'missed').getByRole('link', { name: '결과 화면에서 자세히 보기' }).click();
    // 개발 서버는 결과 화면을 처음 열 때 화면을 짓느라 몇 초 걸린다.
    await page.waitForURL(/\/results\?open=model/, { timeout: 30_000 });
    // 홈에서 받은 CSS는 화면을 옮겨도 남는다. 홈의 규칙이 결과의 표를 숨기면 이 머리를 찾지 못한다.
    const model = page.locator('#main-content [data-tile="model"]');
    await expect(model.getByRole('columnheader', { name: '낙찰 금액' })).toBeVisible();
  });

  test('eatbid 값이었다면 낙찰 칸을 펼치면 두 낙찰 수와 금액이 원천과 같고, 달을 누르면 두 수와 묶음이 그달 것으로 바뀐다', async ({
    page
  }) => {
    const auctions = sourceOf(10);
    await openHome(page, { search: '?open=missed' });
    const side = frame(page, 'missed').locator('[data-slot="tile-side"]');
    const wins = side.locator('[data-slot="tile-facts"] dd');
    const groups = sheet(page).getByRole('group', { name: '내 값과 eatbid 값 비교' });
    const detail = side.getByRole('link', { name: '결과 화면에서 자세히 보기' });
    const year = recountMethod(auctions, 'selected');
    await expect(wins).toHaveText([items(year.mine), items(year.won)]);
    await expect(side).toContainText(
      `eatbid 값만 낙찰한 ${items(year.missedWon)}의 금액${roughWon(year.missedAmount)}`
    );
    await expect(side).toContainText(`최근 1년, 비교한 공고 ${items(year.compared)} 기준`);
    await expect(detail).toHaveAttribute('href', '/results?open=model');

    const october = recountMethod(
      auctions.filter(({ day }) => day.startsWith('2026-10')),
      'selected'
    );
    const month = side.getByRole('button', {
      name: `10월 내 낙찰 ${items(october.mine)}, eatbid 값이었다면 ${items(october.won)}`
    });
    await month.click();
    await page.mouse.move(0, 0);
    await expect(month).toHaveAttribute('aria-pressed', 'true');
    await expect(wins).toHaveText([items(october.mine), items(october.won)]);
    await expect(side).toContainText(`10월, 비교한 공고 ${items(october.compared)} 기준`);
    await expect(groups.getByRole('button').first()).toHaveText(
      `eatbid 값만 낙찰${grouped(october.missedWon)}`
    );
    await expect(detail).toHaveAttribute('href', /[?&]m=2026-10/);
    await month.click();
    await page.mouse.move(0, 0);
    await expect(wins).toHaveText([items(year.mine), items(year.won)]);
  });

  test('접힌 곡선에서 달을 누르면 마우스가 머문 채로도 펼친 두 숫자가 누른 달의 것이다', async ({
    page
  }) => {
    const auctions = sourceOf(10);
    const side = frame(page, 'missed').locator('[data-slot="tile-side"]');
    // 칸이 펼쳐지면 멈춘 마우스 밑에 다른 달의 막대가 온다.
    for (const month of ['04', '07', '10']) {
      await openHome(page);
      const { mine, won } = recountMethod(
        auctions.filter(({ day }) => day.startsWith(`2026-${month}`)),
        'selected'
      );
      const point = frame(page, 'missed')
        .getByRole('listitem')
        .filter({ hasText: new RegExp(`^${Number(month)}월까지 `) });
      await point.hover({ force: true });
      await page.mouse.down();
      await page.mouse.up();
      await expect(page).toHaveURL(new RegExp(`m=2026-${month}`));
      await settled(page);
      await expect(side.locator('[data-slot="tile-facts"] dd')).toHaveText([
        items(mine),
        items(won)
      ]);
    }
  });

  test('eatbid 값이었다면 낙찰 표를 자판으로 끝까지 불러오면 초점이 새로 나온 첫 줄로 간다', async ({
    page
  }) => {
    const { missedWon } = recountMethod(sourceOf(10), 'selected');
    await openHome(page, { search: '?open=missed' });
    const rows = sheet(page).getByRole('row');
    const more = sheet(page).getByRole('button', { name: /건 더 보기$/ });
    let read = resultAuctionsPageSize;
    for (; read + resultAuctionsPageSize < missedWon; read += resultAuctionsPageSize) {
      await drawRows(page, read);
      await more.press('Enter');
    }
    await drawRows(page, read);
    await more.press('Enter');
    // 읽기에 실패해도 `더 보기`는 `다시 시도`로 바뀌어 없어진다. 다음 쪽이 없어 단추째 사라진 것만 받는다.
    await expect(sheet(page).getByRole('button', { name: /더 보기$|^다시 시도$/ })).toHaveCount(0);
    await expect(rows.nth(1 + read).getByRole('button')).toBeFocused();
    await drawRows(page, missedWon);
  });

  test('eatbid 값이었다면 낙찰 표를 내리지 않고 `더 보기`를 잇달아 눌러 끝까지 불러와도 초점이 보던 자리의 다음 줄로 간다', async ({
    page
  }) => {
    const { missedWon } = recountMethod(sourceOf(10), 'selected');
    await openHome(page, { search: '?open=missed' });
    const rows = sheet(page).getByRole('row');
    const more = sheet(page).getByRole('button', { name: /건 더 보기$/ });
    await drawRows(page, resultAuctionsPageSize);
    await more.focus();
    // 누르기 직전까지도 줄이 이어 그려진다. 시험이 먼저 세면 그사이 늘어난 줄을 놓치므로, 누른 순간 화면 안에서 센다.
    const table = sheet(page).getByRole('table');
    await table.evaluate((element: HTMLTableElement) => {
      const count = () => element.setAttribute('data-rows-at-press', String(element.rows.length));
      document.addEventListener('click', count, { capture: true });
    });
    let read = resultAuctionsPageSize;
    for (; read < missedWon; read += resultAuctionsPageSize) {
      await expect(more).toBeEnabled();
      const answered = page.waitForResponse((response) => response.url().includes('cursor='));
      await page.keyboard.press('Enter');
      await answered;
    }
    const drawn = Number(await table.getAttribute('data-rows-at-press'));
    const next = rows.nth(drawn).getByRole('button');
    await expect(next).toBeFocused();
    await expect(next).toBeInViewport();
    // 초점 하나를 돌려주려고 건너뛴 줄까지 다 그리면 화면이 멈춘다.
    expect(await rows.count()).toBeLessThan(read - resultAuctionsPageSize);
  });

  test('eatbid 값이었다면 낙찰 표는 보이는 줄과 그다음 한 화면만 먼저 그리고, 방향키로 내려가면 이어 그려 멈추지 않는다', async ({
    page
  }) => {
    await openHome(page, { search: '?open=missed' });
    const rows = sheet(page).getByRole('row');
    await expect(rows.nth(1)).toBeVisible();
    await settled(page);
    // 120줄을 한 번에 그리면 칸을 펼치는 순간 화면이 멈춘다.
    expect(await rows.count()).toBeLessThan(40);
    // 읽기 도구에는 붙은 줄이 아니라 그 묶음의 공고 수(와 머리 한 줄)를 말한다.
    const whole = await sheet(page)
      .getByRole('button', { name: /^eatbid 값만 낙찰/ })
      .innerText();
    await expect(sheet(page).getByRole('table')).toHaveAttribute(
      'aria-rowcount',
      String(1 + Number(whole.replace(/\D/g, '')))
    );
    await rows.nth(1).getByRole('button').focus();
    for (let order = 2; order <= 60; order += 1) {
      await page.keyboard.press('ArrowDown');
      await expect(rows.nth(order).getByRole('button')).toBeFocused();
    }
  });

  test('화면이 바빠 끝에 닿았다는 알림이 앞 알림과 한꺼번에 와도 eatbid 값이었다면 낙찰 표는 이어 그린다', async ({
    page
  }) => {
    // 표 끝을 지켜보는 알림만 붙잡아 뒀다가 쌓인 채로 한 번에 넘긴다.
    await page.addInitScript(() => {
      const held: { entries: IntersectionObserverEntry[]; send: () => void }[] = [];
      const Native = window.IntersectionObserver;
      window.IntersectionObserver = class extends Native {
        constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
          if (options?.rootMargin !== '0px 0px 100% 0px') {
            super(callback, options);
            return;
          }
          const mine = { entries: [] as IntersectionObserverEntry[], send: () => {} };
          super((entries, observer) => {
            mine.entries.push(...entries);
            mine.send = () => callback(mine.entries.splice(0), observer);
          }, options);
          held.push(mine);
        }
      };
      Object.assign(window, {
        heldNow: () => held.at(-1)?.entries.map(({ isIntersecting }) => isIntersecting) ?? [],
        sendHeld: () => held.at(-1)?.send()
      });
    });
    const heldNow = () =>
      page.evaluate(() => (window as unknown as { heldNow: () => boolean[] }).heldNow());
    const sendHeld = () =>
      page.evaluate(() => (window as unknown as { sendHeld: () => void }).sendHeld());
    await openHome(page, { search: '?open=missed' });
    const rows = sheet(page).getByRole('row');
    await expect(rows.nth(1)).toBeVisible();
    // 표 끝이 한 화면 밖으로 나갈 때까지는 알림을 바로 넘긴다.
    await expect(async () => {
      if ((await heldNow()).at(-1)) await sendHeld();
      expect(await heldNow()).toEqual([false]);
    }).toPass();
    const before = await rows.count();
    await rows.last().scrollIntoViewIfNeeded();
    await expect.poll(heldNow).toEqual([false, true]);
    await sendHeld();
    await expect.poll(() => rows.count()).toBeGreaterThan(before);
  });

  test('eatbid 값이었다면 낙찰 칸이 가만히 있는 마우스 아래에서 펼쳐져도 달이 짚이지 않고, 마우스를 움직이거나 키보드로 누르면 그달이 된다', async ({
    page
  }) => {
    await openHome(page, { search: '?open=missed' });
    const side = frame(page, 'missed').locator('[data-slot="tile-side"]');
    const period = side.locator('[data-slot="tile-side-note"]');
    const bar = side.getByRole('button', { name: /^10월 / });
    const { x, y, width, height } = (await bar.boundingBox())!;
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-expanded]')).toHaveCount(0);
    await settled(page);
    // 마우스를 10월 막대가 설 자리에 두고 키보드로 편다. 펼치며 막대가 그 아래로 들어와도 사람은 아무것도 짚지 않았다(#1577).
    await page.mouse.move(x + width / 2, y + height / 2);
    await toggle(page, 'missed').press('Enter');
    await expect(bar).toBeVisible();
    await settled(page);
    await expect(period).toContainText('최근 1년');
    await page.mouse.move(x + width / 2 + 2, y + height / 2);
    await expect(period).toContainText('2026년 10월');
    await page.mouse.move(0, 0);
    await expect(period).toContainText('최근 1년');
    await bar.press('Enter');
    await expect(bar).toHaveAttribute('aria-pressed', 'true');
    await expect(period).toContainText('2026년 10월');
  });

  test('한 곳만 고르면 네 칸이 모두 그 사업장의 숫자로 바뀐다', async ({ page }) => {
    const auctions = enteredBy(sourceOf(10), ['304']);
    await openHome(page, { search: '?biz=304' });
    await expect(page.getByRole('button', { name: /사업장 고르기, 온누리미트/ })).toBeVisible();
    await expect(frame(page, 'results')).toContainText(
      `개찰 ${items(recountMonth(auctions).opened)} 중`
    );
    const { mine, won } = recountMethod(auctions, 'selected');
    await expect(wins(page)).toHaveText([items(mine), items(won)]);
    expect((await totals(page)).toSorted()).toEqual([grouped(mine), grouped(won)].toSorted());
    await expect(frame(page, 'rank')).toContainText(
      exactly(items(recountWinners(auctions)[0]!.count))
    );
  });
});

test('사업장을 골라 공고가 줄어도 접힌 시계는 자리와 크기가 그대로다', async ({ page }) => {
  const placed = () => frame(page, 'clock').locator('[data-slot="dial-ring"]').boundingBox();
  for (const viewport of [LAPTOP, { width: 2560, height: 1305 }]) {
    await page.setViewportSize(viewport);
    await openHome(page);
    const before = await placed();
    await openHome(page, { search: '?biz=304' });
    expect(await placed()).toEqual(before);
  }
});

test('홈을 처음 읽는 동안 다섯 칸에 모두 뼈대가 보인다', async ({ page }) => {
  await signInHome(page, '10-slow');
  await page.goto('/home', { waitUntil: 'commit' });
  for (const { id } of HOME_TILES)
    // 칸이 옆으로 비킬 때만 서는 숨은 뼈대가 함께 있다. 보이는 것이 하나라도 있는지 본다.
    await expect(
      page
        .locator(`[aria-busy="true"] [data-tile="${id}"] [data-slot="skeleton"]`)
        .filter({ visible: true })
        .first(),
      id
    ).toBeVisible();
});

test.describe('손가락', () => {
  test.use({ hasTouch: true });

  test('eatbid 값이었다면 낙찰 칸의 달 막대를 손가락으로 누르면 그달이 골라지고 다시 누르면 풀린다', async ({
    page
  }) => {
    await openHome(page, { search: '?open=missed' });
    const side = frame(page, 'missed').locator('[data-slot="tile-side"]');
    const period = side.locator('[data-slot="tile-side-note"]');
    const bar = side.getByRole('button', { name: /^10월 / });
    await bar.tap();
    await expect(bar).toHaveAttribute('aria-pressed', 'true');
    await expect(period).toContainText('2026년 10월');
    await bar.tap();
    await expect(bar).toHaveAttribute('aria-pressed', 'false');
    await expect(period).toContainText('최근 1년');
  });
});

test.describe('여닫기', () => {
  test('모든 칸이 Esc와 뒤로 가기로 닫히고, 문서 높이와 칸 자리와 흔들림은 그대로다', async ({
    page
  }) => {
    // 칸마다 두 번씩 여닫는다.
    test.slow();
    await openHome(page, { account: '10-quiet' });
    const height = await documentHeight(page);
    const before = await tileBoxes(page);
    const shifts = await watchShifts(page);
    for (const { id } of HOME_TILES) {
      for (const close of [() => page.keyboard.press('Escape'), () => page.goBack()]) {
        await pressTile(page, id);
        await expect(page).toHaveURL(new RegExp(`\\?open=${id}$`));
        await homeReady(page);
        expect(await documentHeight(page), id).toBe(height);
        await close();
        await expect(page.locator('[data-expanded]')).toHaveCount(0);
        await settled(page);
        await expect(toggle(page, id)).toBeFocused();
        expect(await tileBoxes(page), id).toEqual(before);
      }
    }
    expect(await shifts()).toBe(0);
  });

  test('느린 기기에서 칸을 열자마자 뒤로 가도 닫히고, 다시 열고 닫을 수 있다', async ({ page }) => {
    await slowDevice(page);
    await signInHome(page, '10-quiet');
    await page.goto('/home');
    await hydrated(toggle(page, 'results'));
    await pressTile(page, 'results');
    await expect(page).toHaveURL(/\?open=results$/);
    await page.goBack();
    await expect(page.locator('[data-expanded]')).toHaveCount(0);
    await expect(page).toHaveURL(/\/home$/);
    await pressTile(page, 'results');
    await expect(toggle(page, 'results')).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-expanded]')).toHaveCount(0);
  });

  test('새로고침해도 펼친 칸과 고른 사업장이 그대로 열린다', async ({ page }) => {
    await openHome(page, { search: '?biz=304&open=rank' });
    await expect(sheet(page)).toContainText('2026년 12월까지 누적');
    await page.reload();
    await homeReady(page);
    await expect(sheet(page)).toContainText('2026년 12월까지 누적');
    await expect(page).toHaveURL(/biz=304/);
  });
});

test.describe('사업장 고르기', () => {
  test('전체일 때 업체를 누르면 그 업체만 고르고, 주소에 남으며 문서 높이는 그대로다', async ({
    page
  }) => {
    await openHome(page, { account: '10-quiet' });
    const height = await documentHeight(page);
    await page.getByRole('button', { name: /전체 사업장 10곳/ }).click();
    const picker = page.getByRole('dialog', { name: '사업장 고르기' });
    await expect(picker.getByRole('option', { selected: false })).not.toHaveCount(0);
    await expect(picker.locator('[role="option"][aria-checked="true"]')).toHaveCount(1);
    await picker.getByRole('option', { name: '온누리미트' }).click();
    await picker.getByRole('option', { name: '소담축산' }).click();
    await picker.getByRole('button', { name: '적용' }).click();
    await expect(page.getByRole('button', { name: /온누리미트 외 1곳/ })).toBeVisible();
    await expect(page).toHaveURL(/biz=304,310/);
    await homeReady(page);
    expect(await documentHeight(page)).toBe(height);
    await expect(frame(page, 'results')).toContainText(
      `개찰 ${items(recountMonth(enteredBy(sourceOf(10), ['304', '310'])).opened)} 중`
    );
    await page.reload();
    await homeReady(page);
    await expect(page.getByRole('button', { name: /온누리미트 외 1곳/ })).toBeVisible();
    await expect(page).toHaveURL(/biz=304,310/);
  });

  test('사업장이 한 곳이면 고르기 대신 그 이름이 서고, 이 계정의 것이 아닌 사업장이면 칸을 그리지 않는다', async ({
    page
  }) => {
    await openHome(page, { account: '1' });
    await expect(page.getByRole('button', { name: /사업장 고르기/ })).toHaveCount(0);
    await expect(page.getByRole('banner').getByText('해오름푸드')).toBeVisible();
    await page.goto('/home?biz=999');
    await expect(page.locator('[data-slot="board-tile"]')).toHaveCount(0);
    await expect(page.getByRole('button', { name: '다른 계정으로 로그인' })).toBeVisible();
  });
});

test.describe('머리 자리', () => {
  test('고르기는 머리에 글자만 서고 판이 머리 바로 아래에서 시작하며, 좁은 창에서는 고르기가 판 위로 내려온다', async ({
    page
  }) => {
    await openHome(page);
    const head = page.getByRole('banner');
    const main = page.getByRole('main');
    const picker = { name: /사업장 고르기, 전체 사업장 10곳/ };
    const gap = async () => {
      const board = await page.locator('[data-slot="expand-board"]').boundingBox();
      const bar = await page.locator('[data-slot="workspace-header"]').boundingBox();
      return board!.y - (bar!.y + bar!.height);
    };

    for (const width of [1366, 1180, 1024]) {
      await page.setViewportSize({ width, height: 750 });
      await expect(
        head.getByRole('button', picker).getByText('전체 사업장 10곳', { exact: true })
      ).toBeVisible();
      await expect(main.getByRole('button', picker)).toHaveCount(0);
      expect(await gap()).toBeLessThanOrEqual(4);
    }
    await expect(head.getByRole('button', picker)).toHaveCSS('border-top-width', '0px');
    await expect(head).not.toContainText(/요일/);

    await page.setViewportSize({ width: 820, height: 1100 });
    await expect(head.getByRole('button', picker)).toHaveCount(0);
    await expect(main.getByRole('button', picker)).toBeVisible();
  });

  test('업체를 골라 단추의 글이 바뀌어도 머리의 찾기 칸은 움직이지 않는다', async ({ page }) => {
    await openHome(page);
    const search = page.locator('[data-slot="workspace-search"]');
    const before = await search.boundingBox();
    await page.getByRole('button', { name: /전체 사업장 10곳/ }).click();
    const picker = page.getByRole('dialog', { name: '사업장 고르기' });
    await picker.getByRole('option', { name: '온누리미트' }).click();
    await picker.getByRole('option', { name: '소담축산' }).click();
    await picker.getByRole('button', { name: '적용' }).click();
    await expect(page.getByRole('button', { name: /온누리미트 외 1곳/ })).toBeVisible();
    expect(await search.boundingBox()).toEqual(before);
  });
});

test.describe('빈 상황', () => {
  test('등록한 사업장이 없으면 시계 자리에서 등록하고, 펼칠 것은 전국 현황판뿐이다', async ({
    page
  }) => {
    await openHome(page, { account: '0' });
    await expect(page.getByRole('textbox', { name: '사업자등록번호' })).toBeVisible();
    await expect(page.locator('[data-slot="tile-toggle"]')).toHaveCount(1);
    await expect(toggle(page, 'national')).toBeVisible();
  });

  test('넣은 적이 없는 계정도 오늘 마감하는 공고를 모두 세고, 나머지 칸은 무엇이 나올지 말한다', async ({
    page
  }) => {
    const { open, floor88 } = recountDay(3, 'zero');
    await openHome(page, { account: '3-zero' });
    const clock = frame(page, 'clock');
    await expect(clock.locator('[data-slot="tile-number"]')).toHaveText(items(open));
    for (const id of ['results', 'missed'] as const)
      await expect(frame(page, id)).toContainText(/넣은 공고가 개찰되면/);
    // 내 순위가 없으면 그 자리에 공개된 전국 순위가 선다(#1182).
    await expect(frame(page, 'rank')).toContainText('오늘 전국 1위');
    await pressTile(page, 'clock');
    await expect(dayLines(page)).toContainText(`하한율 88%${items(floor88)}`);
  });

  test('오늘 남은 마감이 없으면 다음 마감일의 첫 마감 시각과 그날의 공고를 값 상태로 나눠 보인다', async ({
    page
  }) => {
    const { open, floor88, notComputed, nextHour, atNext } = recountDay(
      10,
      'tomorrow',
      '2026-12-24'
    );
    await openHome(page, { account: '10-tomorrow' });
    const clock = frame(page, 'clock');
    await expect(clock).toContainText(`내일 ${nextHour}시`);
    await expect(clock).toContainText(`12월 24일 목요일, ${items(atNext)}`);
    await expect(clock).toContainText('오늘 남은 마감이 없어요');
    await expect(clock.locator('[data-slot="tile-title"]')).toHaveText('내일 넣을 공고');
    await expect(clock.locator('[data-slot="tile-number"]')).toHaveText(items(open));
    await pressTile(page, 'clock');
    await expect(clock.getByRole('heading', { level: 2 })).toHaveText(
      `내일 넣을 공고 ${items(open)}`
    );
    await expect(dayLines(page)).toHaveText(
      `eatbid 추천${items(open - floor88 - notComputed)}계산 전${items(notComputed)}하한율 88%${items(floor88)}`
    );
  });

  test('오늘 결과를 하나도 못 읽었으면 낙찰 0건이라 하지 않고 마지막으로 수집한 시각을 말한다', async ({
    page
  }) => {
    await openHome(page, { account: '3-off-stalled' });
    const clock = frame(page, 'clock');
    await expect(clock.locator('[data-slot="day-note"]')).toHaveText(/마지막 수집 어제 \d+:\d+/);
    await expect(clock).not.toContainText('낙찰');
    await pressTile(page, 'clock');
    await expect(dayLines(page)).toContainText('명단 나오기 전');
    await expect(dayLines(page)).toContainText(/마지막 수집어제 \d+:\d+/);
    await expect(dayLines(page)).not.toContainText('낙찰');
  });

  test('오늘 개찰이 모두 끝나면 칸의 이름이 오늘 결과로 바뀌고, 못 읽은 결과를 낙찰 없음이라 하지 않는다', async ({
    page
  }) => {
    await page.clock.install();
    await openHome(page, { account: '3-usual-stalled' });
    const clock = frame(page, 'clock');
    await expect(clock).toContainText('다음 마감까지');
    await page.clock.fastForward('08:00:00');
    await expect(clock).toContainText('오늘 결과');
    await expect(clock).not.toContainText('낙찰 없음');
  });

  test('크롬 확장을 연결하지 않은 계정에는 넣은 공고가 언제 나오는지 말하고, 넣을 공고와 나온 결과는 그대로 센다', async ({
    page
  }) => {
    const { open, resulted } = recountDay(10, 'off');
    await openHome(page, { account: '10-off' });
    const clock = frame(page, 'clock');
    await expect(clock).toContainText('넣은 공고는 크롬 확장을 연결하면 개찰 전에도 나와요');
    await expect(clock.locator('[data-slot="tile-number"]')).toHaveText(items(open));
    await pressTile(page, 'clock');
    await expect(dayLines(page)).toContainText(`결과 나옴${items(resulted)}`);
    await expect(clock.getByRole('heading', { level: 2 })).toHaveText(
      `오늘 넣을 공고 ${items(open)}`
    );
    await expect(clock).toContainText('넣은 공고는 크롬 확장을 연결하면 개찰 전에도 나와요');
  });
});

test.describe('창 크기 열한 가지', () => {
  for (const account of ['10', '3', '1']) {
    for (const open of ['', ...HOME_TILES.map(({ id }) => id)]) {
      test(`사업장 ${account}곳 계정의 ${open === '' ? '닫힌 판' : `${open} 펼침`}에 넘침·겹침·잘림·작은 글자가 없다`, async ({
        page
      }) => {
        await openHome(page, { account, search: open === '' ? '' : `?open=${open}` });
        for (const size of WINDOW_SIZES) {
          await page.setViewportSize(size);
          await settled(page);
          await expectWindowFit(page, `${size.width}×${size.height}`);
        }
      });
    }
  }

  test('누를 수 있는 것은 모두 손 모양 커서다', async ({ page }) => {
    // 칸마다 홈을 새로 연다.
    test.slow();
    for (const { id } of HOME_TILES) {
      await openHome(page, { search: `?open=${id}` });
      const cursors = await page
        .locator('[data-slot="expand-board"]')
        .locator('button:not(:disabled), a')
        .evaluateAll((all) =>
          all
            .map((element) => [getComputedStyle(element).cursor, element.textContent?.trim()])
            .filter(([cursor]) => cursor !== 'pointer')
        );
      expect(cursors, id).toEqual([]);
    }
  });
});
