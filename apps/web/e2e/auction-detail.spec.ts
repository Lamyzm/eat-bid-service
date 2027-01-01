/**
 * @module 책임: 새 공고 상세(`/auctions/[auctionId]`, #1181·#1183)를 실제 브라우저에서 열어 칸 다섯의 여닫기와 자판, 뒤로 가기, 개찰 단계마다의 첫 칸, 명단 도착, 이용권과
 * 사업장이 없는 계정, 읽지 못한 칸, 머리의 창 둘과 보고서를 확인한다. 창 크기마다의 넘침은 `auction-detail-fit.spec.ts`가 잰다. 학교, 업체, 숫자는 모두 지어낸 것이다.
 */
import { expect, test, type Page } from '@playwright/test';

import {
  arriveRoster,
  DETAIL_TILES,
  header,
  leadNumber,
  NOTICE,
  openNotice,
  opened,
  pickStanding,
  pressTile,
  resetRoster,
  sheet,
  standingValue,
  tile,
  toggle,
  type DetailTileId
} from './support/auction-board/board-page';
import { settled, tileBoxes, watchShifts } from './support/home/home-page';
import { collectConsoleErrors, expectNoComputedGreen } from './support/screen-checks';

const LAPTOP = { width: 1366, height: 633 } as const;
const expanded = (page: Page) => page.locator('[data-slot="board-tile"][data-expanded]');

test.use({ viewport: LAPTOP });

test.describe('칸 여닫기', () => {
  test('칸 다섯이 이름대로 서고 콘솔 오류와 초록이 없으며 펼쳐도 문서 높이가 그대로다', async ({
    page
  }) => {
    // 셸의 세션 hook이 읽는 주소다. 시험용 서버는 재현하지 않아 404가 콘솔 오류로 남으므로 로그인하지 않은 답을 준다.
    await page.route('**/api/auth/get-session', (route) => route.fulfill({ json: null }));
    const console = collectConsoleErrors(page);
    await openNotice(page, NOTICE.opened);
    await expect(page.getByRole('heading', { name: '가온중학교', level: 1 })).toBeVisible();
    const names: Readonly<Record<DetailTileId, string>> = {
      roster: '해오름푸드',
      past: '이 학교 지난 낙찰',
      region: '경남 육류 낙찰률',
      rec: '해오름푸드 최근 1년',
      firms: '이 학교 최다 낙찰'
    };
    for (const id of DETAIL_TILES) await expect(tile(page, id)).toContainText(names[id]);
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    for (const id of DETAIL_TILES) {
      await pressTile(page, id);
      await opened(page, id);
      await expect(page).toHaveURL(new RegExp(`open=${id}`));
      await expectNoComputedGreen(page);
      expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(height);
      await toggle(page, id).click();
      await expect(expanded(page)).toHaveCount(0);
      await settled(page);
    }
    console.expectNone();
  });

  test('자판으로 열고 Esc로 닫으면 연 단추로 돌아오고, 뒤로 가기는 칸만 닫는다', async ({
    page
  }) => {
    await openNotice(page, NOTICE.opened);
    const before = await tileBoxes(page);
    await toggle(page, 'past').focus();
    await page.keyboard.press('Enter');
    await opened(page, 'past');
    await page.keyboard.press('Escape');
    await expect(expanded(page)).toHaveCount(0);
    await expect(toggle(page, 'past')).toBeFocused();
    await settled(page);
    expect(await tileBoxes(page)).toEqual(before);

    await toggle(page, 'region').click();
    await opened(page, 'region');
    await page.goBack();
    await expect(expanded(page)).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`/auctions/${NOTICE.opened}$`));
    await page.goForward();
    await opened(page, 'region');
    await page.reload();
    await opened(page, 'region');
  });

  test('명단 점이 옮겨 가는 도중에 닫고 다시 열어도 마지막 누름대로 서고 다른 글이 밀리지 않는다', async ({
    page
  }) => {
    await openNotice(page, NOTICE.opened);
    const shifts = await watchShifts(page);
    await pressTile(page, 'roster');
    await expect(page.locator('[data-flying]')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await pressTile(page, 'roster');
    await opened(page, 'roster');
    expect(await shifts()).toBe(0);
    await expect(tile(page, 'roster').getByRole('table')).toContainText('한들식품');
  });

  test('마우스를 올려 둔 채 명단 칸을 닫으면 점이 다 내려앉은 뒤에 칸이 떠오른다', async ({
    page
  }) => {
    await openNotice(page, NOTICE.opened);
    await pressTile(page, 'roster');
    await opened(page, 'roster');
    await tile(page, 'roster').evaluate((element) => {
      const lifts: { readonly flying: boolean; readonly lift: string }[] = [];
      Object.assign(window, { tileLifts: lifts });
      const look = () => {
        const flying = element.closest('[data-flying]') !== null;
        lifts.push({ flying, lift: getComputedStyle(element).translate });
        requestAnimationFrame(look);
      };
      look();
    });
    await page.keyboard.press('Escape');
    // 칸은 떠올라 있고, 그 전에 점이 나는 동안에는 제자리였다.
    await expect(tile(page, 'roster')).toHaveCSS('translate', '0px -3px');
    const flights = await page.evaluate(() =>
      (
        window as unknown as { tileLifts: { readonly flying: boolean; readonly lift: string }[] }
      ).tileLifts
        .filter(({ flying }) => flying)
        .map(({ lift }) => lift)
    );
    expect(flights.length).toBeGreaterThan(5);
    expect(flights.filter((lift) => lift !== 'none' && lift !== '0px')).toEqual([]);
  });
});

