/** 새 홈 시험이 함께 쓰는 화면 손잡이다. 계정과 장면은 쿠키 값 `fixture-home-<사업장 수>[-<장면>[-<꼬리>]]`이 고른다(`account.ts`). */
import { expect, type Page } from '@playwright/test';

import { hydrated } from '../hydrated';
import { SESSION_COOKIE_NAME } from '../session-fixture';
import { HOME_SESSION_COOKIE_PREFIX } from './account';

export const HOME_TILES = [
  { id: 'clock', name: '오늘 넣을 공고' },
  { id: 'results', name: '이번 달 낙찰' },
  { id: 'missed', name: 'eatbid 값이었다면 낙찰' },
  { id: 'rank', name: '낙찰 1위 업체' },
  { id: 'national', name: '전국 현황판' }
] as const;

export type HomeTileId = (typeof HOME_TILES)[number]['id'];

export const frame = (page: Page, id: HomeTileId) => page.locator(`[data-tile="${id}"]`);
export const toggle = (page: Page, id: HomeTileId) =>
  frame(page, id).locator('[data-slot="tile-toggle"]');
/** 칸의 그림에는 달이나 업체를 따로 고르는 자리가 있다(#1519). 제목 자리를 눌러 칸만 여닫는다. */
export const TILE_CORNER = { position: { x: 20, y: 20 } } as const;
export const pressTile = (page: Page, id: HomeTileId) => toggle(page, id).click(TILE_CORNER);
export const sheet = (page: Page) => page.locator('[data-expanded] [data-slot="tile-sheet"]');

/** `eatbid 값이었다면 낙찰` 표는 끝이 가까워질 때마다 몇 줄씩 이어 그린다. 맨 끝까지 내려 `count`건을 모두 그리게 한다. */
export async function drawRows(page: Page, count: number): Promise<void> {
  const rows = sheet(page).getByRole('row');
  await expect(async () => {
    await rows.last().scrollIntoViewIfNeeded();
    // 머리 한 줄을 더한다.
    expect(await rows.count()).toBe(1 + count);
  }).toPass({ intervals: [50], timeout: 15_000 });
}

/** 칸이 자리를 다 잡을 때까지 기다린다. 칸 움직임은 Motion이 그리므로 네모가 몇 장 동안 그대로인지로 안다. */
export async function settled(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const STILL_FRAMES = 6;
        let last = '';
        let still = 0;
        const look = () => {
          const now = [...document.querySelectorAll('[data-slot="board-tile"]')]
            .map((element) => Object.values(element.getBoundingClientRect().toJSON()).join())
            .join('|');
          still = now === last ? still + 1 : 0;
          last = now;
          if (still >= STILL_FRAMES) resolve();
          else requestAnimationFrame(look);
        };
        look();
      })
  );
}

/**
 * 사업장 고르기에서 하나를 눌러 적용한다. 전체일 때 업체를 누르면 그 업체만 남는다. 적용은 마우스를 치우고 키보드로 한다. 고르기가 닫힌 자리에 마우스가
 * 남으면 그 밑의 칸이 떠올라, 자리가 밀리는지 보는 시험이 그것까지 센다.
 */
export async function pickBusiness(page: Page, name: string | RegExp): Promise<void> {
  await page.getByRole('button', { name: /사업장 고르기/ }).click();
  const picker = page.getByRole('dialog', { name: '사업장 고르기' });
  await picker.getByRole('option', { name }).click();
  await page.mouse.move(2, 2);
  await picker.getByRole('button', { name: '적용' }).press('Enter');
}

/** 읽는 중인 자리가 없고 누를 수 있을 때까지 기다린다. */
export async function homeReady(page: Page): Promise<void> {
  // 서버가 이어 보낸 판이 뼈대와 바뀌는 순간에는 숨은 사본이 하나 더 있다.
  const board = page
    .locator('[data-slot="expand-board"]:not([aria-busy])')
    .filter({ visible: true });
  await expect(board).toBeVisible();
  await expect(board.locator('[data-slot="skeleton"]')).toHaveCount(0);
  await hydrated(board);
  await page.evaluate(() => document.fonts.ready.then(() => true));
  await settled(page);
}

export async function openHome(
  page: Page,
  { account = '10', search = '' }: { readonly account?: string; readonly search?: string } = {}
): Promise<void> {
  await signInHome(page, account);
  await page.goto(`/home${search}`);
  await homeReady(page);
  // 머리의 계정 자리는 세션을 다 읽으면 글이 짧아져 옆의 사업장 단추가 밀린다. 그 뒤에 돌려줘야 시험이 그 밀림을 세지 않는다.
  await expect(page.getByRole('banner').getByRole('button', { name: '계정 메뉴' })).toHaveText(
    /내 계정$/
  );
}

/** 화면을 열기 전에 계정만 바꾼다. `use.storageState`의 세션 쿠키를 덮어쓴다. */
export async function signInHome(page: Page, account: string): Promise<void> {
  const cookies = await page.context().cookies();
  const domain = cookies.find((cookie) => cookie.name === SESSION_COOKIE_NAME)?.domain;
  if (domain === undefined) throw new Error('로그인 상태로 시작한 시험이 아니다');
  await page.context().addCookies([
    {
      name: SESSION_COOKIE_NAME,
      value: `${HOME_SESSION_COOKIE_PREFIX}${account}`,
      domain,
      path: '/'
    }
  ]);
}

/** 이 뒤로 생긴 흔들림을 모은다. 사용자가 누른 직후의 것(`hadRecentInput`)은 CLS 정의대로 뺀다. */
export async function watchShifts(page: Page): Promise<() => Promise<number>> {
  await page.evaluate(() => {
    const seen = { value: 0 };
    Object.assign(window, { homeShift: seen });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as (PerformanceEntry & {
        value: number;
        hadRecentInput: boolean;
      })[])
        if (!entry.hadRecentInput) seen.value += entry.value;
    }).observe({ type: 'layout-shift' });
  });
  return () =>
    page.evaluate(() => (window as unknown as { homeShift: { value: number } }).homeShift.value);
}

export const documentHeight = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollHeight);

/** 칸마다 놓인 자리다. */
export async function tileBoxes(page: Page): Promise<string[]> {
  // 마우스가 놓인 칸은 살짝 떠올라 있다. 자리만 견주도록 마우스를 치우고 센다.
  await page.mouse.move(2, 2);
  await settled(page);
  return await page
    .locator('[data-slot="board-tile"]')
    .evaluateAll((all) =>
      all.map((tile) => Object.values(tile.getBoundingClientRect().toJSON()).join())
    );
}
