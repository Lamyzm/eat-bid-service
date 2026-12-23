/**
 * @module 책임: 새 홈(`/home`, #1179)의 내 칸 넷을 실제 브라우저에서 열어, 화면 숫자가 원천 줄과 맞는지와 여닫기·사업장 고르기·새 결과 확인·빈 상황·실제 창
 * 열한 가지에서의 넘침을 확인한다. 숫자는 가짜 응답을 만든 함수가 아니라 따로 적은 규칙(`support/home/recount.ts`)으로 다시 센다.
 */
import { expect, test } from '@playwright/test';

import {
  documentHeight,
  frame,
  HOME_TILES,
  homeReady,
  openHome,
  settled,
  sheet,
  tileBoxes,
  toggle,
  signInHome,
  watchShifts
} from './support/home/home-page';
import {
  enteredBy,
  recountMethod,
  recountMonth,
  recountToday,
  recountWinners
} from './support/home/recount';
import { homeAccountSource } from './support/my-home-fixture';
import { expectWindowFit, WINDOW_SIZES } from './support/window-fit';

const LAPTOP = { width: 1366, height: 633 } as const;
const sourceOf = (count: number) =>
  homeAccountSource({ key: 'recount', count, scene: 'usual' }).auctions;
const grouped = (count: number) => count.toLocaleString('ko-KR');
const items = (count: number) => `${grouped(count)}건`;

/** 만 원 단위로 반올림한다: 17억 1,250만 5,057원 → `17억 1,251만 원`. */
function roughWon(amount: number): string {
  const man = Math.round(amount / 10_000);
  const eok = Math.floor(man / 10_000);
  return `${eok === 0 ? '' : `${eok}억 `}${grouped(man % 10_000)}만 원`;
}

/** 확인한 결과는 계정에 남으므로 시험마다, 다시 돌릴 때마다 새 계정을 쓴다. */
const freshAccount = () => `10-usual-${crypto.randomUUID().slice(0, 8)}`;

test.use({ viewport: LAPTOP });

test.describe('화면 숫자', () => {
  test('사업장 10곳 계정의 네 칸 숫자가 원천 줄에서 다시 센 값과 같다', async ({ page }) => {
    const auctions = sourceOf(10);
    await openHome(page);

    const today = recountToday(auctions);
    await expect(frame(page, 'clock')).toContainText(`${today.nextHour}:00에 ${today.atNext}건`);

    const month = recountMonth(auctions);
    const results = frame(page, 'results');
    await expect(results.locator('[data-slot="tile-number"]')).toHaveText(items(month.won));
    await expect(results).toContainText(`개찰 ${items(month.opened)} 중`);
    await expect(results).toContainText(`하한 위 ${month.above}`);
    await expect(results).toContainText(`하한미달 ${month.below}`);

    const year = recountMethod(auctions, 'selected');
    const missed = frame(page, 'missed');
    await expect(missed.locator('[data-slot="tile-number"]')).toHaveText(items(year.missedWon));
    await expect(missed).toContainText(`낙찰받지 못한 공고 ${items(year.missed)} 중`);
    await expect(missed).toContainText(`낙찰 금액 ${roughWon(year.missedAmount)}`);

    const [first, second] = recountWinners(auctions);
    await expect(frame(page, 'rank')).toContainText(`내가 넣은 공고에서 ${items(first!.count)}`);
    await expect(frame(page, 'rank')).toContainText(`${second!.count}`);
  });

  test('놓쳤지만 칸을 펼친 표의 방식마다 낙찰·견준 공고·놓친 가운데 낙찰이 원천과 같다', async ({
    page
  }) => {
    const auctions = sourceOf(10);
    await openHome(page, { search: '?open=missed' });
    const row = (name: string) => frame(page, 'missed').getByRole('row', { name });
    const selected = recountMethod(auctions, 'selected');
    await expect(row('내가 넣은 값')).toContainText(items(selected.compared));
    await expect(row('내가 넣은 값')).toContainText(items(selected.mine));
    for (const [name, method] of [
      ['eatbid 추천', 'selected'],
      ['eatbid K2', 'k2'],
      ['eatbid B0', 'b0'],
      ['eatbid V6', 'v6']
    ] as const) {
      const counted = recountMethod(auctions, method);
      for (const text of [items(counted.compared), items(counted.won), items(counted.missedWon)])
        await expect(row(name), `${name} ${text}`).toContainText(text);
    }
  });

  test('한 곳만 고르면 네 칸이 모두 그 사업장의 숫자로 바뀐다', async ({ page }) => {
    const auctions = enteredBy(sourceOf(10), ['304']);
    await openHome(page, { search: '?biz=304' });
    await expect(page.getByRole('button', { name: /사업장 고르기, 온누리미트/ })).toBeVisible();
    await expect(frame(page, 'results')).toContainText(
      `개찰 ${items(recountMonth(auctions).opened)} 중`
    );
    await expect(frame(page, 'missed').locator('[data-slot="tile-number"]')).toHaveText(
      items(recountMethod(auctions, 'selected').missedWon)
    );
    await expect(frame(page, 'rank')).toContainText(items(recountWinners(auctions)[0]!.count));
  });
});

