/** 공고 상세 시험이 함께 쓰는 화면 손잡이다. 공고 번호의 뜻은 `world.ts`가 정한다. */
import { expect, test, type Page } from '@playwright/test';

import { homeReady, settled, signInHome } from '../home/home-page';
import { BOARD_RESET_PATH, BOARD_ROSTER_ARRIVE_PATH } from './world';

/** 공고마다 화면이 서는 상태다. */
export const NOTICE = {
  opened: '9301',
  upcoming: '9302',
  waiting: '9303',
  /** 하한율 88%라 eatbid 값을 내지 않는, 개찰 전 공고다. */
  upcomingOtherFloor: '9310',
  failed: '9304',
  otherFloor: '9305',
  oneBidder: '9306',
  readFailure: '9308',
  slow: '9309'
} as const;

export const DETAIL_TILES = ['roster', 'past', 'region', 'rec', 'firms'] as const;
export type DetailTileId = (typeof DETAIL_TILES)[number];

export const tile = (page: Page, id: DetailTileId) => page.locator(`[data-tile="${id}"]`);
export const toggle = (page: Page, id: DetailTileId) =>
  tile(page, id).locator('[data-slot="tile-toggle"]');
/** 학교 이름과 단계 표지, 사실 한 줄이 서는 머리다. */
export const header = (page: Page) => page.locator('#main-content header').first();
export const sheet = (page: Page) => page.locator('[data-expanded] [data-slot="tile-sheet"]');

/** 펼친 내용이 다 들어오고 자리를 잡을 때까지 기다린다. */
export async function opened(page: Page, id: DetailTileId): Promise<void> {
  await expect(toggle(page, id)).toHaveAttribute('aria-expanded', 'true');
  await expect(sheet(page)).toBeVisible();
  await expect(tile(page, id).locator('[data-slot="skeleton"]')).toHaveCount(0);
  await expect(page.locator('[data-flying]')).toHaveCount(0);
  await settled(page);
}

/** 명단 대기 공고(9303)의 명단을 나오게 하거나 되돌린다. 시험용 응답 서버의 상태라 다음 시험을 위해 꼭 되돌린다. */
const control = async (page: Page, path: string) => {
  const { fixtureOrigin } = test.info().config.metadata as { readonly fixtureOrigin: string };
  expect((await page.request.get(`${fixtureOrigin}${path}`)).status()).toBe(204);
};
export const arriveRoster = (page: Page) => control(page, BOARD_ROSTER_ARRIVE_PATH);
export const resetRoster = (page: Page) => control(page, BOARD_RESET_PATH);

/** 목록을 맨 위로 올린다. 붙은 표 머리 아래로 지나가는 줄은 가려진 것인데 재는 도구는 겹친 글로 센다. */
export async function toTop(page: Page): Promise<void> {
  await page.evaluate(() => {
    for (const list of document.querySelectorAll('[data-slot="tile-sheet"] *'))
      if (list.scrollTop > 0) list.scrollTop = 0;
  });
}

export async function openNotice(
  page: Page,
  notice: string,
  { account = '10', open }: { readonly account?: string; readonly open?: DetailTileId } = {}
): Promise<void> {
  await signInHome(page, account);
  await page.goto(`/auctions/${notice}${open === undefined ? '' : `?open=${open}`}`);
  await homeReady(page);
  if (open !== undefined) await opened(page, open);
}
