/**
 * @module 책임: 넣을 공고(`/work`, #1557)에서 펼친 `오늘 마감`·`참가 제한 지역`·`품목` 칸의 오른쪽 목록이 첫 화면과 같은 공고를 보이고, 왼쪽에서 고르는 대로 바뀌며, 공고를 누르면
 * 첫 화면의 카드로 이어지는지 실제 브라우저에서 확인한다. 거름마다의 수는 `work-screen.spec.ts`가 본다.
 */
import { expect, test, type Page } from '@playwright/test';

import { settled } from './support/home/home-page';
import {
  card,
  expectTotal,
  openWork,
  RECENT,
  recount,
  rows,
  tile,
  tileToggle,
  total,
  workReady
} from './support/work/work-page';

test.use({ viewport: { width: 1366, height: 633 } });

const BESIDE = ['due', 'area', 'item'] as const;
const listedIds = (page: Page) =>
  rows(page)
    .locator('[data-notice]')
    .evaluateAll((all) => all.map((node) => node.getAttribute('data-notice')));

/** 옆 목록은 내리는 만큼 이어 그린다. 끝까지 내려 모두 그리게 한다. */
async function drawAll(page: Page, count: number) {
  await expect
    .poll(
      async () => {
        await rows(page).last().scrollIntoViewIfNeeded();
        return rows(page).count();
      },
      { intervals: [50] }
    )
    .toBe(count);
}

for (const id of BESIDE)
  test(`${id} 칸을 펼치면 오른쪽에 첫 화면과 같은 목록이 서고, 공고를 누르면 첫 화면에 그 공고의 값이 선다`, async ({
    page
  }) => {
    await openWork(page);
    const first = await listedIds(page);
    await tileToggle(page, id).click();
    await workReady(page);
    await expectTotal(page, RECENT);
    // 칸을 펼치는 순간에는 앞의 공고만 그린다.
    expect(await rows(page).count()).toBeLessThan(first.length);
    await drawAll(page, first.length);
    expect(await listedIds(page)).toEqual(first);

    // 휴대폰의 첫 화면이 접어 두는 21번째 뒤의 공고다.
    const opener = tile(page, id).locator('[data-notice]').nth(24);
    const school = await opener.innerText();
    await opener.click();
    await expect(tile(page, 'list')).toHaveAttribute('data-expanded');
    await workReady(page);
    const heading = card(page).getByRole('heading', { level: 3 });
    await expect(heading).toHaveText(school);
    // 누른 줄은 칸과 함께 사라졌다. 초점이 문서 맨 앞으로 떨어지지 않는다.
    await expect(heading).toBeFocused();
    await expect(rows(page).locator('[aria-current="true"]')).toHaveText(school);
    // 접어 둔 것이 없는 넓은 창이다. Tab은 고른 줄에만 선다.
    await expect(rows(page).locator('[data-notice][tabindex="0"]')).toHaveText(school);
  });

test('펼친 칸의 목록에서 방향키로 공고를 옮기면 칸은 그대로이고, 닫으면 그 공고가 첫 화면에 선다', async ({
  page
}) => {
  await openWork(page, { search: '?open=item' });
  const openers = tile(page, 'item').locator('[data-notice]');
  await openers.first().focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(openers.nth(2)).toBeFocused();
  await expect(tile(page, 'item')).toHaveAttribute('data-expanded');
  const school = await openers.nth(2).innerText();
  await page.keyboard.press('Escape');
  await workReady(page);
  await expect(card(page).getByRole('heading', { level: 3 })).toHaveText(school);
});

test('눕힌 휴대폰에서도 펼친 칸의 목록이 제 안에서 끝까지 스크롤된다', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await openWork(page, { search: '?open=due' });
  await rows(page).first().hover();
  // 글쇠나 프로그램이 아니라 손으로 내린다. 잘라 낸 상자도 프로그램으로는 내려간다.
  await expect
    .poll(
      async () => {
        await page.mouse.wheel(0, 2_000);
        return rows(page).count();
      },
      { intervals: [50] }
    )
    .toBe(recount(RECENT).length);
});

test('눕힌 휴대폰에서도 펼친 지역 칸의 마지막 단추까지 손으로 내려 누를 수 있다', async ({
  page
}) => {
  await page.setViewportSize({ width: 667, height: 375 });
  await openWork(page, { search: '?open=area' });
  const picker = tile(page, 'area').locator('[data-slot="area-picker"]');
  const last = picker.getByRole('button', { name: /참가제한지역 모름/ });
  await expect(last).toBeVisible();
  await picker.hover({ position: { x: 20, y: 20 } });
  await expect
    .poll(
      async () => {
        await page.mouse.wheel(0, 2_000);
        // 잘라 낸 상자 안은 보이지 않는 것으로 센다.
        return last.evaluate(
          (node) =>
            new Promise((done) =>
              new IntersectionObserver(([seen]) => done(seen?.intersectionRatio === 1)).observe(
                node
              )
            )
        );
      },
      { intervals: [50] }
    )
    .toBe(true);
});

