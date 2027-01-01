/** 넣을 공고(`/work`, #1249) 시험이 함께 쓰는 화면 손잡이와, 화면 숫자를 원천 공고에서 다시 세는 셈이다. 계정은 쿠키 `fixture-work-<사업장 수>[-<장면>]`이 고른다. */
import { expect, test, type Page } from '@playwright/test';

import { SESSION_COOKIE_NAME } from '../session-fixture';
import { settled } from '../home/home-page';
import { WORK_SESSION_COOKIE_PREFIX } from './account';
import { matches, type NoticeNarrowing } from './filter';
import { openWorkNotices, untilNextDay, type WorkNotice } from './notices';

export { RECENT, RECENT_AREAS, RECENT_KINDS } from './recent';

export const WORK_TILES = ['list', 'due', 'area', 'item', 'value'] as const;
export type WorkTileId = (typeof WORK_TILES)[number];

const main = (page: Page) => page.locator('#main-content');
export const tile = (page: Page, id: WorkTileId) => main(page).locator(`[data-tile="${id}"]`);
export const tileToggle = (page: Page, id: WorkTileId) =>
  tile(page, id).locator('[data-slot="tile-toggle"]');
export const rows = (page: Page) => main(page).locator('[data-slot="notice-row"]');
/** 지금 걸린 거름이다. 누르면 그 거름만 빠진다. `품목 미표시`는 걸리지 않아도 서 있다. */
export const chip = (page: Page, key: string) => main(page).locator(`[data-chip="${key}"]`);
/** `조건` 판에서 켜고 끄는 거름이다. 판은 본문 밖에 그려진다. */
export const option = (page: Page, key: string) =>
  page.locator(`[data-slot="more-conditions"] [data-option="${key}"]`);
export const card = (page: Page) => main(page).locator('[data-slot="notice-card"]');
export const clear = (page: Page) => page.getByRole('button', { name: '조건 초기화' });
export const nameSearch = (page: Page) =>
  page.getByRole('searchbox', { name: '학교·지역 이름으로 찾기' });
/** 목록의 이름과 수다(`마감 전 1,100건`). */
export const total = (page: Page) => main(page).locator('[data-slot="notices-head"] h3');
export const every = (page: Page) => main(page).locator('[data-slot="notices-every"]');

/** 이름 찾기와 칸이 따로 없는 거름은 `조건` 판 안에 있다. */
export async function openConditions(page: Page): Promise<void> {
  if (await nameSearch(page).isVisible()) return;
  await main(page).getByRole('button', { name: '조건', exact: true }).click();
  await expect(nameSearch(page)).toBeVisible();
}

export async function findName(page: Page, text: string): Promise<void> {
  await openConditions(page);
  await nameSearch(page).fill(text);
}

/** 판을 닫아 뒤의 칩과 목록을 누를 수 있게 한다. */
export async function closeConditions(page: Page): Promise<void> {
  if (!(await nameSearch(page).isVisible())) return;
  await main(page).getByRole('button', { name: '조건', exact: true }).click();
  await expect(nameSearch(page)).toHaveCount(0);
}

/**
 * 시험 하나가 끝나기 전에 자정이 오면 자정을 넘긴 뒤 시작한다. 자정을 사이에 두면 화면과 시험이 서로 다른 날의 공고를 센다. 기다린 만큼 제한 시간도 늘린다.
 */
async function startWithinOneDay(): Promise<void> {
  const { timeout } = test.info();
  const left = untilNextDay(Date.now());
  if (left > timeout) return;
  const wait = left + 1_000;
  test.setTimeout(timeout + wait);
  await new Promise((resolve) => setTimeout(resolve, wait));
}

export async function signInWork(page: Page, account: string): Promise<void> {
  await startWithinOneDay();
  await page.context().addCookies([
    {
      name: SESSION_COOKIE_NAME,
      value: `${WORK_SESSION_COOKIE_PREFIX}${account}`,
      domain: '127.0.0.1',
      path: '/'
    }
  ]);
  // fixture 서버는 로그인 provider의 경로를 재현하지 않는다. 404가 콘솔 오류로 남지 않게 주체 없음으로 답한다.
  await page.route('**/api/auth/get-session', (route) => route.fulfill({ json: null }));
}

/** 뼈대가 걷히고 누를 수 있을 때까지 기다린다. */
export async function workReady(page: Page): Promise<void> {
  const board = main(page)
    .locator('[data-slot="expand-board"]:not([aria-busy])')
    .filter({ visible: true });
  await expect(board).toBeVisible();
  await expect(board.locator('[data-slot="skeleton"]')).toHaveCount(0);
  await expect(board.locator('[aria-busy="true"]')).toHaveCount(0);
  await expect
    .poll(() =>
      board.evaluate((node) => Object.keys(node).some((key) => key.startsWith('__reactProps')))
    )
    .toBe(true);
  await page.evaluate(() => document.fonts.ready.then(() => true));
  await settled(page);
}

export async function openWork(
  page: Page,
  { account = '10', search = '' }: { readonly account?: string; readonly search?: string } = {}
): Promise<void> {
  await signInWork(page, account);
  await page.goto(`/work${search}`);
  await workReady(page);
}

export const grouped = (value: number) => value.toLocaleString('ko-KR');
export const items = (value: number) => `${grouped(value)}건`;

/** 이 조건에 맞는 공고를 원천에서 다시 고른다. */
export const recount = (query: NoticeNarrowing): readonly WorkNotice[] =>
  openWorkNotices().filter((notice) => matches(notice, query));

/** 목록의 이름은 고른 날에 따라 바뀌므로 수만 본다. */
export const expectListed = (page: Page, count: number) =>
  expect(total(page)).toHaveText(new RegExp(` ${items(count)}$`));

/** 목록 머리의 수와 원천의 수가 같은지 본다. */
export async function expectTotal(page: Page, query: NoticeNarrowing): Promise<void> {
  await workReady(page);
  await expectListed(page, recount(query).length);
}
