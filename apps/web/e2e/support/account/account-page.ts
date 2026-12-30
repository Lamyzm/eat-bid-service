/** 내 계정(`/account`, #1250) 시험이 함께 쓰는 화면 손잡이다. 계정은 쿠키 `fixture-account-<사업장 수>[-<장면>[-<꼬리>]]`이 고른다(`account.ts`). */
import { expect, type Page } from '@playwright/test';

import { settled } from '../home/home-page';
import { hydrated } from '../hydrated';
import { SESSION_COOKIE_NAME } from '../session-fixture';
import { ACCOUNT_SESSION_COOKIE_PREFIX } from './account';

export const ACCOUNT_TILES = [
  { id: 'biz', name: '사업장' },
  { id: 'ext', name: '크롬 확장' },
  { id: 'pass', name: '이용권' },
  { id: 'me', name: '로그인과 연락처' },
  { id: 'help', name: '도움말' }
] as const;
export type AccountTileId = (typeof ACCOUNT_TILES)[number]['id'];

const main = (page: Page) => page.locator('#main-content');
export const tile = (page: Page, id: AccountTileId) => main(page).locator(`[data-tile="${id}"]`);
export const tileToggle = (page: Page, id: AccountTileId) =>
  tile(page, id).locator('[data-slot="tile-toggle"]');
export const businessNumber = (page: Page) => main(page).getByLabel('사업자등록번호');
export const addBusiness = (page: Page) =>
  main(page).getByRole('button', { name: '사업장 추가', exact: true });
export const businessTable = (page: Page) => page.getByRole('table', { name: '등록한 사업장' });
export const setupSteps = (page: Page) => page.getByRole('list', { name: '준비 단계' });

/** 읽는 중인 자리가 없고 누를 수 있을 때까지 기다린다. */
export async function accountReady(page: Page): Promise<void> {
  // 서버가 이어 보낸 판이 뼈대와 바뀌는 순간에는 숨은 사본이 하나 더 있다.
  const board = main(page)
    .locator('[data-slot="expand-board"]:not([aria-busy])')
    .filter({ visible: true });
  await expect(board).toBeVisible();
  await expect(board.locator('[data-slot="skeleton"]')).toHaveCount(0, { timeout: 15_000 });
  await hydrated(board);
  await page.evaluate(() => document.fonts.ready.then(() => true));
  await settled(page);
}

export async function openAccount(
  page: Page,
  { account = '10', search = '' }: { readonly account?: string; readonly search?: string } = {}
): Promise<void> {
  await page.context().addCookies([
    {
      name: SESSION_COOKIE_NAME,
      value: `${ACCOUNT_SESSION_COOKIE_PREFIX}${account}`,
      domain: '127.0.0.1',
      path: '/'
    }
  ]);
  // fixture 서버는 로그인 provider의 경로를 재현하지 않는다. 404가 콘솔 오류로 남지 않게 주체 없음으로 답한다.
  await page.route('**/api/auth/get-session', (route) => route.fulfill({ json: null }));
  await page.goto(`/account${search}`);
  await accountReady(page);
}
