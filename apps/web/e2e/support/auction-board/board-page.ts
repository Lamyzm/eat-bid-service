/** 공고 상세 시험이 함께 쓰는 화면 손잡이다. 공고 번호의 뜻은 `world.ts`가 정한다. */
import { expect, test, type Page } from '@playwright/test';

import { homeReady, settled, signInHome, TILE_CORNER } from '../home/home-page';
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
  /** 내 사업장이 한 곳도 넣지 않은, 명단이 나온 공고다. */
  notEntered: '9313',
  /** 내 사업장이 한 곳도 넣지 않은, 유찰된 공고다. */
  failedNotEntered: '9314',
  /** 한 해 앞에 개찰한 육류 공고다. 앞뒤로 같은 품목의 공고가 이어진다. */
  longAgo: '9412',
  /** 한 해 앞에 유찰된 육류 공고다. 세울 낙찰 공고 가운데 이 공고가 없다. */
  failedLongAgo: '9315',
  readFailure: '9308',
  slow: '9309'
} as const;

export const DETAIL_TILES = ['roster', 'past', 'region', 'rec', 'firms'] as const;
export type DetailTileId = (typeof DETAIL_TILES)[number];

export const tile = (page: Page, id: DetailTileId) => page.locator(`[data-tile="${id}"]`);
export const toggle = (page: Page, id: DetailTileId) =>
  tile(page, id).locator('[data-slot="tile-toggle"]');
/** 칸을 펼친다. 파란 칸은 가운데에 사업장 칸이 서서 빈 모서리를 누른다. */
export const pressTile = (page: Page, id: DetailTileId) => toggle(page, id).click(TILE_CORNER);
/** 학교 이름과 단계 표지, 사실 한 줄이 서는 머리다. */
export const header = (page: Page) => page.locator('#main-content header').first();
export const sheet = (page: Page) => page.locator('[data-expanded] [data-slot="tile-sheet"]');

/** 맨 위 파란 칸에서 사업장을 고르는 칸이다. 칸을 덮은 단추가 고르고, 그 안의 작은 단추가 복사한다. */
const cells = (page: Page) => tile(page, 'roster').locator('[data-slot="business-cell"]');
export const businessCell = (page: Page, name: string) =>
  cells(page).filter({ has: page.locator('[data-slot="cell-name"]', { hasText: name }) });
/** 화면이 기준으로 삼은 사업장의 칸이다. */
export const pickedCell = (page: Page) => cells(page).and(page.locator('[data-picked]'));
/** 고른 사업장의 값과 금액, 복사가 서는 자리다. */
export const standingValue = (page: Page) =>
  tile(page, 'roster').locator('[data-slot="notice-value"]');
/** 등수나 남은 시간이 크게 서는 자리다. */
export const leadNumber = (page: Page) =>
  tile(page, 'roster').locator('[data-slot="notice-number"]');

export async function pickStanding(page: Page, name: string): Promise<void> {
  await businessCell(page, name).locator('[aria-pressed]').click();
  await expect(pickedCell(page)).toContainText(name);
  await settled(page);
}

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
  // 머리의 계정 이름이 늦게 들어오며 옆 단추를 민다. 이 화면의 밀림이 아니라 다 들어온 뒤부터 본다.
  await expect(page.getByRole('banner')).not.toContainText('계정 확인 중');
  if (open !== undefined) await opened(page, open);
}
