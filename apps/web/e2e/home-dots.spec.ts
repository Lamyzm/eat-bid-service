/**
 * @module 책임: `이번 달 낙찰` 칸을 여닫을 때 공고마다의 점이 네모 그림에서 자기 개찰일로 가고 되돌아오는지를, 그린 점을 세어 확인한다(#1289). 달력이 말하는
 * 날마다의 건수와 그 날에 내려앉은 점의 수를 견준다.
 */
import { expect, test, type Page } from '@playwright/test';

import {
  drawnFlights,
  farthestOutside,
  flying,
  lastFlight,
  listenToDots,
  movedBeyond,
  openedDays,
  squaresOf,
  type DrawnDot,
  type DrawnFrame
} from './support/home/home-dots';
import { slowly } from './support/home/home-motion';
import { homeReady, openHome, pickBusiness, toggle, watchShifts } from './support/home/home-page';

/** 화면의 1px 안이면 같은 자리로 본다. 칸은 소수 px에 서고 읽는 때마다 끝자리가 다를 수 있다. */
const SAME_PLACE = 1;
/** 눈에 띄게 움직였지만 아직 다 가지 않은 거리(px)다. */
const ON_THE_WAY = 40;

type Place = Omit<DrawnDot, 'color'>;

const distance = (from: Place, to: Place) => Math.hypot(from.x - to.x, from.y - to.y);

function farthest(from: readonly Place[], to: readonly Place[]): number {
  expect(from).toHaveLength(to.length);
  return Math.max(...from.map((dot, index) => distance(dot, to[index]!)));
}

async function open(page: Page, account = '10-usual', search = ''): Promise<void> {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await listenToDots(page);
  await openHome(page, { account, search });
}

async function landed(page: Page): Promise<readonly DrawnFrame[]> {
  await expect(flying(page)).toHaveCount(0);
  return await lastFlight(page);
}

/** 한 번 여닫아 펼치는 내용을 받아 둔다. 처음 받는 일이 0.4초(`dotFlightTime.wait`)를 넘으면 점은 날지 않는다. 개발 서버는 처음 받을 때 그 자리에서 컴파일한다. */
async function warmUp(page: Page): Promise<void> {
  await toggle(page, 'results').click();
  await homeReady(page);
  await page.keyboard.press('Escape');
  await homeReady(page);
  await landed(page);
}

/** 날마다 달력이 말하는 건수만큼 점이 그 날의 네모 안에 있고, 첫 색(낙찰)의 점은 `낙찰 N건`만큼이다. */
async function expectAtOwnDay(page: Page, dots: DrawnFrame): Promise<void> {
  const won = dots[0]?.color;
  const days = await openedDays(page);
  const told = days.map(({ name }) => {
    const [, opened = '0', wins = '0'] = /개찰 (\d+)건, 낙찰 (\d+)건/.exec(name) ?? [];
    return { name, opened: Number(opened), won: Number(wins) };
  });
  const seen = days.map(({ name, left, top, right, bottom }) => {
    const inside = dots.filter(({ x, y }) => x > left && x < right && y > top && y < bottom);
    return { name, opened: inside.length, won: inside.filter(({ color }) => color === won).length };
  });
  expect(seen).toEqual(told);
  expect(told.reduce((sum, { opened }) => sum + opened, 0)).toBe(dots.length);
}

