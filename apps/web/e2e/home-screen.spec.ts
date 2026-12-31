/**
 * @module 책임: 새 홈(`/home`, #1179)의 내 칸 넷을 실제 브라우저에서 열어, 화면 숫자가 원천 줄과 맞는지와 여닫기·사업장 고르기·머리 자리·빈 상황·실제 창
 * 열한 가지에서의 넘침을 확인한다. 펼친 칸 안에서 하는 일은 `home-tiles.spec.ts`가 본다. 숫자는 가짜 응답을 만든 함수가 아니라 따로 적은 규칙(`support/home/recount.ts`)으로 다시 센다.
 */
import { expect, test } from '@playwright/test';

import {
  documentHeight,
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
  recountMethod,
  recountMonth,
  recountToday,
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
    await expect(results.locator('[data-slot="tile-legend"]')).toHaveText(
      `낙찰 ${month.won}하한 위 ${month.above}하한미달 ${month.below}`
    );

    const year = recountMethod(auctions, 'selected');
    const missed = frame(page, 'missed');
    await expect(missed.locator('[data-slot="tile-number"]')).toHaveText(items(year.missedWon));
    await expect(missed).toContainText(`최근 1년 낙찰받지 못한 공고 ${items(year.missed)} 중`);
    await expect(missed).toContainText(`낙찰 금액 ${roughWon(year.missedAmount)}`);

    const [first, second] = recountWinners(auctions);
    const rank = frame(page, 'rank');
    await expect(rank).toContainText(`최근 1년 내가 넣은 공고에서 ${items(first!.count)}`);
    await expect(rank.getByRole('listitem').first()).toContainText(exactly(second!.count));
  });

  test('놓쳤지만 칸의 자세히 보기는 고른 사업장 그대로 결과를 연다(#1403)', async ({ page }) => {
    await openHome(page, { search: '?open=missed&biz=304,310' });
    const link = frame(page, 'missed').getByRole('link', { name: '결과 화면에서 자세히 보기' });
    await expect(link).toHaveAttribute('href', '/results?open=model&biz=304%2C310');
  });

  test('놓쳤지만 칸의 자세히 보기로 간 결과에서 값마다의 표가 보인다(#1355)', async ({ page }) => {
    await openHome(page, { search: '?open=missed' });
    await frame(page, 'missed').getByRole('link', { name: '결과 화면에서 자세히 보기' }).click();
    // 개발 서버는 결과 화면을 처음 열 때 화면을 짓느라 몇 초 걸린다.
    await page.waitForURL(/\/results\?open=model/, { timeout: 30_000 });
    // 홈에서 받은 CSS는 화면을 옮겨도 남는다. 홈의 규칙이 결과의 표를 숨기면 이 머리를 찾지 못한다.
    const model = page.locator('#main-content [data-tile="model"]');
    await expect(model.getByRole('columnheader', { name: '낙찰 금액' })).toBeVisible();
  });

  test('놓쳤지만 칸을 펼치면 건수와 금액과 두 막대의 합이 원천과 같고, 달을 누르면 그달의 건수로 바뀐다', async ({
    page
  }) => {
    const auctions = sourceOf(10);
    await openHome(page, { search: '?open=missed' });
    const side = frame(page, 'missed').locator('[data-slot="tile-side"]');
    const year = recountMethod(auctions, 'selected');
    await expect(side).toContainText(exactly(items(year.missedWon)));
    await expect(side).toContainText(`낙찰 금액${roughWon(year.missedAmount)}`);
    await expect(side).toContainText(`내 낙찰 ${items(year.mine)}`);
    await expect(side).toContainText(`eatbid 추천 ${items(year.won)}`);
    await expect(side).toContainText(`내가 넣은 공고 ${items(year.compared)} 기준`);
    await expect(side.getByRole('link', { name: '결과 화면에서 자세히 보기' })).toHaveAttribute(
      'href',
      '/results?open=model'
    );

    const october = recountMethod(
      auctions.filter(({ day }) => day.startsWith('2026-10')),
      'selected'
    );
    const month = side.getByRole('button', {
      name: `10월 내 낙찰 ${items(october.mine)}, eatbid 추천 ${items(october.won)}`
    });
    await month.click();
    await page.mouse.move(0, 0);
    await expect(month).toHaveAttribute('aria-pressed', 'true');
    await expect(side.locator('[data-slot="tile-legend"]')).toHaveText(
      `내 낙찰 ${items(october.mine)}eatbid 추천 ${items(october.won)}10월`
    );
    await month.click();
    await page.mouse.move(0, 0);
    await expect(side.locator('[data-slot="tile-legend"]')).toContainText('최근 1년');
  });

  test('놓쳤지만 칸이 가만히 있는 마우스 아래에서 펼쳐져도 달이 짚이지 않고, 마우스를 움직이거나 키보드로 누르면 그달이 된다', async ({
    page
  }) => {
    await openHome(page, { search: '?open=missed' });
    const side = frame(page, 'missed').locator('[data-slot="tile-side"]');
    const period = side.locator('[data-slot="pair-period"]');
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
    await expect(period).toHaveText('최근 1년');
    await page.mouse.move(x + width / 2 + 2, y + height / 2);
    await expect(period).toHaveText('10월');
    await page.mouse.move(0, 0);
    await expect(period).toHaveText('최근 1년');
    await bar.press('Enter');
    await expect(bar).toHaveAttribute('aria-pressed', 'true');
    await expect(period).toHaveText('10월');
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
    await expect(frame(page, 'rank')).toContainText(
      exactly(items(recountWinners(auctions)[0]!.count))
    );
  });
});

