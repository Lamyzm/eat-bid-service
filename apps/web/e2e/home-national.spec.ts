/**
 * @module 책임: 새 홈의 전국 칸 둘(`오늘 전국 개찰`·`오늘 올라온 공고`, #1182)을 실제 브라우저에서 열어, 숫자가 원천 줄과 맞는지와 거르기·새 줄이 붙는
 * 모습·수집 늦음·빈 상황을 확인한다. 여닫기와 창 열한 가지는 여섯 칸을 함께 보는 `home-screen.spec.ts`가 본다.
 */
import { expect, test, type Page, type Request } from '@playwright/test';

import { intakeTodayRecentRows } from '@eatbid/contracts/api/v1/intake';

import { NATIONAL_SIDOS } from '../src/app/(workspace)/home/__fixtures__/national';
import { lookAgain } from './support/home/home-intake';
import {
  documentHeight,
  frame,
  homeReady,
  openHome,
  settled,
  sheet,
  tileBoxes,
  toggle,
  watchShifts
} from './support/home/home-page';
import { UNPLACED_OPENINGS } from './support/home-national-fixture';
import { NOTICE_SOURCE, RESULT_SOURCE } from './support/national/source';
import { expectWindowFit, WINDOW_SIZES } from './support/window-fit';

const items = (count: number) => `${count.toLocaleString('ko-KR')}건`;
const inSido =
  (label: string) =>
  ({ region }: { readonly region: { readonly sido: { readonly label: string | null } | null } }) =>
    region.sido?.label === label;
/** 응답을 만든 함수를 부르지 않고 품목 글을 직접 쪼개 센다. */
const hasItem =
  (name: string) =>
  ({ itemLabel }: { readonly itemLabel?: string | null }) =>
    (itemLabel ?? '').split(' , ').includes(name);

const rows = (page: Page) => sheet(page).locator('[data-slot="feed-row"]');
const title = (page: Page) => sheet(page).getByRole('heading');
const mapOf = (page: Page) => frame(page, 'openings').getByRole('group', { name: '지역 고르기' });

const keepIntake = (into: string[]) => (request: Request) => {
  const { pathname, search } = new URL(request.url());
  if (pathname.startsWith('/api/v1/intake/')) into.push(pathname.split('/').at(-1) + search);
};

/**
 * 이 뒤의 수집 읽기를 주소로 모은다. `sent`는 나간 것이고 `done`은 답까지 받은 것이다. 개발 서버의 StrictMode는 칸이 붙을 때 가던 요청을 끊고 다시 부르므로 몇
 * 번 읽었는지는 `done`으로 센다.
 */
function watchIntakeReads(page: Page): {
  readonly sent: readonly string[];
  readonly done: readonly string[];
} {
  const sent: string[] = [];
  const done: string[] = [];
  page.on('request', keepIntake(sent));
  page.on('requestfinished', keepIntake(done));
  return { sent, done };
}

test.use({ viewport: { width: 1366, height: 633 } });