test('날짜를 누른 직후 목록의 제목에 앞 조건의 건수가 남지 않는다', async ({ page }) => {
  await openWork(page, { search: '?open=due' });
  const title = tile(page, 'due').locator('[data-slot="notices-head"] h3');
  await expect(title).toHaveText(/\d+건/);
  const { promise: mayAnswer, resolve: answer } = Promise.withResolvers<void>();
  await page.route('**/api/v1/auctions/summary?*', async (route) => {
    await mayAnswer;
    await route.continue();
  });
  const day = tile(page, 'due').locator('[data-slot="due-days"] button:enabled').nth(1);
  await day.click();
  await expect(title).toHaveText(/마감\s*$/);
  answer();
  const count = /(\d+)건$/.exec((await day.getAttribute('aria-label')) ?? '')?.[1];
  await expect(title).toHaveText(new RegExp(`마감 ${count}건$`));
});

test('펼친 칸의 목록에서 방향키를 누르고 있으면 아직 그리지 않은 공고까지 끊기지 않고 내려간다', async ({
  page
}) => {
  await openWork(page, { search: '?open=item' });
  const openers = tile(page, 'item').locator('[data-notice]');
  const before = await openers.count();
  await openers.first().focus();
  await expect
    .poll(
      async () => {
        for (let moved = 0; moved < 10; moved += 1) await page.keyboard.press('ArrowDown');
        return openers.evaluateAll((all) =>
          all.findIndex((node) => node === document.activeElement)
        );
      },
      { intervals: [50] }
    )
    .toBeGreaterThan(before + 20);
  await expect(tile(page, 'item').locator('[data-notice][tabindex="0"]')).toBeFocused();
});

test('다른 칸에서 돌아온 뒤 카드에서 사업장을 바꿔도 내려 둔 목록이 움직이지 않는다', async ({
  page
}) => {
  await openWork(page);
  await rows(page).locator('[data-notice]').nth(12).click();
  await tileToggle(page, 'due').click();
  await workReady(page);
  await page.keyboard.press('Escape');
  await expect(tile(page, 'list')).toHaveAttribute('data-expanded');
  await workReady(page);
  const scroll = tile(page, 'list').locator('[data-slot="notices-scroll"]');
  const top = () => scroll.evaluate((box) => box.scrollTop);
  // 고른 줄이 보이는 자리에서 다시 선다.
  expect(await top()).toBeGreaterThan(0);
  await scroll.evaluate((box) => box.scrollTo(0, 0));
  const lines = card(page).locator('[data-slot="business-lines"]').getByRole('button', {
    pressed: false
  });
  await lines.first().click();
  await settled(page);
  expect(await top()).toBe(0);
});

test('마감 날짜를 고른 채 Esc로 닫으면 첫 화면의 목록과 접힌 막대에 그 날이 남는다', async ({
  page
}) => {
  await openWork(page, { search: '?open=due' });
  const day = tile(page, 'due')
    .getByRole('group', { name: '마감일 고르기' })
    .getByRole('button', { disabled: false })
    .nth(1);
  await day.click();
  await expect.poll(() => new URL(page.url()).searchParams.get('day')).not.toBeNull();
  const closesOn = new URL(page.url()).searchParams.get('day')!;
  await expectTotal(page, { ...RECENT, closesOn });
  await page.keyboard.press('Escape');
  await expect(tile(page, 'list')).toHaveAttribute('data-expanded');
  await expectTotal(page, { ...RECENT, closesOn });
  await expect(tile(page, 'due').locator('[data-slot="due-strip"] [data-lit] b')).toHaveText(
    String(recount({ ...RECENT, closesOn }).length)
  );
});

test('접힌 오늘 마감의 막대 위 건수는 그날 마감하는 공고 수와 같다', async ({ page }) => {
  await openWork(page);
  const counts = await tile(page, 'due').locator('[data-slot="due-strip"] b').allInnerTexts();
  const days = [...new Set(recount({}).map(({ closesOn }) => closesOn))].toSorted();
  expect(counts).toEqual(
    days.slice(0, counts.length).map((closesOn) => String(recount({ ...RECENT, closesOn }).length))
  );
});

test('전국을 보고 있으면 지역 칸은 지도에서 시작하고, 시도를 누르면 시군구가 서며 다른 시도로 돌아간다', async ({
  page
}) => {
  await openWork(page, { search: '?area=all&open=area' });
  const area = tile(page, 'area');
  await expect(area.getByRole('group', { name: '시도 고르기' })).toBeVisible();
  const before = await total(page).innerText();
  await area.getByRole('button', { name: /^경남 [\d,]+건/ }).click({ force: true });
  const seats = area.getByRole('list', { name: '경남 시군구 고르기' });
  await expect(seats.getByRole('button', { name: /^김해시 \d+건$/ })).toBeVisible();
  // 시도를 눌러 본 것만으로 목록이 바뀌지 않는다.
  await expect(total(page)).toHaveText(before);
  await area.getByRole('button', { name: '다른 시도 고르기' }).click();
  await expect(area.getByRole('group', { name: '시도 고르기' })).toBeVisible();
});