test.describe('명단 칸', () => {
  test('기준 사업장을 바꾸면 등수와 펼친 명단의 내 줄이 그 사업장으로 바뀐다', async ({ page }) => {
    await openNotice(page, NOTICE.opened);
    // 숫자가 구르는 도중에도 화면 낭독이 읽는 값을 본다.
    await expect(leadNumber(page)).toMatchAriaSnapshot('- paragraph: 2등');
    await pickStanding(page, '들꽃축산');
    await expect(page).toHaveURL(/biz=302/);
    await expect(leadNumber(page)).toMatchAriaSnapshot('- paragraph: 4등');
    await pressTile(page, 'roster');
    await opened(page, 'roster');
    await expect(
      tile(page, 'roster').getByRole('table').getByRole('button', { pressed: true })
    ).toHaveText('들꽃축산');
  });

  test('돋보기는 방향키로 움직이고, 명단의 업체를 누르면 그 값으로 간다', async ({ page }) => {
    await openNotice(page, NOTICE.opened, { open: 'roster' });
    const lens = tile(page, 'roster').getByRole('slider', { name: '돋보기 위치' });
    const first = Number(await lens.getAttribute('aria-valuenow'));
    await lens.focus();
    await page.keyboard.press('ArrowRight');
    await expect
      .poll(async () => Number(await lens.getAttribute('aria-valuenow')))
      .toBeGreaterThan(first);
    await tile(page, 'roster')
      .getByRole('button', { name: /한들식품/ })
      .click();
    await expect(lens).toHaveAttribute('aria-valuetext', '88.619%');
  });
});

test.describe('그림의 열 고르기', () => {
  for (const [id, name, chart] of [
    ['past', '공고 고르기', null],
    ['region', '달 고르기', '월 평균선']
  ] as const)
    test(`${name}는 마우스가 그림 위에 멈춰 있어도 방향키를 누를 때마다 한 열씩 간다`, async ({
      page
    }) => {
      await openNotice(page, NOTICE.opened, { open: id });
      if (chart !== null) await tile(page, id).getByRole('radio', { name: chart }).click();
      const columns = tile(page, id).getByRole('slider', { name });
      await expect(columns).toBeVisible();
      const spot = await tile(page, id).locator('[data-slot="column-scroller"]').boundingBox();
      if (spot === null) throw new Error('그림이 화면에 없다');
      await columns.focus();
      await page.mouse.move(spot.x + spot.width * 0.7, spot.y + 40);
      const last = await columns.getAttribute('max');
      await expect(columns).not.toHaveAttribute('aria-valuenow', last ?? '');
      const pointed = Number(await columns.getAttribute('aria-valuenow'));
      for (const back of [1, 2, 3]) {
        await page.keyboard.press('ArrowLeft');
        await expect(columns).toHaveAttribute('aria-valuenow', String(pointed - back));
      }
    });
});