test.describe('오늘 전국 개찰', () => {
  test('칸의 건수와 시도별 수가 개찰 원천과 같고, 펼친 지도의 시도마다 건수를 읽어 준다', async ({
    page
  }) => {
    const total = NATIONAL_SIDOS.reduce((sum, { count }) => sum + count, 0);
    await openHome(page);
    const tile = frame(page, 'openings');
    await expect(tile.locator('[data-slot="tile-number"]')).toHaveText(items(total));
    for (const { sido, count } of NATIONAL_SIDOS.slice(0, 5))
      await expect(tile.locator('[data-slot="openings-top"]')).toContainText(
        `${sido.label}${count}`
      );
    await toggle(page, 'openings').click();
    await homeReady(page);
    await expect(tile).toContainText('지역을 누르면 그 지역 결과가 나와요');
    for (const { sido, count } of NATIONAL_SIDOS)
      await expect(
        tile.getByRole('button', { name: `${sido.label} ${items(count)}`, exact: true })
      ).toHaveCount(1);
  });

  test('지도에 보이는 시도별 건수와 지역이 표시되지 않은 공고 수를 더하면 칸의 큰 숫자다', async ({
    page
  }) => {
    await openHome(page, { account: '3-usual-unplaced', search: '?open=openings' });
    const tile = frame(page, 'openings');
    const numberOf = (text: string) => Number(text.replace(/[^\d]/g, ''));
    const counts = await tile
      .locator('[data-slot="openings-map-labels"] > span:visible b')
      .allTextContents();
    expect(counts).toHaveLength(NATIONAL_SIDOS.length);
    const unplaced = tile.getByText(/^지역이 표시되지 않은 공고는/);
    await expect(unplaced).toContainText(items(UNPLACED_OPENINGS));
    const shown = [...counts, (await unplaced.textContent())!].map(numberOf);
    const total = shown.reduce((sum, count) => sum + count, 0);
    await expect(
      tile.getByRole('heading', { name: `오늘 전국 개찰 ${items(total)}`, exact: true })
    ).toBeVisible();
  });

  test('작은 휴대폰에서 많은 시도 목록이 위의 안내와 아래의 글을 덮지 않는다', async ({ page }) => {
    for (const [width, height] of [
      [320, 568],
      [360, 640],
      [390, 664]
    ] as const)
      for (const account of ['3-usual', '3-usual-unplaced']) {
        await page.setViewportSize({ width, height });
        await openHome(page, { account, search: '?open=openings' });
        const tile = frame(page, 'openings');
        const list = (await tile.getByRole('group', { name: '지역 목록' }).boundingBox())!;
        const note = (await tile.locator('[data-slot="tile-side-note"]').boundingBox())!;
        const restNote = tile.locator('[data-slot="openings-map-rest"]:visible');
        const rest = (await restNote.count()) === 0 ? null : await restNote.boundingBox();
        expect(list.y).toBeGreaterThanOrEqual(note.y + note.height);
        if (rest !== null) expect(list.y + list.height).toBeLessThanOrEqual(rest.y);
      }
  });

  test('어느 시도를 골라도 다른 시도의 이름표가 사라지지 않고, 고른 이름표만 뒤집혀 보인다', async ({
    page
  }) => {
    await openHome(page, { search: '?open=openings' });
    const labels = frame(page, 'openings').locator('[data-slot="openings-map-labels"] > span');
    for (const name of ['대구', '세종', '대전']) {
      await labels.filter({ hasText: name }).click();
      await expect(title(page)).toHaveText(`${name} 개찰 결과`);
      await expect(labels.filter({ visible: true })).toHaveCount(NATIONAL_SIDOS.length);
      await expect(labels.and(page.locator('[data-picked]'))).toHaveText(new RegExp(`^${name}`));
    }
  });

  test('작은 시도의 도형을 누르면 그 시도가 골라지고, 도(道)의 이름표가 그 도형을 덮지 않는다', async ({
    page
  }) => {
    // 이름표가 붙는 지도 가운데 가장 작은 쪽이라 이름표가 도형을 가장 많이 가린다.
    await page.setViewportSize({ width: 1280, height: 585 });
    await openHome(page, { search: '?open=openings' });
    const cities = ['서울', '인천', '세종', '대전', '대구', '울산', '부산'];
    for (const name of cities) {
      const shape = mapOf(page).getByRole('button', { name: new RegExp(`^${name} `) });
      const labels = await shape.evaluate((element) => {
        const box = element.getBoundingClientRect();
        const over = new Set<string>();
        for (let y = box.top; y < box.bottom; y += 1)
          for (let x = box.left; x < box.right; x += 1) {
            const [top, ...under] = document.elementsFromPoint(x, y);
            const label = top?.closest('[data-slot="openings-map-labels"] > span');
            if (label && under.some((other) => element.contains(other)))
              over.add(label.firstChild!.textContent!);
          }
        return [...over];
      });
      expect(labels.filter((label) => !cities.includes(label))).toEqual([]);
      const box = (await shape.boundingBox())!;
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await expect(title(page)).toHaveText(`${name} 개찰 결과`);
    }
  });

  test('방금 고른 시도의 이름표는 마우스가 위에 있어도 흐려지지 않는다', async ({ page }) => {
    await openHome(page, { search: '?open=openings' });
    const labels = frame(page, 'openings').locator('[data-slot="openings-map-labels"] > span');
    for (const name of ['대구', '세종']) {
      const label = labels.filter({ hasText: name });
      await label.click();
      await expect(label).toHaveAttribute('data-picked', 'true');
      expect(await label.evaluate((element) => element.matches(':hover'))).toBe(true);
      await expect(label).toHaveCSS('opacity', '1');
      await expect(label).toHaveCSS('color', 'rgb(255, 255, 255)');
    }
  });

  test('지도에서 시도를 누르면 그 지역 결과만 나오고, 다시 누르면 전국으로 돌아온다', async ({
    page
  }) => {
    await openHome(page, { search: '?open=openings' });
    await expect(title(page)).toHaveText('방금 나온 결과');
    await expect(rows(page)).toHaveCount(intakeTodayRecentRows);
    const seoul = mapOf(page).getByRole('button', { name: /^서울 / });
    await seoul.focus();
    await page.keyboard.press('Enter');
    const count = RESULT_SOURCE.filter(inSido('서울')).length;
    await expect(title(page)).toHaveText('서울 개찰 결과');
    await expect(rows(page)).toHaveCount(Math.min(count, intakeTodayRecentRows));
    await expect(rows(page).filter({ hasNotText: '서울' })).toHaveCount(0);
    await seoul.press('Enter');
    await expect(title(page)).toHaveText('방금 나온 결과');
  });

  test('목록 머리 한 줄이 지금 보이는 지역의 개찰 수와 결과 수, 마지막 수집 시각을 말한다', async ({
    page
  }) => {
    const opened = NATIONAL_SIDOS.reduce((sum, { count }) => sum + count, 0);
    await openHome(page, { search: '?open=openings' });
    const head = sheet(page).locator('[data-slot="tile-sheet-head"] p');
    await expect(head).toHaveText(
      new RegExp(
        `^개찰 ${items(opened)}\\s*결과 ${items(RESULT_SOURCE.length)}\\s*마지막 수집 \\d{2}:\\d{2}$`
      )
    );
    for (const [width, height] of [
      [1366, 633],
      [1920, 945]
    ] as const) {
      await page.setViewportSize({ width, height });
      expect((await head.boundingBox())!.height).toBeLessThan(30);
    }
    await mapOf(page)
      .getByRole('button', { name: /^대구 / })
      .press('Enter');
    await expect(title(page)).toHaveText('대구 개찰 결과');
    const daegu = NATIONAL_SIDOS.find(({ sido }) => sido.label === '대구')!;
    await expect(head).toHaveText(
      new RegExp(
        `^개찰 ${items(daegu.count)}\\s*결과 ${items(RESULT_SOURCE.filter(inSido('대구')).length)}`
      )
    );
  });

  test('이름표를 눌러도 그 시도가 골라지고, 이름표가 없는 작은 지도에서는 옆의 많은 시도 목록이 눌린다', async ({
    page
  }) => {
    await openHome(page, { search: '?open=openings' });
    const labels = frame(page, 'openings').locator('[data-slot="openings-map-labels"] > span');
    // 서울 이름표 아래의 도형은 대부분 경기다.
    for (const name of ['서울', '인천', '부산']) {
      await labels.filter({ hasText: name }).click();
      await expect(title(page)).toHaveText(`${name} 개찰 결과`);
    }
    await page.setViewportSize({ width: 390, height: 664 });
    await settled(page);
    const list = frame(page, 'openings').getByRole('group', { name: '지역 목록' });
    await list.getByRole('button', { name: /^서울/ }).click();
    await expect(title(page)).toHaveText('서울 개찰 결과');
    await list.getByRole('button', { name: /^서울/ }).click();
    await expect(title(page)).toHaveText('방금 나온 결과');
    // 목록에 없던 시도를 지도에서 고르면 그 건수가 목록에 선다.
    const sejong = NATIONAL_SIDOS.find(({ sido }) => sido.label === '세종')!;
    await mapOf(page)
      .getByRole('button', { name: /^세종 / })
      .press('Enter');
    const last = list.getByRole('button').last();
    await expect(last).toHaveText(`세종${items(sejong.count)}`);
    await expect(last).toHaveAttribute('aria-pressed', 'true');
    // 고르기를 풀어도 다른 시도를 고를 때까지 끝줄은 세종이다. 줄이 바뀌면 두 번 누른 사람은 고르지 않은 시도를 고른다.
    await last.press('Enter');
    await expect(title(page)).toHaveText('방금 나온 결과');
    await expect(last).toBeFocused();
    await last.dblclick();
    await expect(title(page)).toHaveText('방금 나온 결과');
    await list.getByRole('button', { name: /^서울/ }).click();
    await expect(last).not.toContainText('세종');
  });

  test('키보드로 지도를 옮기면 초점 고리가 맨 위에 그려지고 이름표에도 초점이 보인다', async ({
    page
  }) => {
    await openHome(page, { search: '?open=openings' });
    const ring = mapOf(page).locator('.sido-map-focus');
    await expect(ring).toBeHidden();
    await mapOf(page)
      .getByRole('button', { name: /^경기 / })
      .focus();
    await page.keyboard.press('ArrowRight');
    await expect(mapOf(page).getByRole('button', { name: /^서울 / })).toBeFocused();
    await expect(ring).toBeVisible();
    await expect(
      frame(page, 'openings').locator('[data-slot="openings-map-labels"] > [data-focused]')
    ).toHaveText('서울511');
  });

  test('결과 한 줄이 학교·낙찰률·개찰 시각·시도·참여 업체 수·낙찰 업체를 원천대로 보인다', async ({
    page
  }) => {
    await openHome(page, { search: '?open=openings' });
    const latest = RESULT_SOURCE[0]!;
    const first = rows(page).first();
    for (const text of [
      latest.organization!.label!,
      `${Number(latest.awardedBidRate!.value).toFixed(3)}%`,
      latest.region.sido!.label!,
      `${latest.listCount}곳 참여`,
      latest.winner!.label!.replace('주식회사 ', '')
    ])
      await expect(first).toContainText(text);
    await expect(first).toContainText(/\d{2}:\d{2}/);
    await expect(first.getByRole('link').first()).toHaveAttribute(
      'href',
      new RegExp(`/auctions/${latest.auctionAttemptId}`)
    );
    await expect(sheet(page).getByRole('link', { name: '내 지역 최근 30일 낙찰' })).toHaveAttribute(
      'href',
      '/results/others'
    );
    // 어제 저녁에 개찰해 오늘 결과가 들어온 공고는 결과 수에 들므로 날을 함께 말한다.
    const yesterday = RESULT_SOURCE.filter(inSido('대전')).find(
      ({ openedAt }) => openedAt! < '2026-12-22T15:00:00Z'
    )!;
    await mapOf(page)
      .getByRole('button', { name: /^대전 / })
      .press('Enter');
    await expect(rows(page).filter({ hasText: yesterday.organization!.label! })).toContainText(
      '22일 17:00'
    );
  });
});

