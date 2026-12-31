/**
 * @module 책임: 전국 개찰(`/openings`, #1453)에서 하루를 고르고 훑고 여는 일을 실제 브라우저에서 확인한다 — 처음 열리는 날, 자판과 마우스로 공고 고르기, 표와 그림에
 * 없는 공고, 지역과 내 공고의 수, 새 결과.
 */
import { expect, test } from '@playwright/test';

import { stopRewriting } from './support/home/home-intake';
import { documentHeight, watchShifts } from './support/home/home-page';
import { sidoId } from '../src/app/(workspace)/home/__fixtures__/national-regions';
import { HOME_SIDO, OPENING_DAYS, openingDayAt } from './support/openings/notices';
import {
  canvas,
  choice,
  drawnStill,
  headingOf,
  openOpenings,
  openingsReady,
  resultsComing,
  rows,
  slider,
  spoken,
  stage,
  table
} from './support/openings/openings-page';

test.use({ viewport: { width: 1366, height: 633 } });

// dev 서버는 처음 여는 화면을 그때 컴파일한다. 누른 뒤에 컴파일하면 주소가 5초 안에 바뀌지 않아(#1560) 도착 화면을 먼저 한 번 연다.
test.beforeAll(async ({ request }) => {
  await expect(await request.get('/auctions/9302')).toBeOK();
  await expect(await request.get('/home')).toBeOK();
});

test.afterEach(stopRewriting);

test('오늘 결과가 적으면 이전 개찰일이 열리고, 오늘 결과 단추가 오늘로 데려간다', async ({
  page
}) => {
  await openOpenings(page, null);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(headingOf('usual'));
  const today = page.getByRole('button', { name: '오늘 결과 8건' });
  await today.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(headingOf('today'));
  await openingsReady(page);
  await expect(today).toHaveCount(0);
  await expect(stage(page).getByRole('button', { name: '개찰 전 140건' })).toBeVisible();
});

test('뒤로 가면 보던 날과 공고가 그대로고, 링크로 새로 들어오면 처음 열 때처럼 보인다', async ({
  page
}) => {
  await openOpenings(page, null);
  const first = await spoken(page);
  await slider(page).focus();
  for (let step = 0; step < 5; step++) await page.keyboard.press('ArrowRight');
  await expect.poll(() => spoken(page)).not.toBe(first);
  const picked = await spoken(page);
  await page.getByRole('link', { name: '홈', exact: true }).click();
  await expect(page).toHaveURL(/\/home/);
  await page.goBack();
  await openingsReady(page);
  expect(await spoken(page)).toBe(picked);

  await page.getByRole('link', { name: '홈', exact: true }).click();
  await expect(page).toHaveURL(/\/home/);
  // 방금 받은 응답은 30초 동안 다시 쓰므로, 그 뒤에 들어온 것으로 한다.
  await page.clock.setSystemTime(await page.evaluate(() => Date.now() + 60_000));
  await page.keyboard.press('Control+k');
  await page.getByRole('dialog').getByRole('combobox').fill('전국 개찰');
  await page.getByRole('option', { name: '전국 개찰' }).click();
  await openingsReady(page);
  expect(await spoken(page)).toBe(first);
});

test('그림에 없는 공고 단추를 누르면 표의 그 묶음이 맨 위에 선다', async ({ page }) => {
  // 묶음이 표의 끝에 있어, 몇 건뿐인 날에는 더 내릴 자리가 없어 맨 위까지 오지 못한다.
  await openOpenings(page, 'crowded', { area: 'all' });
  await stage(page)
    .getByRole('button', { name: /^그림에 없는 \d+건$/ })
    .click();
  const title = table(page).locator('[data-hidden-title]');
  await expect(title).toBeFocused();
  await expect(title).toBeInViewport();
  const [top, head] = await Promise.all([
    title.boundingBox(),
    table(page).locator('thead').boundingBox()
  ]);
  expect(Math.abs(top!.y - (head!.y + head!.height))).toBeLessThanOrEqual(2);
});

test('달력에서 방향키를 누르면 고른 지역에 공고가 있는 날에만 선다', async ({ page }) => {
  await openOpenings(page, 'usual', { area: sidoId('2') });
  await page.getByRole('button', { name: '달력' }).click();
  const focused = page.locator('[data-day]:focus');
  await expect(focused).toBeVisible();
  const passed: string[] = [];
  for (let step = 0; step < 8; step++) {
    const from = (await focused.getAttribute('data-day'))!;
    await page.keyboard.press('ArrowLeft');
    await expect(page.locator(`[data-day="${from}"]:focus`)).toHaveCount(0);
    await expect(focused).toBeEnabled();
    passed.push((await focused.getAttribute('data-day'))!);
  }
  expect(passed).toEqual(passed.toSorted().toReversed());
  // 하나뿐인 날의 공고는 경남에 있어 부산에서는 건너뛴다.
  expect(passed).not.toContain(openingDayAt('single'));
});

test('지역 단추의 수는 표에 선 공고의 수와 같고, 순서와 그림을 바꿔도 그대로다', async ({
  page
}) => {
  await openOpenings(page, 'few', { view: 'table' });
  await expect(rows(page)).toHaveCount(OPENING_DAYS.few.count);
  await expect(choice(page, '지역', `전국 ${OPENING_DAYS.few.count}`)).toBeVisible();
  const home = choice(page, '지역', new RegExp(`^${HOME_SIDO.name}`));
  const count = Number((await home.innerText()).replace(/\D/g, ''));
  await home.click();
  await expect(rows(page)).toHaveCount(count);
  await choice(page, '순서', '업체 적은 순').click();
  await expect(rows(page)).toHaveCount(count);
  await choice(page, '보는 꼴', '그림').click();
  await expect(canvas(page)).toBeVisible();
  await expect(choice(page, '지역', `${HOME_SIDO.name} ${count}`)).toBeVisible();
});

