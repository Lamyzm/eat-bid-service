/**
 * @module 책임: 로그인하지 않은 브라우저가 업무 화면에 닿지 못하고 보던 경로와 함께 로그인 화면으로
 * 가는지, 초기화가 끝나지 않은 계정이 내 계정으로 가는지, 옛 설정 주소가 내 계정으로 옮겨 가는지, 로그인 화면 자체는 그대로 열리는지
 * 검사한다.
 */
import { expect, test } from '@playwright/test';

import { SESSION_COOKIE_NAME, UNINITIALIZED_SESSION_COOKIE_VALUE } from './support/session-fixture';

const AUCTION_ID = '9007199254740993';

// 이 스위트만 로그인 상태를 비운다. 나머지 스위트는 config의 storageState로 로그인해 있다.
test.use({ storageState: { cookies: [], origins: [] } });

test('미로그인 브라우저는 결과 화면 대신 로그인 화면을 본다', async ({ page }) => {
  await page.goto('/results');
  await expect(page).toHaveURL(/\/login\?next=%2Fresults$/);
  await expect(page.getByRole('button', { name: 'Google로 로그인' })).toBeVisible();
});

test('미로그인 브라우저는 공고 상세 대신 로그인 화면을 보고 보던 공고를 잃지 않는다', async ({
  page
}) => {
  await page.goto(`/auctions/${AUCTION_ID}`);
  await expect(page).toHaveURL(new RegExp(`/login\\?next=%2Fauctions%2F${AUCTION_ID}$`));
  // 공고 화면의 어떤 내용도 렌더되지 않아야 한다. 데이터가 보인 뒤 이동하면 게이트가 아니다.
  await expect(page.getByRole('heading', { name: '급식 식재료' })).toHaveCount(0);
});

test('루트는 로그인 없이 랜딩을 열고 로그인 화면도 세션 없이 열린다', async ({ page }) => {
  const landing = await page.goto('/');
  expect(landing?.status()).toBe(200);
  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.locator('#main-content').getByRole('heading', { level: 1, name: /AI가 알려드려요/ })
  ).toBeVisible();

  const direct = await page.goto('/login');
  expect(direct?.status()).toBe(200);
  await expect(page).toHaveURL(/\/login$/);
});

test('랜딩은 사이트 이름을 덧붙이지 않은 제목과 canonical, 루트 공유 그림을 낸다(#569)', async ({
  page
}) => {
  await page.goto('/');
  await expect(page).toHaveTitle('eatbid — 공고마다 얼마에 넣을지 AI가 알려드려요');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    // Next가 루트 canonical의 끝 빗금을 떼어 낸다.
    /^https:\/\/eatbid\.net\/?$/
  );
  // 랜딩은 공유 카드를 새로 지으므로 루트 그림을 물려받지 못한다. 그림 주소가 직접 붙었는지 본다.
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    'content',
    /^https:\/\/eatbid\.net\/opengraph-image/
  );
});

test('세션은 있지만 초기화가 끝나지 않은 계정은 내 계정 시작하기로 가고 보던 공고를 잃지 않는다', async ({
  page,
  context,
  baseURL
}) => {
  // 쿠키만 보는 proxy는 이 요청을 통과시킨다. 걸러야 하는 것은 세션 계약을 읽는 layout이다.
  await context.addCookies([
    { name: SESSION_COOKIE_NAME, value: UNINITIALIZED_SESSION_COOKIE_VALUE, url: baseURL! }
  ]);
  await page.goto(`/auctions/${AUCTION_ID}`);
  await expect(page).toHaveURL(new RegExp(`/account\\?next=%2Fauctions%2F${AUCTION_ID}$`));
  // 내 계정 주소 자체는 게이트가 통과시킨다 — 막으면 자기 자신으로 돌려보내는 고리가 된다(#317).
  await expect(page.getByRole('button', { name: '시작하기' })).toBeVisible();
});

test('옛 설정 주소는 복귀 query와 함께 내 계정으로 영구 이동한다', async ({
  page,
  context,
  baseURL,
  request
}) => {
  // 즐겨찾기와 확장 패널의 `사이트에서 사업장 등록`이 아직 옛 주소를 연다(#317).
  const moved = await request.get(`/setup?next=%2Fwork`, { maxRedirects: 0 });
  expect(moved.status()).toBe(308);
  expect(moved.headers()['location']).toBe('/account?next=%2Fwork');

  await context.addCookies([
    { name: SESSION_COOKIE_NAME, value: UNINITIALIZED_SESSION_COOKIE_VALUE, url: baseURL! }
  ]);
  await page.goto('/setup');
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByRole('heading', { level: 1, name: '내 계정' })).toBeVisible();
});

test('화면 응답은 검색 색인을 거부한다', async ({ page }) => {
  const response = await page.goto('/login');
  expect(response?.headers()['x-robots-tag']).toBe('noindex, nofollow');
});