test.describe('개찰 단계', () => {
  for (const [name, notice, stage] of [
    ['개찰 전', NOTICE.upcoming, '개찰 전'],
    ['명단 나오기 전', NOTICE.waiting, '명단 나오기 전']
  ] as const)
    test(`${name} 공고는 이 공고의 낙찰값도 명단도 묻거나 보이지 않는다`, async ({ page }) => {
      const rosters: string[] = [];
      page.on('request', (request) => {
        const url = new URL(request.url());
        if (/roster/.test(url.pathname) && request.url().includes(notice)) rosters.push(url.href);
      });
      await openNotice(page, notice);
      await expect(header(page)).toContainText(stage);
      await expect(standingValue(page)).toContainText('넣은 값');
      await expect(tile(page, 'roster')).toContainText(/보통 .*\d{2}:\d{2} 이후/);
      for (const id of DETAIL_TILES) {
        await pressTile(page, id);
        await opened(page, id);
        await expect(page.locator('#main-content')).not.toContainText('이 공고 낙찰');
        await page.keyboard.press('Escape');
        await settled(page);
      }
      expect(rosters).toEqual([]);
    });

  test('명단이 나오면 화면을 다시 열지 않아도 첫 칸이 등수로 바뀌고 칸이 밀리지 않는다', async ({
    page
  }) => {
    test.setTimeout(90_000);
    await resetRoster(page);
    try {
      await openNotice(page, NOTICE.waiting);
      const before = await tileBoxes(page);
      await arriveRoster(page);
      // 명단을 기다리는 동안 30초마다 다시 묻는다.
      await expect(leadNumber(page)).toContainText('등', { timeout: 45_000 });
      await expect(header(page)).toContainText('명단 공개');
      await settled(page);
      expect(await tileBoxes(page)).toEqual(before);
    } finally {
      await resetRoster(page);
    }
  });

  test('유찰 공고는 참여 업체 수와 재공고 링크를 보이고 까닭은 지어내지 않는다', async ({
    page
  }) => {
    await openNotice(page, NOTICE.failed);
    const first = tile(page, 'roster');
    await expect(first).toContainText('유찰');
    await expect(first).toContainText('참여 업체 수');
    await expect(first.getByRole('link', { name: /재공고 보기/ })).toHaveAttribute(
      'href',
      `/auctions/${NOTICE.upcoming}`
    );
  });

  test('하한율이 88%인 공고는 88% 기록과만 견준다', async ({ page }) => {
    await openNotice(page, NOTICE.otherFloor, { open: 'region' });
    await expect(header(page)).toContainText('하한율 88%');
    await expect(tile(page, 'region').getByRole('radio', { name: '88%' })).toBeChecked();
  });
});

test.describe('계정', () => {
  test('이용권이 없으면 개찰 전 eatbid 값과 차이가 응답에도 화면에도 없고 내가 넣은 값은 보인다', async ({
    page
  }) => {
    const outcomes: string[] = [];
    page.on('response', async (response) => {
      if (new URL(response.url()).pathname.endsWith(`/${NOTICE.upcoming}/outcome`))
        outcomes.push(await response.text());
    });
    await openNotice(page, NOTICE.upcoming, { account: '3-nopass', open: 'roster' });
    const first = tile(page, 'roster');
    await expect(first).toContainText('이용권이 있으면 추천을 볼 수 있어요');
    await expect(first).toContainText('이용권이 있으면 개찰 전 공고에 eatbid 값이 나와요');
    await expect(first).toContainText('88.639%');
    await expect(
      first.getByRole('table', { name: '사업장마다 eatbid 추천과 넣은 값' })
    ).not.toContainText('%p');
    for (const body of outcomes) expect(body).not.toContain('"state":"value"');
  });

  test('이용권이 없어도 개찰 뒤 공고는 eatbid 값과 다른 업체의 기록을 모두 보인다', async ({
    page
  }) => {
    await openNotice(page, NOTICE.opened, { account: '3-nopass', open: 'rec' });
    await sheet(page)
      .getByText(/^이 학교 \d+건$/)
      .click();
    await expect(
      sheet(page).getByRole('table').getByRole('columnheader', { name: 'eatbid 추천' })
    ).toBeVisible();
    await expect(page.locator('#main-content')).not.toContainText('이용권');
  });

  test('등록한 사업장이 없으면 명단의 낙찰값을 보이고 사업장 등록으로 잇는다', async ({ page }) => {
    await openNotice(page, NOTICE.opened, { account: '0' });
    await expect(tile(page, 'roster')).toContainText('한들식품');
    await toggle(page, 'rec').click();
    await opened(page, 'rec');
    await expect(tile(page, 'rec').getByRole('link', { name: '사업장 등록' })).toBeVisible();
  });

  test('기준 사업장은 머리가 아니라 파란 칸에서 고르고, 한 곳뿐이면 고를 칸 대신 개찰까지의 단계가 선다', async ({
    page
  }) => {
    await openNotice(page, NOTICE.upcoming, { account: '3' });
    const cells = tile(page, 'roster').getByRole('group', { name: '사업장' });
    await expect(cells).toBeVisible();
    await expect(page.getByRole('banner').getByRole('button', { name: /해오름푸드/ })).toHaveCount(
      0
    );
    await openNotice(page, NOTICE.upcoming, { account: '1' });
    await expect(standingValue(page)).toContainText('해오름푸드');
    await expect(cells).toHaveCount(0);
    await expect(tile(page, 'roster')).toContainText('명단 나오기 전');
  });
});

