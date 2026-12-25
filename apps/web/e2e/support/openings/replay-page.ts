/** @module 책임: 다시 보기(#1294)의 브라우저 시험이 함께 쓰는 자리 — 무대, 명단, 재생 단추, 단계, 제목 — 를 찾고, 장면 하나를 링크로 연다. */
import { expect, type Page } from '@playwright/test';

import { signInHome } from '../home/home-page';
import { addressOf, headingOf, stage } from './openings-page';
import { REPLAY_SCENES, type ReplayScene } from './replay-scenes';

/** 장면마다 공고 하나다(`support/openings/notices.ts`). */
export const auctionOf = (scene: ReplayScene) => `${8_000_001 + REPLAY_SCENES.indexOf(scene)}`;

export const theater = (page: Page) => stage(page).locator('[data-slot="replay-stage"]');
export const roster = (page: Page) =>
  theater(page).getByRole('complementary', { name: '업체 명단' });
export const playButton = (page: Page) =>
  page.getByRole('button', { name: /^(처음부터 보기|이어서 보기|멈추기)$/ });
export const stages = (page: Page) => page.locator('#main-content ol').getByRole('button');
export const back = (page: Page) => page.getByRole('button', { name: `‹ ${headingOf('replays')}` });
/** 하루 화면과 다시 보기의 제목 줄은 잠깐 겹쳐 바뀐다. 지금 쓰는 쪽의 제목이다. */
export const title = (page: Page) =>
  page.locator('#main-content [data-slot="swap-side"]:not([inert]) h1');
export const titleText = async (page: Page) => (await title(page).textContent()) ?? '';

export async function openReplay(
  page: Page,
  scene: ReplayScene,
  search: Readonly<Record<string, string>> = {}
): Promise<void> {
  await signInHome(page, '10');
  await page.goto(addressOf('replays', { area: 'all', auction: auctionOf(scene), ...search }));
  await expect(playButton(page)).toBeEnabled({ timeout: 30_000 });
}
