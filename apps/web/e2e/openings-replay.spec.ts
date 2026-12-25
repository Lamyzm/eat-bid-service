/**
 * @module 책임: 전국 개찰의 다시 보기(#1294)를 여닫고 재생하는 일을 실제 브라우저에서 확인한다 — 줄과 표와 링크로 열기, 네 단계와 자판, 앞뒤 공고, 닫은 뒤의
 * 자리와 초점, 재생하는 동안 그림 밖이 움직이지 않는지.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';

import { watchShifts } from './support/home/home-motion';
import { signInHome } from './support/home/home-page';
import {
  addressOf,
  canvas,
  headingOf,
  openOpenings,
  openingsReady,
  rows,
  slider,
  spoken,
  stage,
  table
} from './support/openings/openings-page';
import { REPLAY_SCENES, type ReplayScene } from './support/openings/replay-scenes';

test.use({ viewport: { width: 1366, height: 633 } });

/** 장면마다 공고 하나다(`support/openings/notices.ts`). */
const auctionOf = (scene: ReplayScene) => `${8_000_001 + REPLAY_SCENES.indexOf(scene)}`;

const theater = (page: Page) => stage(page).locator('[data-slot="replay-stage"]');
const roster = (page: Page) => theater(page).getByRole('complementary', { name: '업체 명단' });
const playButton = (page: Page) =>
  page.getByRole('button', { name: /^(처음부터 보기|이어서 보기|멈추기)$/ });
const stages = (page: Page) => page.locator('#main-content ol').getByRole('button');
const back = (page: Page) => page.getByRole('button', { name: `‹ ${headingOf('replays')}` });
/** 하루 화면과 다시 보기의 제목 줄은 잠깐 겹쳐 바뀐다. 지금 쓰는 쪽의 제목이다. */
const title = (page: Page) => page.locator('#main-content [data-slot="swap-side"]:not([inert]) h1');
const titleText = async (page: Page) => (await title(page).textContent()) ?? '';

async function openReplay(
  page: Page,
  scene: ReplayScene,
  search: Readonly<Record<string, string>> = {}
): Promise<void> {
  await signInHome(page, '10');
  await page.goto(addressOf('replays', { area: 'all', auction: auctionOf(scene), ...search }));
  await expect(playButton(page)).toBeEnabled({ timeout: 30_000 });
}

test('줄을 누르면 그 자리에서 결과 장면이 열리고, 닫으면 그 공고와 초점이 그대로다', async ({
  page
}) => {
  await openOpenings(page, 'replays', { area: 'all' });
  await slider(page).focus();
  await page.keyboard.press('ArrowRight');
  const picked = await spoken(page);
  const [school = ''] = picked.split(',');
  // 명단을 미리 받아 두면 초점이 바로 재생 단추로 간다. 연 엔터가 그 단추까지 누르면 안 된다.
  await page.waitForResponse(/\/auctions\/\d+\/roster/);
  await page.keyboard.press('Enter');
  await expect(title(page)).toContainText(school);
  await expect(page).toHaveURL(/auction=\d+/);
  await expect(playButton(page)).toHaveText('처음부터 보기');
  await expect(playButton(page)).toBeFocused();
  await expect(roster(page).getByText('낙찰', { exact: true })).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(theater(page)).toHaveCount(0);
  await expect(title(page)).toHaveText(headingOf('replays'));
  await expect(page).not.toHaveURL(/auction=/);
  expect(await spoken(page)).toBe(picked);
  await expect(slider(page)).toBeFocused();
});