test('읽지 못한 칸은 0건이 아니라 불러오지 못했다고 말하고 다시 읽는 단추를 준다', async ({
  page
}) => {
  await openNotice(page, NOTICE.readFailure);
  await expect(header(page)).toContainText('가온중학교');
  for (const id of ['past', 'region', 'firms'] as const) {
    await expect(tile(page, id)).toContainText('불러오지 못했어요', { timeout: 20_000 });
    await expect(tile(page, id).getByRole('button', { name: /다시/ })).toBeVisible();
    await expect(tile(page, id)).not.toContainText('0건');
  }
});

test('업체 기록의 명단이 오면 등수를 모르는 표를 거치지 않고 등수가 선 표로 바뀐다', async ({
  page
}) => {
  const held = Promise.withResolvers<void>();
  await page.route('**/api/v1/auction-rosters*', async (route) => {
    await held.promise;
    await route.continue();
  });
  await openNotice(page, NOTICE.opened);
  await toggle(page, 'firms').click();
  await expect(
    tile(page, 'firms').locator('[data-slot="tile-sheet"] [data-slot="skeleton"]').first()
  ).toBeVisible();
  // 화면이 바뀔 때마다 등수가 하나도 없는 표가 섰는지 센다.
  await page.evaluate(() => {
    const area = document.querySelector('[data-tile="firms"]')!;
    const blanks = { count: 0 };
    Object.assign(window, { blanks });
    new MutationObserver(() => {
      const body = area.querySelector('[data-slot="tile-sheet"] tbody');
      if (body !== null && !/\d등/.test(body.textContent ?? '')) blanks.count += 1;
    }).observe(area, { subtree: true, childList: true, characterData: true });
  });
  held.resolve();
  await expect(tile(page, 'firms').locator('[data-slot="tile-sheet"] tbody')).toContainText(/\d등/);
  expect(
    await page.evaluate(() => (window as unknown as { blanks: { count: number } }).blanks.count)
  ).toBe(0);
});

test.describe('머리', () => {
  test('다른 공고는 같은 날 이 학교 공고를, 개찰 전에는 내 지역 공고까지 잇는다', async ({
    page
  }) => {
    await openNotice(page, NOTICE.upcoming);
    await header(page).getByRole('button', { name: '다른 공고' }).click();
    const others = page.getByRole('dialog', { name: '다른 공고' });
    await expect(others.getByRole('radio', { name: /내 지역/ })).toBeVisible();
    await others.getByRole('radio', { name: /내 지역/ }).click();
    await expect(others.getByRole('link', { name: /넣을 공고에서 모두 보기/ })).toHaveAttribute(
      'href',
      /^\/work/
    );
    await page.keyboard.press('Escape');
    await expect(others).toHaveCount(0);
  });

  test('공고 정보에서 A4 보고서를 인쇄하고 인쇄가 끝나면 화면이 그대로 남는다', async ({
    page
  }) => {
    await page.addInitScript(() => {
      window.print = () => {
        Object.assign(window, {
          printed: document.querySelector('[data-slot="auction-report"]')?.textContent ?? ''
        });
        window.dispatchEvent(new Event('afterprint'));
      };
    });
    await openNotice(page, NOTICE.opened);
    await header(page).getByRole('button', { name: '공고 정보' }).click();
    const info = page.getByRole('dialog', { name: '공고 정보' });
    await expect(info).toContainText('공고번호');
    await info.getByRole('button', { name: '보고서 내려받기' }).click();
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { printed?: string }).printed ?? ''))
      .toContain('가온중학교');
    await expect(page.locator('[data-slot="auction-report"]')).toHaveCount(0);
    await expect(tile(page, 'past')).toBeVisible();
  });
});
