/** 결과 펼침판(`/results`, #1180) 시험이 함께 쓰는 화면 손잡이다. 계정과 장면은 새 홈 시험과 같은 쿠키 값이 고른다(`home/account.ts`). */
import { expect, type Page } from '@playwright/test';

import { homeReady, signInHome, TILE_CORNER } from '../home/home-page';

export const RESULT_TILES = [
  { id: 'wins', name: '12월 낙찰' },
  { id: 'trend', name: '월별 낙찰' },
  { id: 'near', name: '아깝게 낙찰받지 못한 공고' },
  { id: 'model', name: 'eatbid 값이었다면 낙찰' },
  { id: 'taker', name: '가장 많이 낙찰받은 업체' },
  { id: 'mylist', name: '넣은 공고' }
] as const;

export type ResultTileId = (typeof RESULT_TILES)[number]['id'];

export const tile = (page: Page, id: ResultTileId) =>
  page.locator('#main-content').locator(`[data-tile="${id}"]`);
export const toggleOf = (page: Page, id: ResultTileId) =>
  tile(page, id).locator('[data-slot="tile-toggle"]');
export const pressResultTile = (page: Page, id: ResultTileId) =>
  toggleOf(page, id).click(TILE_CORNER);

/** 펼친 칸이 자기 자료까지 다 받을 때까지 기다린다. */
export async function resultsReady(page: Page): Promise<void> {
  await homeReady(page);
  await expect(page.locator('#main-content [data-slot="full-skeleton"]')).toHaveCount(0);
}

export async function openResults(
  page: Page,
  { account = '10', search = '' }: { readonly account?: string; readonly search?: string } = {}
): Promise<void> {
  await signInHome(page, account);
  await page.goto(`/results${search}`);
  await resultsReady(page);
}