test('누른 줄이 넓어지며 무대가 된다', async ({ page }) => {
  await openOpenings(page, 'replays', { area: 'all' });
  await slider(page).focus();
  await page.keyboard.press('ArrowRight');
  await page.waitForResponse(/\/auctions\/\d+\/roster/);
  const lasted = await stage(page).evaluateHandle((box) => {
    const { promise, resolve } = Promise.withResolvers<number>();
    let since: number | null = null;
    new MutationObserver(() => {
      const moving = box.querySelector('[data-slot="replay-stage"] canvas[data-moving]') !== null;
      if (moving) since ??= performance.now();
      else if (since !== null) resolve(performance.now() - since);
    }).observe(box, { subtree: true, childList: true, attributeFilter: ['data-moving'] });
    return { promise };
  });
  await page.keyboard.press('Enter');
  // 여는 움직임은 0.8초다. 도중에 끝으로 건너뛰면 몇 장 만에 끝난다.
  expect(await lasted.evaluate(({ promise }) => promise)).toBeGreaterThan(500);
});

test('링크로 들어와 닫는 동안에도 보던 그림이 남아 있다', async ({ page }) => {
  await openReplay(page, 'usual', { play: '1' });
  await stages(page).last().click();
  await expect(playButton(page)).toHaveText('처음부터 보기');
  // 낙찰의 노란 표시가 그려진 장을 센다. 양옆에서 돌아오는 하루 그림에도 노란 점이 조금 있어 그보다 많은 장만 본다.
  const drawn = await theater(page).evaluateHandle((box, AWARD_MARK) => {
    const picture = box.querySelector('canvas')!;
    const { promise, resolve } = Promise.withResolvers<number>();
    let frames = 0;
    const watch = () => {
      if (!box.isConnected) return resolve(frames);
      if (box.getAttribute('data-open') === 'false') {
        const { data } = picture
          .getContext('2d')!
          .getImageData(0, 0, picture.width, picture.height);
        const isAward = (red: number, at: number) =>
          at % 4 === 0 && red > 200 && data[at + 1]! > 140 && data[at + 2]! < 110;
        if (data.filter(isAward).length > AWARD_MARK) frames += 1;
      }
      requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);
    return { promise };
  }, 100);
  await page.keyboard.press('Escape');
  expect(await drawn.evaluate(({ promise }) => promise)).toBeGreaterThan(3);
});

/** 재생하는 동안 금액이 가장 높은 업체를 누른다. 결과 명단의 아래쪽이라 낙찰 업체와 함께 보이지 않는다. 그 사이에도 줄이 늘어 자리가 아니라 업체로 찾는다. */
async function pressHighest(page: Page): Promise<void> {
  const highest = await roster(page)
    .locator('[data-bid]')
    .evaluateAll((rows: HTMLElement[]) => {
      const rates = rows.map((row) => ({
        bid: row.dataset.bid,
        rate: Number(/([\d.]+)%/u.exec(row.textContent ?? '')?.[1])
      }));
      return rates.toSorted((one, other) => other.rate - one.rate)[0]?.bid;
    });
  await roster(page).locator(`[data-bid="${highest}"]`).click();
}

async function expectAwardInView(page: Page): Promise<void> {
  await expect(playButton(page)).toHaveText('처음부터 보기', { timeout: 20_000 });
  const pressed = roster(page).locator('[aria-pressed="true"]');
  await expect(pressed).toBeFocused();
  await expect(pressed).not.toBeInViewport();
  await expect(roster(page).locator('[data-awarded]')).toBeInViewport({ ratio: 1 });
}

test('값이 들어오는 동안 업체를 눌러 두어도 결과 명단은 낙찰 업체가 보이는 자리에서 열린다', async ({
  page
}) => {
  await openReplay(page, 'usual', { play: '1' });
  await expect(roster(page).getByRole('button').nth(12)).toBeAttached();
  await pressHighest(page);
  await expect(stages(page).nth(0)).toHaveAttribute('aria-current', 'step');
  await expectAwardInView(page);
});

test('하한을 긋는 동안 업체를 눌러 두어도 결과 명단은 낙찰 업체가 보이는 자리에서 열린다', async ({
  page
}) => {
  await openReplay(page, 'usual');
  await stages(page).nth(2).click();
  await expect(roster(page).locator('[data-awarded]')).toHaveCount(0);
  await playButton(page).click();
  await pressHighest(page);
  await expectAwardInView(page);
});

