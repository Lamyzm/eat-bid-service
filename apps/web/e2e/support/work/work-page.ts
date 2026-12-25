/** 넣을 공고(`/work`, #1249) 시험이 함께 쓰는 화면 손잡이와, 화면 숫자를 원천 공고에서 다시 세는 셈이다. 계정은 쿠키 `fixture-work-<사업장 수>[-<장면>]`이 고른다. */
import { expect, type Page } from '@playwright/test';

import { SESSION_COOKIE_NAME } from '../session-fixture';
import { settled } from '../home/home-page';
import { WORK_SESSION_COOKIE_PREFIX } from './account';
import { RECENT_ITEMS, RECENT_LABELS, workArea } from './areas';
import { matches, type NoticeNarrowing } from './filter';
import { openWorkNotices, type WorkNotice } from './notices';

export const WORK_TILES = ['list', 'due', 'area', 'item', 'value'] as const;
export type WorkTileId = (typeof WORK_TILES)[number];

const main = (page: Page) => page.locator('#main-content');
export const tile = (page: Page, id: WorkTileId) => main(page).locator(`[data-tile="${id}"]`);
export const tileToggle = (page: Page, id: WorkTileId) =>
  tile(page, id).locator('[data-slot="tile-toggle"]');
export const rows = (page: Page) => main(page).locator('[data-slot="notice-row"]');
export const chip = (page: Page, key: string) => main(page).locator(`[data-chip="${key}"]`);
export const card = (page: Page) => main(page).locator('[data-slot="notice-card"]');
export const clear = (page: Page) => page.getByRole('button', { name: '조건 초기화' });
export const nameSearch = (page: Page) =>
  page.getByRole('searchbox', { name: '학교·지역 이름으로 찾기' });
export const total = (page: Page) => main(page).locator('[data-slot="notices-head"] h3');

export async function signInWork(page: Page, account: string): Promise<void> {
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

/** 최근 넣은 지역과, 그 시도의 전체 제한이다. 시험 자료의 최근 지역에는 두 시도의 전체가 이미 들어 있다. */
export const RECENT_AREAS: NoticeNarrowing = {
  eligibilityArea: RECENT_LABELS.map((label) => workArea(label).codeValueId),
  eligibilityUnknown: 'exclude'
};
/** 처음 목록의 품목 거름이다. 품목이 적히지 않은 공고도 함께 나온다. */
export const RECENT_KINDS: NoticeNarrowing = { items: [...RECENT_ITEMS], itemUnknown: 'include' };
/** 처음 목록이다. */
export const RECENT: NoticeNarrowing = { ...RECENT_AREAS, ...RECENT_KINDS };

/** 이 조건에 맞는 공고를 원천에서 다시 고른다. */
export const recount = (query: NoticeNarrowing): readonly WorkNotice[] =>
  openWorkNotices().filter((notice) => matches(notice, query));

/** 목록 머리의 수와 원천의 수가 같은지 본다. */
export async function expectTotal(page: Page, query: NoticeNarrowing): Promise<void> {
  await workReady(page);
  await expect(total(page)).toHaveText(`마감 순 ${items(recount(query).length)}`);
}