test.describe('손가락', () => {
  test.use({ hasTouch: true });

  test('놓쳤지만 칸의 달 막대를 손가락으로 누르면 그달이 골라지고 다시 누르면 풀린다', async ({
    page
  }) => {
    await openHome(page, { search: '?open=missed' });
    const side = frame(page, 'missed').locator('[data-slot="tile-side"]');
    const period = side.locator('[data-slot="pair-period"]');
    const bar = side.getByRole('button', { name: /^10월 / });
    await bar.tap();
    await expect(bar).toHaveAttribute('aria-pressed', 'true');
    await expect(period).toHaveText('10월');
    await bar.tap();
    await expect(bar).toHaveAttribute('aria-pressed', 'false');
    await expect(period).toHaveText('최근 1년');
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
    await toggle(page, 'results').click();
    await expect(page).toHaveURL(/\?open=results$/);
    await page.goBack();
    await expect(page.locator('[data-expanded]')).toHaveCount(0);
    await expect(page).toHaveURL(/\/home$/);
    await toggle(page, 'results').click();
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

  test('넣은 적이 없는 계정은 0건과 넣을 공고 링크를 보이고, 나머지 칸은 무엇이 나올지 말한다', async ({
    page
  }) => {
    await openHome(page, { account: '3-zero' });
    await expect(frame(page, 'clock')).toContainText('0건');
    await expect(frame(page, 'clock').getByRole('link', { name: '넣을 공고 보기' })).toBeVisible();
    for (const id of ['results', 'missed'] as const)
      await expect(frame(page, id)).toContainText(/넣은 공고가 개찰되면/);
    // 내 순위가 없으면 그 자리에 공개된 전국 순위가 선다(#1182).
    await expect(frame(page, 'rank')).toContainText('오늘 전국 낙찰 1위');
  });

  test('다음 개찰이 내일이면 큰 글은 그 시각을, 아래 글은 그 시각의 건수를, 펼친 제목은 내일 모두 몇 건인지를 말한다', async ({
    page
  }) => {
    const tomorrow = sourceOf(10, 'tomorrow').filter((auction) => auction.day === '2026-12-24');
    const first = Math.min(...tomorrow.map((auction) => auction.hour));
    const atFirst = tomorrow.filter((auction) => auction.hour === first).length;
    await openHome(page, { account: '10-tomorrow' });
    const clock = frame(page, 'clock');
    await expect(clock).toContainText(`내일 ${first}시`);
    await expect(clock).toContainText(`${String(first).padStart(2, '0')}:00에 ${items(atFirst)}`);
    await toggle(page, 'clock').click();
    await expect(clock.getByRole('heading', { level: 2 })).toHaveText(
      `내일 내 공고 ${items(tomorrow.length)}`
    );
  });

  test('확장을 연결하지 않은 계정에서 오늘 결과를 하나도 못 읽었으면 0건이라 하지 않고, 오늘 개찰이 없는 날에는 0건이라 한다', async ({
    page
  }) => {
    const middle = frame(page, 'clock').locator('[data-slot="tile-figure"]');
    await openHome(page, { account: '3-off-stalled' });
    await expect(middle).toContainText('–건수 모름오늘 나온 결과');
    await expect(middle).not.toContainText('0건');
    await openHome(page, { account: '3-off-holiday' });
    await expect(middle).toContainText(exactly('0건오늘 나온 결과'));
  });

  test('오늘 개찰이 모두 끝났는데 결과를 하나도 못 읽었으면 펼친 목록의 머리에 들어온 결과가 없다고 쓴다', async ({
    page
  }) => {
    await page.clock.install();
    await openHome(page, { account: '3-usual-stalled' });
    await toggle(page, 'clock').click();
    const list = frame(page, 'clock');
    await expect(list).toContainText(/다음 개찰 \d+:\d+/);
    await page.clock.fastForward('08:00:00');
    await expect(list).toContainText('들어온 결과가 아직 없어요');
    await expect(list).not.toContainText('결과는 아직 안 나왔어요');
  });

  test('크롬 확장을 연결하지 않은 계정은 오늘 나온 결과를 세고 확장을 연결하라고 안내한다', async ({
    page
  }) => {
    const today = sourceOf(10, 'off').filter(
      ({ day, stage }) => day === '2026-12-23' && stage !== 'roster-pending'
    );
    await openHome(page, { account: '10-off' });
    const clock = frame(page, 'clock');
    await expect(clock).toContainText('오늘 내 결과');
    await expect(clock).toContainText(exactly(items(today.length)));
    await expect(clock).toContainText('크롬 확장을');
    await toggle(page, 'clock').click();
    await expect(clock.getByRole('heading', { level: 2 })).toHaveText(
      `오늘 나온 내 결과 ${items(today.length)}`
    );
    const beads = clock.getByRole('button', { name: /^\d+시 \d+건, 결과 나옴$/ });
    await expect(beads.first()).toBeVisible();
    const counts = await beads.evaluateAll((all) =>
      all.map((bead) => Number(/시 (\d+)건/.exec(bead.getAttribute('aria-label') ?? '')?.[1]))
    );
    expect(counts.reduce((sum, count) => sum + count, 0)).toBe(today.length);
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