test('명단은 Tab 한 자리이고, 화살표로 업체를 옮기며, 공고를 넘겨도 초점을 잃지 않는다', async ({
  page
}) => {
  await openReplay(page, 'usual');
  const firms = roster(page).getByRole('button');
  await expect(roster(page).locator('button[tabindex="0"]')).toHaveCount(1);
  await firms.and(page.locator('[tabindex="0"]')).focus();
  await expect(roster(page).locator('[data-awarded] button')).toBeFocused();
  await page.keyboard.press('Home');
  await expect(firms.first()).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(firms.nth(1)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(firms.nth(1)).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Tab');
  await expect(playButton(page)).toBeFocused();

  await page.keyboard.press('Shift+Tab');
  await expect(firms.nth(1)).toBeFocused();
  const before = await titleText(page);
  await page.keyboard.press('ArrowRight');
  await expect(title(page)).not.toHaveText(before);
  await expect(playButton(page)).toBeFocused();
});

test('재생하면 네 단계를 지나 결과로 끝나고, 낙찰 전에는 누가 낙찰인지 보이지 않는다', async ({
  page
}) => {
  await openReplay(page, 'usual', { play: '1' });
  await expect(page).not.toHaveURL(/play=/);
  await expect(playButton(page)).toHaveText('멈추기');
  await expect(stages(page).nth(0)).toHaveAttribute('aria-current', 'step');
  await expect(roster(page).getByText('넣은 순서')).toBeVisible();
  for (const [index, name] of ['넣은 값', '고른 번호', '하한'].entries()) {
    await stages(page).filter({ hasText: name }).click();
    await expect(stages(page).nth(index)).toHaveAttribute('aria-current', 'step');
    await expect(playButton(page)).toHaveText('이어서 보기');
    await expect(roster(page).getByText('낙찰', { exact: true })).toHaveCount(0);
  }
  await playButton(page).click();
  await expect(playButton(page)).toHaveText('처음부터 보기', { timeout: 10_000 });
  await expect(stages(page).nth(3)).toHaveAttribute('aria-current', 'step');
  await expect(roster(page).getByText('기초금액 대비')).toBeVisible();
  await expect(page.locator('#main-content [aria-live="polite"]').last()).toHaveText(/낙찰/);
});

test('Space를 누르고 있어도 한 번만 바뀐다', async ({ page }) => {
  await openReplay(page, 'usual');
  await playButton(page).evaluate((button) => button.blur());
  await page.keyboard.down('Space');
  await page.keyboard.down('Space');
  await page.keyboard.up('Space');
  await expect(playButton(page)).toHaveText('멈추기');
});

test('Space로 재생하고 멈추고, 좌우 화살표로 앞뒤 공고를 본다', async ({ page }) => {
  await openReplay(page, 'no-candidates');
  await page.keyboard.press('Space');
  await expect(playButton(page)).toHaveText('멈추기');
  await page.keyboard.press('Space');
  await expect(playButton(page)).toHaveText('이어서 보기');

  const [first, length] = [await titleText(page), await page.evaluate(() => history.length)];
  await page.keyboard.press('ArrowRight');
  await expect(title(page)).not.toHaveText(first);
  await expect(playButton(page)).toHaveText('처음부터 보기');
  await page.keyboard.press('ArrowLeft');
  await expect(title(page)).toHaveText(first);
  // 앞뒤 공고는 방문 기록에 쌓지 않는다. 뒤로 한 번이면 하루 그림이다.
  expect(await page.evaluate(() => history.length)).toBe(length);
});

test('그림을 눌러 멈춘 뒤 닫아도 초점이 보던 공고로 돌아간다', async ({ page }) => {
  await openOpenings(page, 'replays', { area: 'all' });
  await slider(page).focus();
  await page.keyboard.press('Enter');
  await expect(playButton(page)).toBeFocused();
  await page.keyboard.press('Space');
  await expect(stages(page).first()).toHaveAttribute('aria-current', 'step');
  await theater(page).locator('canvas').click();
  await expect(playButton(page)).toHaveText('이어서 보기');
  await expect(playButton(page)).not.toBeFocused();
  await page.keyboard.press('Escape');
  await expect(theater(page)).toHaveCount(0);
  await expect(slider(page)).toBeFocused();
});

test('명단의 행에 마우스를 올려도 낙찰과 내 값의 색이 그대로다', async ({ page }) => {
  await openReplay(page, 'usual');
  const colorsOf = (row: Locator) =>
    row.evaluate((button) => {
      const { color, backgroundColor } = getComputedStyle(button);
      return { color, backgroundColor };
    });
  const rowsInColor = [
    roster(page).locator('[data-awarded] button'),
    roster(page)
      .getByRole('button', { name: /내 사업장/ })
      .first()
  ];
  for (const row of rowsInColor) {
    const { color, backgroundColor } = await colorsOf(row);
    await row.hover();
    await expect.poll(async () => (await colorsOf(row)).backgroundColor).not.toBe(backgroundColor);
    // 바탕이 다 바뀐 뒤의 글자 색을 본다.
    await row.evaluate((button) =>
      Promise.all(button.getAnimations().map((each) => each.finished))
    );
    expect((await colorsOf(row)).color).toBe(color);
  }
});

test('뒤로 가면 다시 보기만 닫히고, 앞으로 가면 다시 열린다', async ({ page }) => {
  await openOpenings(page, 'replays', { area: 'all' });
  await slider(page).focus();
  await page.keyboard.press('Enter');
  await expect(playButton(page)).toBeEnabled();
  await page.getByRole('button', { name: '다음 공고' }).click();
  const school = await titleText(page);
  await page.goBack();
  await expect(title(page)).toHaveText(headingOf('replays'));
  await page.goForward();
  await expect(title(page)).toHaveText(school);
  await expect(playButton(page)).toBeFocused();
});

test('표에서 열고 닫으면 보던 행과 초점이 그대로다', async ({ page }) => {
  await openOpenings(page, 'replays', { area: 'all', view: 'table' });
  const link = rows(page).nth(6).getByRole('link').first();
  const opened = await link.getAttribute('href');
  await link.focus();
  await page.keyboard.press('Enter');
  await expect(playButton(page)).toBeFocused();
  await expect(table(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(theater(page)).toHaveCount(0);
  await expect(table(page).locator(`a[href="${opened}"]`).first()).toBeFocused();
});

test('표에 아직 붙지 않은 줄의 공고를 보다가 닫아도 그 줄로 돌아간다', async ({ page }) => {
  await openOpenings(page, 'usual', { area: 'all', view: 'table' });
  const first = await rows(page).count();
  await rows(page).last().scrollIntoViewIfNeeded();
  await expect.poll(() => rows(page).count()).toBeGreaterThan(first);
  const late = rows(page).nth(first + 2);
  const auction = (await late.getAttribute('data-auction'))!;
  await expect(late.getByRole('link').first()).toHaveAttribute('href', /^\/openings\?/);

  await page.goto(addressOf('usual', { area: 'all', view: 'table', auction }));
  await expect(playButton(page)).toBeEnabled({ timeout: 30_000 });
  await page.keyboard.press('Escape');
  await expect(theater(page)).toHaveCount(0);
  const row = table(page).locator(`[data-auction="${auction}"]`);
  await expect(row.getByRole('link').first()).toBeFocused();
  await expect(row).toBeInViewport();
});

test('표에 적힌 하한과 낙찰이 다시 보기의 명단에도 같은 숫자로 있다', async ({ page }) => {
  await openOpenings(page, 'replays', { area: 'all', view: 'table' });
  const scenes = ['usual', 'many-mine', 'not-mine'] as const;
  const listed = [];
  for (const scene of scenes) {
    const text = await table(page)
      .locator(`[data-auction="${auctionOf(scene)}"]`)
      .innerText();
    const [floor, award] = text.match(/\d+\.\d{3}%/gu) ?? [];
    listed.push({ scene, floor: floor!, award: award! });
  }
  for (const { scene, floor, award } of listed) {
    await openReplay(page, scene);
    await expect(roster(page).getByText(`하한 ${floor}`)).toBeVisible();
    const winner = roster(page).getByRole('button').filter({ hasText: '낙찰' });
    await expect(winner.filter({ hasText: award })).toHaveCount(1);
  }
});

test('재생하는 동안 그림 밖의 글과 단추가 움직이지 않는다', async ({ page }) => {
  await openReplay(page, 'usual');
  const outside = () =>
    page.locator('#main-content').evaluate((main) =>
      [...main.querySelectorAll('h1, button, a, li, canvas, aside')]
        .filter((each) => each.checkVisibility() && each.closest('aside ul') === null)
        .map((each) => {
          const { x, y, width, height } = each.getBoundingClientRect();
          return [each.tagName, x, y, width, height].join(' ');
        })
    );
  const before = await outside();
  const shifted = await watchShifts(page);
  await playButton(page).click();
  await expect(playButton(page)).toHaveText('멈추기');
  await expect(stages(page).nth(1)).toHaveAttribute('aria-current', 'step', { timeout: 10_000 });
  expect(await outside()).toEqual(before);
  await expect(playButton(page)).toHaveText('처음부터 보기', { timeout: 20_000 });
  expect(await outside()).toEqual(before);
  expect(await shifted()).toBe(0);
});

test('명단에는 1366×633 창에서 업체가 8곳 넘게 보이고, 닫힌 명단에는 초점이 가지 않는다', async ({
  page
}) => {
  await openReplay(page, 'usual');
  const list = roster(page).getByRole('list');
  const seen = await list.evaluate((box) => {
    const { top, bottom } = box.getBoundingClientRect();
    return [...box.querySelectorAll('button')].filter((row) => {
      const at = row.getBoundingClientRect();
      return at.top >= top && at.bottom <= bottom;
    }).length;
  });
  expect(seen).toBeGreaterThanOrEqual(8);

  await back(page)
    .or(page.getByRole('button', { name: headingOf('replays') }))
    .click();
  await expect(theater(page)).toHaveCount(0);
  await expect(stages(page)).toHaveCount(0);
});

test('다시 볼 수 없는 공고와 좁은 창은 공고 상세로 간다', async ({ page }) => {
  await signInHome(page, '10');
  await page.goto(addressOf('replays', { area: 'all', auction: auctionOf('no-floor') }));
  await expect(page).toHaveURL(new RegExp(`/auctions/${auctionOf('no-floor')}$`));
  await page.setViewportSize({ width: 1000, height: 700 });
  await page.goto(addressOf('replays', { area: 'all', auction: auctionOf('usual') }));
  await expect(page).toHaveURL(new RegExp(`/auctions/${auctionOf('usual')}$`));
});

test('Ctrl을 누른 채 줄을 누르면 새 탭에서 다시 보기가 열린다', async ({ page, context }) => {
  await openOpenings(page, 'replays', { area: 'all' });
  const box = (await canvas(page).first().boundingBox())!;
  const opened = context.waitForEvent('page');
  await canvas(page)
    .first()
    .click({ modifiers: ['ControlOrMeta'], position: { x: box.width * 0.3, y: box.height * 0.6 } });
  const tab = await opened;
  await expect(tab).toHaveURL(/\/openings\?.*auction=\d+/);
  await expect(playButton(tab)).toHaveText('처음부터 보기', { timeout: 30_000 });
  await tab.close();
  await openingsReady(page);
  await expect(theater(page)).toHaveCount(0);
});

test('결과 모름인 공고는 하한까지만 재생하고 마지막 단계를 누를 수 없다', async ({ page }) => {
  await openReplay(page, 'unknown');
  await expect(stages(page).last()).toHaveText('결과 모름');
  await expect(stages(page).last()).toBeDisabled();
  await expect(roster(page).getByText('낙찰', { exact: true })).toHaveCount(0);
});