for (const [where, size, account] of [
  ['노트북 창', { width: 1366, height: 633 }, '10-usual'],
  ['넓은 모니터 창', { width: 1920, height: 945 }, '10-usual'],
  ['달력 칸이 낮은 휴대폰', { width: 375, height: 812 }, '10-usual'],
  ['하루 공고가 아흔 건쯤인 달', { width: 1366, height: 633 }, '10-busy'],
  ['하루 공고가 백스무 건을 넘어 막대로 그리는 달', { width: 1366, height: 633 }, '10-packed']
] as const)
  test(`${where}에서 칸을 펼치면 점이 자기 개찰일로 가고 닫으면 제 네모로 돌아온다`, async ({
    page
  }) => {
    // 칸을 두 번 여닫고, 단계에서 처음 도는 시험은 개발 서버의 첫 컴파일까지 기다린다.
    test.slow();
    await page.setViewportSize(size);
    await open(page, account);
    await warmUp(page);
    const squares = await squaresOf(page);
    await toggle(page, 'results').click();
    await homeReady(page);
    const there = await landed(page);
    expect(farthest(there[0]!, squares), '떠난 자리').toBeLessThan(SAME_PLACE);
    await expectAtOwnDay(page, there.at(-1)!);
    await page.keyboard.press('Escape');
    await homeReady(page);
    const back = await landed(page);
    expect(farthest(back[0]!, there.at(-1)!), '돌아올 때 떠난 자리').toBeLessThan(SAME_PLACE);
    expect(farthest(back.at(-1)!, await squaresOf(page)), '돌아온 자리').toBeLessThan(SAME_PLACE);
    expect(await farthestOutside(page), '칸 밖으로 나간 거리').toBeLessThan(SAME_PLACE);
  });

test('점이 가는 도중에 닫으면 그때 보이던 자리에서 바로 돌아온다', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 633 });
  await open(page);
  await warmUp(page);
  const flown = (await drawnFlights(page)).length;
  await slowly(page, async () => {
    await toggle(page, 'results').click();
    await movedBeyond(page, flown, ON_THE_WAY);
    await page.keyboard.press('Escape');
    await expect(flying(page)).toHaveCount(1);
    await landed(page);
  });
  const [there, back] = (await drawnFlights(page)).slice(-2) as [
    readonly DrawnFrame[],
    readonly DrawnFrame[]
  ];
  const turned = there.at(-1)!;
  expect(farthest(turned, there[0]!), '닫기 전에 이미 움직였다').toBeGreaterThan(SAME_PLACE);
  expect(farthest(back[0]!, turned), '이어받은 자리').toBeLessThan(SAME_PLACE);
  expect(farthest(back.at(-1)!, await squaresOf(page)), '돌아온 자리').toBeLessThan(SAME_PLACE);
});

test('달을 옮기거나 사업장을 바꿀 때와 다른 달에서 닫을 때는 점이 날지 않는다', async ({
  page
}) => {
  await page.setViewportSize({ width: 1366, height: 633 });
  await open(page, '10-usual', '?open=results');
  const flights = async () => (await drawnFlights(page)).length;
  await page.getByRole('button', { name: '이전 달' }).click();
  await homeReady(page);
  await pickBusiness(page, /온누리미트/);
  await homeReady(page);
  expect(await flights()).toBe(0);
  await page.keyboard.press('Escape');
  await homeReady(page);
  expect(await flights()).toBe(0);
  await expect(page.locator('[data-tile="results"] [data-slot="waffle"]')).toBeVisible();
});

test('점이 나는 동안에도 달력의 글과 단추는 제자리에 있고 화면이 밀리지 않는다', async ({
  page
}) => {
  await page.setViewportSize({ width: 1366, height: 633 });
  await open(page);
  await warmUp(page);
  const shifts = await watchShifts(page);
  await slowly(page, async () => {
    await toggle(page, 'results').click();
    await expect(flying(page)).toHaveCount(1);
    // 그림만 감추고 날짜와 건수는 보이며 바로 누를 수 있다.
    const day = page.locator('[data-expanded] [data-day]:not(:disabled)').first();
    await expect(day).toBeVisible();
    await expect(day.locator('[data-slot="calendar-day-count"]')).toBeVisible();
    await expect(day.locator('[data-dots]').first()).toHaveCSS('visibility', 'hidden');
    await day.click();
    await expect(day).toHaveAttribute('aria-pressed', 'true');
    await landed(page);
  });
  await expect(
    page.locator('[data-expanded] [data-dots]').filter({ visible: true }).first()
  ).toBeVisible();
  expect(await shifts()).toBe(0);
});
