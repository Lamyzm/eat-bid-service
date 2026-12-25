/**
 * @module 책임: 다시 보기(#1294)로 들어가는 길과, 들어온 뒤 지역과 사업장이 맞물리는 일을 확인한다 — 홈의 내 결과, 공고 상세의 명단, 공고가 많은 날의 지역,
 * 보는 동안 바꾼 사업장.
 */
import { expect, test, type Page } from '@playwright/test';

import { NOTICE, openNotice } from './support/auction-board/board-page';
import { openHome, pickBusiness, sheet, signInHome } from './support/home/home-page';
import { openingDayAt } from './support/openings/notices';
import {
  addressOf,
  headingOf,
  openOpenings,
  openingsReady,
  rows,
  stage
} from './support/openings/openings-page';
import { REPLAY_SCENES, type ReplayScene } from './support/openings/replay-scenes';

test.use({ viewport: { width: 1366, height: 633 } });

const auctionOf = (scene: ReplayScene) => `${8_000_001 + REPLAY_SCENES.indexOf(scene)}`;
const playButton = (page: Page) =>
  page.getByRole('button', { name: /^(처음부터 보기|이어서 보기|멈추기)$/ });
const title = (page: Page) => page.locator('#main-content [data-slot="swap-side"]:not([inert]) h1');
/** 내 시도가 아닌 지역을 골랐을 때 그 이름이 서는 단추다. */
const otherArea = (page: Page) => page.getByRole('button', { name: /^다른 지역/ });
/** 다시 보기가 서지 못하는 폭이다. */
const NARROW = { width: 1000, height: 700 };

test('홈의 결과가 나온 내 공고에서 그 공고를 처음부터 다시 본다', async ({ page }) => {
  await openHome(page, { account: '10-quiet', search: '?open=results' });
  const line = sheet(page)
    .getByRole('listitem')
    .filter({ has: page.locator('[data-tip]') })
    .first();
  await line.getByRole('button').first().click();
  const link = line.getByRole('link', { name: /다시 보기$/ });
  await expect(link).toHaveAttribute(
    'href',
    /^\/openings\?day=\d{4}-\d{2}-\d{2}&area=all&who=mine&auction=\d+&play=1$/
  );
  await page.setViewportSize(NARROW);
  await expect(line.getByRole('link', { name: /공고 보기$/ })).toBeVisible();
  await expect(link).toBeHidden();
});

test('명단이 나온 공고 상세에서 그 공고를 처음부터 다시 본다', async ({ page }) => {
  await openNotice(page, NOTICE.opened, { open: 'roster' });
  const link = sheet(page).getByRole('link', { name: '개찰 다시 보기' });
  await expect(link).toHaveAttribute(
    'href',
    new RegExp(`^/openings\\?day=\\d{4}-\\d{2}-\\d{2}&near=\\d+&auction=${NOTICE.opened}&play=1$`)
  );
  await page.setViewportSize(NARROW);
  await expect(link).toBeHidden();
});

test('나갔다가 같은 링크로 곧바로 다시 들어와도 처음부터 재생한다', async ({ page }) => {
  await openHome(page, { account: '10-quiet' });
  const address = addressOf('replays', { area: 'all', auction: auctionOf('usual'), play: '1' });
  const enter = () =>
    page.evaluate((href) => {
      const { next } = window as unknown as { next: { router: { push(href: string): void } } };
      next.router.push(href);
    }, address);
  const lastStage = page.locator('#main-content ol').getByRole('button').last();
  await enter();
  await expect(playButton(page)).toHaveText('멈추기', { timeout: 30_000 });
  await lastStage.click();
  await expect(playButton(page)).toHaveText('이어서 보기');

  await page.goBack();
  await expect(page).toHaveURL(/\/home/);
  await enter();
  await expect(playButton(page)).toHaveText('멈추기', { timeout: 10_000 });
  await expect(page.locator('#main-content ol').getByRole('button').first()).toHaveAttribute(
    'aria-current',
    'step'
  );
});

test('공고가 많은 날의 공고를 열면 내 시도가 아니라 그 공고의 시도로 열고 주소에 남긴다', async ({
  page
}) => {
  await openOpenings(page, 'crowded', { view: 'table' });
  await page.getByRole('button', { name: '다른 지역' }).click();
  await page
    .getByRole('dialog', { name: '다른 지역 고르기' })
    .getByRole('button', { name: /^서울/ })
    .click();
  await expect(otherArea(page)).toHaveText(/서울/);
  await openingsReady(page);
  const opened = new URL(
    (await rows(page).nth(3).getByRole('link').first().getAttribute('href'))!,
    page.url()
  ).searchParams;
  const [near, auction] = [opened.get('area')!, opened.get('auction')!];

  await page.goto(addressOf('crowded', { near, auction, play: '1' }));
  await expect(playButton(page)).toHaveText('멈추기', { timeout: 30_000 });
  await expect(page).toHaveURL(({ searchParams }) => {
    const kept = Object.fromEntries(searchParams);
    return (
      Object.keys(kept).length === 3 &&
      kept.day === openingDayAt('crowded') &&
      kept.area === near &&
      kept.auction === auction
    );
  });
  await page.reload();
  await expect(playButton(page)).toHaveText('처음부터 보기', { timeout: 30_000 });

  await page.keyboard.press('Escape');
  await expect(title(page)).toHaveText(headingOf('crowded'));
  await expect(otherArea(page)).toHaveText(/서울/);
});

test('다시 보는 동안 사업장을 바꾸면 보던 공고가 목록에 있을 때만 그대로 둔다', async ({
  page
}) => {
  await signInHome(page, '10');
  const auction = auctionOf('usual');
  await page.goto(addressOf('replays', { area: 'all', auction }));
  await expect(playButton(page)).toBeEnabled({ timeout: 30_000 });
  const school = (await title(page).textContent())!;
  // 이날 공고에는 앞의 세 곳만 넣었다.
  await pickBusiness(page, '소담축산');
  await expect(page).toHaveURL(/biz=\d+/);
  await expect(title(page)).toHaveText(school);
  await expect(playButton(page)).toBeEnabled();

  await page.goto(addressOf('replays', { area: 'all', who: 'mine', auction }));
  await expect(playButton(page)).toBeEnabled({ timeout: 30_000 });
  await pickBusiness(page, '소담축산');
  await expect(title(page)).toHaveText(headingOf('replays'));
  await expect(page).not.toHaveURL(/auction=/);
  await expect(stage(page).getByText('이날 넣은 공고가 없어요').first()).toBeVisible();
});