test.describe('오늘 올라온 공고', () => {
  test('품목 건수가 원천과 같고, 품목·지역·학교 이름을 함께 걸면 셋을 모두 지난 공고만 남는다', async ({
    page
  }) => {
    await openHome(page);
    const tile = frame(page, 'notices');
    await expect(tile.locator('[data-slot="tile-number"]')).toHaveText(items(NOTICE_SOURCE.length));
    await toggle(page, 'notices').click();
    await homeReady(page);
    await expect(title(page)).toHaveText(`최근 공고 ${items(NOTICE_SOURCE.length)}`);

    const fish = NOTICE_SOURCE.filter(hasItem('수산물'));
    const picker = tile.getByRole('group', { name: '품목 고르기' });
    await picker.getByRole('button', { name: new RegExp(`^수산물 ${fish.length} ?건$`) }).click();
    await expect(title(page)).toHaveText(`수산물 공고 ${items(fish.length)}`);

    const fishInGyeonggi = fish.filter(inSido('경기'));
    await sheet(page).getByRole('combobox', { name: '지역' }).click();
    await page.getByRole('option', { name: '경기' }).click();
    await expect(title(page)).toHaveText(`수산물 공고 ${items(fishInGyeonggi.length)}`);

    const found = fishInGyeonggi.filter(({ organization }) =>
      organization?.label?.includes('초등학교')
    );
    await sheet(page).getByRole('searchbox', { name: '학교 이름' }).fill('초등학교');
    await expect(title(page)).toHaveText(`수산물 공고 ${items(found.length)}`);
    await expect(rows(page)).toHaveCount(Math.min(found.length, intakeTodayRecentRows));

    await picker.getByRole('button', { name: /^수산물/ }).click();
    await expect(title(page)).toHaveText(/^최근 공고/);
    await sheet(page).getByRole('searchbox', { name: '학교 이름' }).fill('없는 학교');
    await expect(sheet(page)).toContainText('조건에 맞는 공고가 없어요');

    // 첫 Esc는 찾는 글만 지우고, 고른 지역과 펼친 칸은 그대로다.
    await page.keyboard.press('Escape');
    await expect(sheet(page).getByRole('searchbox', { name: '학교 이름' })).toHaveValue('');
    await expect(sheet(page).getByRole('combobox', { name: '지역' })).toContainText('경기');
    await page.keyboard.press('Escape');
    await expect(toggle(page, 'notices')).toHaveAttribute('aria-expanded', 'false');
  });

  test('지역을 고른 뒤 목록을 못 읽어도 지역 고르기가 고른 이름을 말하고, 전국으로 돌아갈 수 있다', async ({
    page
  }) => {
    await page.route('**/api/v1/intake/today*', async (route) => {
      if (new URL(route.request().url()).searchParams.has('sido'))
        await route.fulfill({ status: 503 });
      else await route.fallback();
    });
    await openHome(page, { search: '?open=notices' });
    const picker = sheet(page).getByRole('combobox', { name: '지역' });
    await picker.click();
    await page.getByRole('option', { name: '경기' }).click();
    await expect(sheet(page).getByRole('button', { name: '다시 시도' })).toBeVisible({
      timeout: 15_000
    });
    await expect(picker).toContainText('경기');

    await picker.click();
    await expect(page.getByRole('option', { name: '서울' })).toBeVisible();
    await page.getByRole('option', { name: '전국' }).click();
    await expect(title(page)).toHaveText(`최근 공고 ${items(NOTICE_SOURCE.length)}`);
  });

  test('보는 동안 고른 지역이 새 선택지에서 빠져도 그 이름이 남고, 이어서 고른 지역의 공고가 나온다', async ({
    page
  }) => {
    let noticeBuild: string | null = null;
    await page.route('**/api/v1/intake/status*', async (route) => {
      const response = await route.fetch();
      const status = await response.json();
      if (noticeBuild !== null) status.visible.openAuctionBuildId = noticeBuild;
      await route.fulfill({ response, json: status });
    });
    await page.route('**/api/v1/intake/today*', async (route) => {
      if (noticeBuild === null) return await route.fallback();
      const response = await route.fetch();
      const today = await response.json();
      today.bySido.sidos = today.bySido.sidos.filter(
        ({ sido }: { readonly sido: { readonly label: string } }) => sido.label !== '경기'
      );
      await route.fulfill({ response, json: today });
    });
    const first = page.waitForResponse('**/api/v1/intake/status*');
    await openHome(page, { search: '?open=notices' });
    await first;
    const picker = sheet(page).getByRole('combobox', { name: '지역' });
    await picker.click();
    await page.getByRole('option', { name: '경기' }).click();
    await expect(title(page)).toHaveText(
      `최근 공고 ${items(NOTICE_SOURCE.filter(inSido('경기')).length)}`
    );

    noticeBuild = '7002';
    await lookAgain(page);
    await picker.click();
    // 새로 읽은 선택지에는 경기가 없다. 고른 이름이라 목록 끝에 남는다.
    await expect(page.getByRole('option').last()).toHaveText('경기');
    await expect(picker).toContainText('경기');

    await page.getByRole('option', { name: '서울' }).click();
    await expect(title(page)).toHaveText(
      `최근 공고 ${items(NOTICE_SOURCE.filter(inSido('서울')).length)}`
    );
    await expect(picker).toContainText('서울');
  });

  test('품목을 고르면 품목이 여럿인 줄도 고른 품목을 앞에 쓰고, 목록 끝에서 넣을 공고로 갈 수 있다', async ({
    page
  }) => {
    await openHome(page, { search: '?open=notices' });
    const several = sheet(page).getByText(/^[가-힣]+ 외 \d+$/);
    await expect(several.filter({ hasText: /^농산물 외 3$/ }).first()).toBeVisible();
    await frame(page, 'notices')
      .getByRole('group', { name: '품목 고르기' })
      .getByRole('button', { name: /^육류/ })
      .click();
    await expect(title(page)).toHaveText(/^육류 공고/);
    await expect(several.filter({ hasText: /^육류 외 3$/ }).first()).toBeVisible();
    await expect(several.filter({ hasNotText: /^육류/ })).toHaveCount(0);
    await sheet(page).getByRole('link', { name: '넣을 공고 보기' }).click();
    await page.waitForURL(
      ({ pathname, searchParams }) => pathname === '/work' && searchParams.get('item') === '육류'
    );
  });

  test('공고를 누르면 공고 상세로 간다', async ({ page }) => {
    await openHome(page, { search: '?open=notices' });
    const latest = NOTICE_SOURCE[0]!;
    await expect(rows(page).first()).toContainText(latest.organization!.label!);
    await rows(page).first().getByRole('link').click();
    // 개발 서버는 공고 상세를 처음 열 때 화면을 짓느라 몇 초 걸린다.
    await expect(page).toHaveURL(new RegExp(`/auctions/${latest.auctionAttemptId}`), {
      timeout: 20_000
    });
  });
});