test('내 공고를 고르면 넣은 공고만 남고 줄마다 내 값이 있다', async ({ page }) => {
  await openOpenings(page, 'usual', { view: 'table' });
  const mine = choice(page, '볼 공고', /^내 공고/);
  const count = Number((await mine.innerText()).replace(/\D/g, ''));
  expect(count).toBeGreaterThan(0);
  await mine.click();
  await expect(rows(page)).toHaveCount(count);
  await expect(page).toHaveURL(/who=mine/);
});

test('새 결과가 나와도 그림과 화면 높이는 그대로고, 누르기 전에는 넣지 않는다', async ({
  page
}) => {
  const arrive = await resultsComing(page, 3);
  await openOpenings(page, 'today');
  const height = await documentHeight(page);
  const shifted = await watchShifts(page);
  const reads: string[] = [];
  page.on('request', (request) => {
    if (/opening-days\/\d/.test(request.url())) reads.push(request.url());
  });
  const before = await canvas(page).screenshot();
  await arrive();
  const fresh = page.getByRole('button', { name: '새 결과 3건' });
  await expect(fresh).toBeVisible();
  await drawnStill(page);
  expect(await canvas(page).screenshot()).toEqual(before);
  expect(reads).toEqual([]);
  expect(await documentHeight(page)).toBe(height);
  expect(await shifted()).toBe(0);
  await fresh.click();
  await expect.poll(() => reads.length).toBeGreaterThan(0);
});

test('2,000건이 넘는 날의 표는 내릴 때 이어 붙어 끝까지 간다', async ({ page }) => {
  await openOpenings(page, 'crowded', { area: 'all', view: 'table' });
  const first = await rows(page).count();
  expect(first).toBeLessThan(200);
  await table(page).evaluate((box) => box.scrollTo({ top: box.scrollHeight }));
  await expect.poll(() => rows(page).count()).toBeGreaterThan(first);
});

test.describe('다시 보기가 서지 못하는 폭 1000 창에서 공고 상세로 여는 일', () => {
  test.use({ viewport: { width: 1000, height: 700 } });

  test('방향키로 옮기면 학교와 낙찰값을 읽어 주고, 엔터로 연 공고에서 돌아오면 그 공고와 초점이 그대로다', async ({
    page
  }) => {
    await openOpenings(page, 'usual');
    await slider(page).focus();
    const before = await spoken(page);
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => spoken(page)).not.toBe(before);
    const picked = await spoken(page);
    expect(picked).toMatch(/^[^,]+, 낙찰 \d{2}\.\d{3}%$/);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/auctions\/\d+$/);
    await page.goBack();
    await openingsReady(page);
    expect(await spoken(page)).toBe(picked);
    await expect(slider(page)).toBeFocused();
  });

  test('줄을 가리키면 아래 줄에 그 공고가 서고, 누르면 그 공고가 열린다', async ({ page }) => {
    await openOpenings(page, 'usual');
    const box = (await canvas(page).boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.6);
    const right = await spoken(page);
    await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.6);
    await expect.poll(() => spoken(page)).not.toBe(right);
    const [school = ''] = (await spoken(page)).split(',');
    await expect(page.locator('#main-content').getByText(school, { exact: true })).toBeVisible();
    await page.mouse.click(box.x + box.width * 0.3, box.y + box.height * 0.6);
    await expect(page).toHaveURL(/\/auctions\/\d+$/);
  });

  test('Ctrl을 누른 채 줄을 누르면 새 탭에서 열리고 그림은 그대로 남는다', async ({
    page,
    context
  }) => {
    await openOpenings(page, 'usual');
    const box = (await canvas(page).boundingBox())!;
    const opened = context.waitForEvent('page');
    await canvas(page).click({
      modifiers: ['ControlOrMeta'],
      position: { x: box.width * 0.3, y: box.height * 0.6 }
    });
    const tab = await opened;
    await expect(tab).toHaveURL(/\/auctions\/\d+$/);
    await tab.close();
    await expect(page).toHaveURL(/\/openings/);
  });

  test('표에서 엔터로 연 공고에서 돌아오면 보던 자리와 초점이 그대로고, 순서를 바꾸면 맨 위부터 보인다', async ({
    page
  }) => {
    await openOpenings(page, 'usual');
    await stage(page)
      .getByRole('button', { name: /^그림에 없는 \d+건$/ })
      .click();
    await expect(table(page).locator('[data-hidden-title]')).toBeFocused();
    const reached = await table(page).evaluate((box) => {
      box.scrollTo({ top: 400 });
      return box.scrollTop;
    });
    const opened = await table(page).evaluate((box) => {
      const { top } = box.getBoundingClientRect();
      const link = [...box.querySelectorAll<HTMLElement>('tr[data-auction] a')].find(
        (each) => each.getBoundingClientRect().top > top + 100
      );
      link?.focus({ preventScroll: true });
      return link?.getAttribute('href') ?? '';
    });
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(new RegExp(`${opened}$`));
    await page.goBack();
    await expect(table(page)).toBeVisible();
    await expect(table(page).locator(`a[href="${opened}"]`)).toBeFocused();
    expect(await table(page).evaluate((box) => box.scrollTop)).toBe(reached);

    await stage(page).getByRole('button', { name: '업체 적은 순' }).click();
    await expect.poll(() => table(page).evaluate((box) => box.scrollTop)).toBe(0);
  });
});