test.describe('여닫기', () => {
  test('여섯 칸 모두 Esc와 뒤로 가기로 닫히고, 문서 높이와 칸 자리와 흔들림은 그대로다', async ({
    page
  }) => {
    await openHome(page, { account: '10-quiet' });
    const height = await documentHeight(page);
    const before = await tileBoxes(page);
    const shifts = await watchShifts(page);
    for (const { id } of HOME_TILES) {
      for (const close of [() => page.keyboard.press('Escape'), () => page.goBack()]) {
        await toggle(page, id).click();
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

  test('사업장이 한 곳이면 고르기가 없고, 이 계정의 것이 아닌 사업장이면 칸을 그리지 않는다', async ({
    page
  }) => {
    await openHome(page, { account: '1' });
    await expect(page.getByRole('button', { name: /사업장 고르기/ })).toHaveCount(0);
    await page.goto('/home?biz=999');
    await expect(page.locator('[data-slot="board-tile"]')).toHaveCount(0);
    await expect(page.getByRole('button', { name: '다른 계정으로 로그인' })).toBeVisible();
  });
});

test.describe('머리 자리', () => {
  test('날짜와 고르기는 머리에 서고 판이 머리 바로 아래에서 시작하며, 좁아지면 날짜부터 빠지고 더 좁으면 판 위로 내려온다', async ({
    page
  }) => {
    await openHome(page);
    const head = page.getByRole('banner');
    const main = page.getByRole('main');
    const now = '12월 23일 수요일 11:24';
    const picker = { name: /사업장 고르기, 전체 사업장 10곳/ };
    const gap = async () => {
      const board = await page.locator('[data-slot="expand-board"]').boundingBox();
      const bar = await page.locator('[data-slot="workspace-header"]').boundingBox();
      return board!.y - (bar!.y + bar!.height);
    };

    await expect(head.getByText(now)).toBeVisible();
    await expect(head.getByRole('button', picker)).toBeVisible();
    await expect(main.getByRole('button', picker)).toHaveCount(0);
    expect(await gap()).toBeLessThanOrEqual(4);

    await page.setViewportSize({ width: 1180, height: 750 });
    await expect(head.getByRole('button', picker)).toBeVisible();
    await expect(head.getByText(now)).toBeHidden();
    expect(await gap()).toBeLessThanOrEqual(4);

    await page.setViewportSize({ width: 820, height: 1100 });
    await expect(head.getByRole('button', picker)).toHaveCount(0);
    await expect(main.getByRole('button', picker)).toBeVisible();
    await expect(main.getByText(now)).toBeVisible();
  });

  test('업체를 골라 단추의 글이 바뀌어도 머리의 찾기 칸은 움직이지 않는다', async ({ page }) => {
    await openHome(page);
    // 계정 자리는 세션을 읽는 동안 글이 더 길다. 다 읽은 뒤의 자리에서 견준다.
    await expect(page.getByRole('banner').getByText('내 계정')).toBeVisible();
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
    await expect(sheet(page).getByText('새 결과', { exact: true }).first()).toBeVisible();
    await page.keyboard.press('Escape');
    await settled(page);
    await expect(badge).toHaveCount(0);
    expect(await tileBoxes(page)).toEqual(before);
    await page.reload();
    await homeReady(page);
    await expect(badge).toHaveCount(0);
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
});

test.describe('보는 동안 들어온 결과', () => {
  test('수집 표지가 새 결과를 가리키면 새로고침 없이 숫자를 다시 읽고 칸은 움직이지 않는다', async ({
    page
  }) => {
    /** 가짜 홈 응답이 센 build다. */
    const counted = '40';
    let buildId = counted;
    let homeReads = 0;
    await page.route('**/api/v1/intake/status*', async (route) => {
      const response = await route.fetch();
      const status = await response.json();
      const visible = { ...status.visible, roundSummaryBuildId: buildId };
      await route.fulfill({ response, json: { ...status, visible } });
    });
    await page.route('**/api/v2/me/home*', async (route) => {
      homeReads += 1;
      const response = await route.fetch();
      const home = await response.json();
      home.basis.roundSummaryBuildId = buildId;
      home.thisMonth.figures.won += 1;
      await route.fulfill({ response, json: home });
    });
    const firstStatus = page.waitForResponse('**/api/v1/intake/status*');
    await openHome(page, { account: freshAccount() });
    await firstStatus;
    const { won } = recountMonth(sourceOf(10));
    await expect(frame(page, 'results')).toContainText(items(won));
    const before = await tileBoxes(page);
    const lookAgain = () =>
      page.evaluate(() => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })));

    const sameStatus = page.waitForResponse('**/api/v1/intake/status*');
    await lookAgain();
    await sameStatus;
    await settled(page);
    expect(homeReads).toBe(0);

    buildId = '41';
    const shifts = await watchShifts(page);
    await lookAgain();
    await expect(frame(page, 'results')).toContainText(items(won + 1));
    expect(homeReads).toBe(1);
    expect(await tileBoxes(page)).toEqual(before);
    expect(await shifts()).toEqual(0);
  });
});

test.describe('펼친 칸 안에서 하는 일', () => {
  test('시계의 시각을 누르면 그 시간대 공고가 나온다', async ({ page }) => {
    const at = recountToday(sourceOf(10)).at;
    await openHome(page, { search: '?open=clock' });
    await page.getByRole('button', { name: `11시 ${at(11)}건` }).click();
    await expect(sheet(page).getByRole('heading')).toHaveText(`11:00 개찰 ${at(11)}건`);
    await page.getByRole('button', { name: `9시 ${at(9)}건` }).focus();
    await page.keyboard.press('Enter');
    await expect(sheet(page).getByRole('heading')).toHaveText(`09:00 개찰 ${at(9)}건`);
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
    await expect(sheet(page).locator('[data-slot="value-track"]')).not.toHaveCount(0);
    await expect(sheet(page).getByRole('listitem')).toHaveCount(count);
  });

  test('놓쳤지만 칸에서 방식을 바꾸면 공고 목록이 바뀌고, 공고를 누르면 값 자가 그 공고로 바뀐다', async ({
    page
  }) => {
    await openHome(page, { search: '?open=missed' });
    const left = frame(page, 'missed');
    await left
      .getByRole('row', { name: /eatbid B0/ })
      .getByRole('button')
      .click();
    await expect(left.getByRole('row', { name: /eatbid B0/ }).getByRole('button')).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await homeReady(page);
    await expect(sheet(page)).toContainText('eatbid B0');
    const second = sheet(page).getByRole('row').nth(2).getByRole('button');
    const school = (await second.textContent())?.trim() ?? '';
    await second.click();
    await expect(sheet(page).getByRole('heading')).toContainText(school);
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
});

test.describe('빈 상황과 실패', () => {
  test('등록한 사업장이 없으면 시계 자리에서 등록하고, 펼칠 것은 전국 칸 둘뿐이다', async ({
    page
  }) => {
    await openHome(page, { account: '0' });
    await expect(page.getByRole('textbox', { name: '사업자등록번호' })).toBeVisible();
    await expect(page.locator('[data-slot="tile-toggle"]')).toHaveCount(2);
    for (const id of ['openings', 'notices'] as const) await expect(toggle(page, id)).toBeVisible();
  });

  test('넣은 공고가 없으면 0건과 넣을 공고 링크를 보이고, 다음 개찰이 내일이면 내일 시각을 말한다', async ({
    page
  }) => {
    await openHome(page, { account: '3-zero' });
    await expect(frame(page, 'clock')).toContainText('0건');
    await expect(frame(page, 'clock').getByRole('link', { name: '넣을 공고 보기' })).toBeVisible();
    await openHome(page, { account: '10-tomorrow' });
    await expect(frame(page, 'clock')).toContainText(/내일 \d+시/);
    await expect(frame(page, 'clock')).toContainText(/모두 \d+건/);
  });

  test('홈 집계만 끊기면 그 칸들만 다시 시도를 내고 순위 칸은 그대로 선다', async ({ page }) => {
    await signInHome(page, '10-down');
    await page.goto('/home');
    await expect(page.getByRole('button', { name: '다시 시도' })).toHaveCount(3, {
      timeout: 15_000
    });
    await expect(frame(page, 'rank')).toContainText('가나푸드');
  });
});

test.describe('창 크기 열한 가지', () => {
  for (const account of ['10', '1']) {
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