for (const [width, height] of [
  [1366, 633],
  [390, 664]
] as const)
  test(`${width}×${height}에서 자료 판의 링크마다 누를 높이가 32px 이상이고 이웃 링크를 덮지 않는다`, async ({
    page
  }) => {
    await page.setViewportSize({ width, height });
    for (const open of ['openings', 'notices']) {
      await openHome(page, { search: `?open=${open}` });
      await expect(rows(page).nth(20)).toBeAttached();
      const low = await sheet(page)
        .getByRole('link')
        .evaluateAll((links) =>
          links.flatMap((link) => {
            link.scrollIntoView({ block: 'center' });
            const { left, top, width, height } = link.getBoundingClientRect();
            // 글자 뒤에 깔린 누름 자리까지 세려고 가운데 세로줄을 1px씩 눌러 본다.
            const hits = [...Array(Math.round(height) + 40).keys()].filter((step) =>
              link.contains(document.elementFromPoint(left + width / 2, top - 20 + step))
            );
            return hits.length < 32 ? [`${link.textContent} ${hits.length}px`] : [];
          })
        );
      expect(low, open).toEqual([]);
    }
  });

test.describe('새 줄이 들어올 때', () => {
  test('목록을 내려 읽는 중이면 보던 줄이 그대로 있고, 단추를 누르면 새 결과가 맨 위에 보인다', async ({
    page
  }) => {
    await openHome(page, {
      account: `3-usual-live-${crypto.randomUUID().slice(0, 8)}`,
      search: '?open=openings'
    });
    const scroller = sheet(page).locator('[data-slot="tile-sheet-scroll"]');
    await expect(rows(page).first()).toBeVisible();
    await scroller.evaluate((node) => node.scrollTo({ top: 400 }));
    await settled(page);
    const seen = () =>
      scroller.evaluate((node) => {
        const { top } = node.getBoundingClientRect();
        const row = [...node.querySelectorAll('[data-slot="feed-row"]')].find(
          (each) => each.getBoundingClientRect().top >= top
        )!;
        return [row.textContent, Math.round(row.getBoundingClientRect().top - top)];
      });
    const before = await seen();
    const height = await documentHeight(page);
    const boxes = await tileBoxes(page);
    const shifts = await watchShifts(page);
    await lookAgain(page);
    const waiting = sheet(page).getByRole('button', { name: /새 결과 \d+건/ });
    await expect(waiting).toBeVisible();
    expect(await seen()).toEqual(before);
    expect(await documentHeight(page)).toBe(height);
    expect(await tileBoxes(page)).toEqual(boxes);
    expect(await shifts()).toBe(0);

    await waiting.click();
    await expect(waiting).toHaveCount(0);
    await expect.poll(() => scroller.evaluate((node) => node.scrollTop)).toBe(0);
    expect(await documentHeight(page)).toBe(height);
  });

  test('표지의 build가 그대로면 표지만 다시 읽고, 달라지면 그 갈래의 읽기만 한 번 다시 부른다', async ({
    page
  }) => {
    let noticeBuild: string | null = null;
    await page.route('**/api/v1/intake/status*', async (route) => {
      const response = await route.fetch();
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
    const noticesRead = page.waitForResponse(
      (response) => new URL(response.url()).searchParams.get('kind') === 'notices'
    );
    await lookAgain(page);
    await noticesRead;
    await settled(page);
    const later = reads.sent.slice(1).filter((read) => !read.startsWith('status'));
    expect(later).toHaveLength(1);
    expect(later[0]).toContain('kind=notices');
  });

  test('접힌 칸은 펼친 자료를 읽지 않고, 펼치면 그때 한 번 읽는다', async ({ page }) => {
    const reads = watchIntakeReads(page);
    await openHome(page);
    expect(reads.sent.filter((read) => /item-counts|kind=results/.test(read))).toEqual([]);
    await toggle(page, 'openings').click();
    await expect(rows(page)).toHaveCount(intakeTodayRecentRows);
    await settled(page);
    expect(reads.done.filter((read) => read.includes('kind=results'))).toHaveLength(1);
    expect(reads.sent.filter((read) => read.includes('item-counts'))).toEqual([]);
  });
});

test.describe('수집 늦음과 빈 상황', () => {
  test('수집이 늦으면 머리와 자료 판이 어느 시각까지 반영했는지 말하고 숫자는 그대로 보인다', async ({
    page
  }) => {
    await openHome(page, { account: '3-usual-late', search: '?open=openings' });
    const mark = page.getByRole('banner').locator('[data-slot="late-mark"]');
    await expect(mark).toHaveText('수집 늦음10:30까지 반영했어요');
    await expect(sheet(page)).toContainText('수집이 늦어 10:30 뒤 결과는 아직 없어요');
    await expect(rows(page)).toHaveCount(intakeTodayRecentRows);
    await openHome(page);
    await expect(page.locator('[data-slot="late-mark"]')).toHaveCount(0);
  });

  test('늦음 표지는 메뉴와 찾기 사이의 빈자리에 서서 찾기 칸을 밀지 않는다', async ({ page }) => {
    const head = page.getByRole('banner');
    const search = head.locator('[data-slot="workspace-search"]');
    const mark = head.locator('[data-slot="late-mark"]');
    const searchAt = async (account: string) => {
      await openHome(page, { account });
      await expect(head.getByText('내 계정')).toBeVisible();
      const places = [];
      for (const width of [1366, 1180, 1024]) {
        await page.setViewportSize({ width, height: 750 });
        places.push(await search.boundingBox());
      }
      return places;
    };
    const usual = await searchAt('10-usual');
    expect(await searchAt('10-usual-late')).toEqual(usual);
    for (const [index, width] of [1366, 1180, 1024].entries()) {
      await page.setViewportSize({ width, height: 750 });
      await expect(mark).toContainText('수집 늦음');
      const [menu, late] = await Promise.all([
        head.getByRole('link', { name: '심화 분석' }).boundingBox(),
        mark.boundingBox()
      ]);
      expect(late!.x).toBeGreaterThanOrEqual(menu!.x + menu!.width);
      expect(late!.x + late!.width).toBeLessThanOrEqual(usual[index]!.x);
    }
  });

  test('공고 수집이 늦어 하나도 못 본 날에는 0건이라고 하지 않는다', async ({ page }) => {
    await openHome(page, { account: '3-usual-stalled' });
    const tile = frame(page, 'notices');
    await expect(tile.locator('[data-slot="tile-number"]')).toContainText('–');
    await expect(tile).toContainText('수집이 늦어');
    await expect(tile).not.toContainText('0건');
  });

  test('쉬는 날에는 다음 개찰일의 건수와 새 공고가 없는 까닭을 말한다', async ({ page }) => {
    await openHome(page, { account: '3-tomorrow' });
    await expect(frame(page, 'openings')).toContainText('내일 전국 개찰');
    await expect(frame(page, 'notices')).toContainText('0건');
    await expect(frame(page, 'notices')).toContainText('지난 금요일 뒤로 새 공고가 없어요');
    await toggle(page, 'openings').click();
    await homeReady(page);
    await expect(title(page)).toHaveText('지역별 공고 수');
    // 거를 결과가 아직 없는 날이라 지도는 그림이다.
    await expect(mapOf(page)).toHaveCount(0);
    await expect(sheet(page).getByRole('listitem')).toHaveCount(NATIONAL_SIDOS.length);
  });

  for (const [account, who] of [
    ['0', '등록한 사업장이 없는 계정'],
    ['3-zero', '넣은 기록이 없는 계정']
  ] as const)
    test(`${who}에서도 두 칸이 전국 값을 보이고 1위 칸은 오늘 전국 1위를 보인다`, async ({
      page
    }) => {
      await openHome(page, { account });
      await expect(frame(page, 'openings')).toContainText('3,567건');
      await expect(frame(page, 'notices')).toContainText(items(NOTICE_SOURCE.length));
      const wins = new Map<string, number>();
      for (const { winner } of RESULT_SOURCE)
        if (winner !== null)
          wins.set(winner.supplierPartyId, (wins.get(winner.supplierPartyId) ?? 0) + 1);
      await expect(frame(page, 'rank')).toContainText('오늘 전국 낙찰 1위');
      await expect(frame(page, 'rank')).toContainText(
        `개찰 결과 ${items(RESULT_SOURCE.length)} 중 ${items(Math.max(...wins.values()))} 낙찰`
      );
    });

  test('전국 읽기가 끊기면 두 칸만 다시 시도를 내고 내 칸은 그대로 선다', async ({ page }) => {
    await openHome(page, { account: '3-usual-cut' });
    for (const id of ['openings', 'notices'] as const)
      await expect(frame(page, id).getByRole('button', { name: '다시 시도' })).toBeVisible({
        timeout: 15_000
      });
    await expect(page.getByRole('button', { name: '다시 시도' })).toHaveCount(2);
    await expect(frame(page, 'rank')).toContainText('가나푸드');
  });

  for (const [account, open] of [
    ['3-usual-late', 'openings'],
    ['3-usual-stalled', 'notices'],
    ['3-tomorrow', 'openings'],
    ['3-zero-blank', ''],
    ['0', '']
  ] as const)
    test(`${account} 계정의 ${open === '' ? '닫힌 판' : `${open} 펼침`}이 창 열한 가지에서 넘치거나 잘리지 않는다`, async ({
      page
    }) => {
      await openHome(page, { account, search: open === '' ? '' : `?open=${open}` });
      for (const size of WINDOW_SIZES) {
        await page.setViewportSize(size);
        await settled(page);
        await expectWindowFit(page, `${size.width}×${size.height}`);
      }
    });
});
