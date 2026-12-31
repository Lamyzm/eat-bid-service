/**
 * @module 책임: 다시 보기(#1294)의 업체 명단을 실제 브라우저에서 확인한다 — 자판으로 옮기기, 누른 업체와 낙찰 업체가 보이는 자리, 행의 색, 표와 같은 숫자,
 * 한 번에 보이는 업체 수.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';

import { headingOf, openOpenings, table } from './support/openings/openings-page';
import {
  auctionOf,
  back,
  openReplay,
  playButton,
  roster,
  stages,
  theater,
  title,
  titleText
} from './support/openings/replay-page';

test.use({ viewport: { width: 1366, height: 633 } });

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

const colorsOf = (row: Locator) =>
  row.evaluate((button) => {
    const { color, backgroundColor } = getComputedStyle(button);
    return { color, backgroundColor };
  });

test('명단의 행에 마우스를 올려도 낙찰과 내 값의 색이 그대로다', async ({ page }) => {
  await openReplay(page, 'usual');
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
