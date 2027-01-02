/**
 * @module 책임: 로그인하지 않은 브라우저가 업무 화면에 닿지 못하고 보던 경로와 함께 로그인 화면으로
 * 가는지, 초기화가 끝나지 않은 계정이 내 계정으로 가는지, 옛 설정 주소가 내 계정으로 옮겨 가는지, 로그인 화면 자체는 그대로 열리는지,
 * 루트가 누구에게나 랜딩을 보이고 대시보드와 서로 오갈 수 있는지 검사한다.
 */
import { expect, test, type BrowserContext, type Page } from '@playwright/test';

import { DASHBOARD_HOME_PATH } from '../src/routing/dashboard';
import {
  ACTIVE_SESSION_COOKIE_VALUE,
  EXPIRED_SESSION_COOKIE_VALUE,
  SESSION_COOKIE_NAME,
  UNINITIALIZED_SESSION_COOKIE_VALUE
} from './support/session-fixture';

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

test('첫 화면에 옛 로그인 실패 주소로 들어온 사람은 로그인 화면에서 그 사실을 본다(#1450)', async ({
  page
}) => {
  await page.goto('/?error=invalid_code');
  await expect(page).toHaveURL(/\/login\?error=invalid_code$/);
  await expect(page.getByRole('alert').filter({ hasText: '로그인하지 못했어요' })).toBeVisible();
});

test('랜딩은 사이트 이름을 덧붙이지 않은 제목과 canonical, 루트 공유 그림을 낸다(#569)', async ({
  page
}) => {
  await page.goto('/');
  await expect(page).toHaveTitle('eatbid — 얼마에 넣을지 고민될 때 AI가 알려드려요');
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

const DASHBOARD_URL = new RegExp(`${DASHBOARD_HOME_PATH}$`);
const DASHBOARD_LOGIN_URL = new RegExp(`/login\\?next=${encodeURIComponent(DASHBOARD_HOME_PATH)}$`);

async function holdSession(context: BrowserContext, origin: string, value: string): Promise<void> {
  await context.addCookies([{ name: SESSION_COOKIE_NAME, value, url: origin }]);
}

/** 랜딩에 있는지는 주소가 `/`로 남고 랜딩 제목이 보이는 것으로 본다. */
async function expectLanding(page: Page): Promise<void> {
  await expect(page).toHaveURL(/^https?:\/\/[^/]+\/$/);
  await expect(
    page.locator('#main-content').getByRole('heading', { level: 1, name: /AI가 알려드려요/ })
  ).toBeVisible();
}

test('로그인하지 않은 사람의 랜딩 머리에는 로그인과 이용 신청하기가 있고 바닥글에는 랜딩으로 가는 링크가 없다', async ({
  page
}) => {
  await page.goto('/');
  await expectLanding(page);
  const header = page.getByRole('banner');
  await expect(header.getByRole('link', { name: '로그인' })).toHaveAttribute('href', '/login');
  await expect(header.getByRole('link', { name: '이용 신청하기' })).toHaveAttribute(
    'href',
    '/login'
  );
  await expect(page.getByRole('link', { name: '내 홈으로', exact: true })).toHaveCount(0);
  await expect(
    page.getByRole('contentinfo').getByRole('link', { name: 'eatbid 소개' })
  ).toHaveCount(0);
});

test('로그인한 사람도 루트에서 랜딩을 보고 시작 단추는 첫 HTML부터 내 홈으로 하나이며 누르면 대시보드가 열린다', async ({
  page,
  context,
  baseURL
}) => {
  await holdSession(context, baseURL!, ACTIVE_SESSION_COOKIE_VALUE);
  // 화면이 뜬 뒤 단추가 바뀌면 머리가 움직인다. 서버가 보낸 HTML에 이미 맞는 단추만 있는지 본다.
  const html = await (await context.request.get('/')).text();
  expect(html).toContain('>내 홈으로</a>');
  expect(html).not.toContain('>이용 신청하기</a>');
  // 신청할 일이 없는 사람에게 신청 안내를 읽어 주지 않는다. 가리는 것이 아니라 HTML에 없어야 한다.
  expect(html).not.toContain('신청하면 담당자가 확인한 뒤');

  const landing = await page.goto('/');
  expect(landing?.status()).toBe(200);
  expect(landing?.request().redirectedFrom()).toBeNull();
  await expectLanding(page);
  const header = page.getByRole('banner');
  await expect(header.getByRole('link', { name: '로그인' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: '이용 신청하기' })).toHaveCount(0);
  // 본문의 여는 칸과 끝 구역에 하나씩 있다. 끝 구역은 내려가야 보이므로 역할이 아니라 글로 찾는다.
  await expect(page.locator('#main-content a').filter({ hasText: '내 홈으로' })).toHaveCount(2);
  await header.getByRole('link', { name: '내 홈으로', exact: true }).click();
  await expect(page).toHaveURL(DASHBOARD_URL);
});

test('만료된 쿠키만 남은 사람도 랜딩을 보고 내 홈으로를 누르면 로그인 화면으로 가며 그 로고로 랜딩에 돌아온다', async ({
  page,
  context,
  baseURL
}) => {
  await holdSession(context, baseURL!, EXPIRED_SESSION_COOKIE_VALUE);
  await page.goto('/');
  await expectLanding(page);
  await page.getByRole('banner').getByRole('link', { name: '내 홈으로', exact: true }).click();
  await expect(page).toHaveURL(DASHBOARD_LOGIN_URL);
  await expect(page.getByRole('button', { name: 'Google로 로그인' })).toBeVisible();
  await page.getByRole('banner').getByRole('link', { name: 'eatbid 처음으로' }).click();
  await expectLanding(page);
});

test('로그인하지 않은 사람이 로그인 화면의 로고를 누르면 로그인 화면으로 되돌아오지 않고 랜딩이 열린다', async ({
  page
}) => {
  await page.goto('/login');
  await page.getByRole('banner').getByRole('link', { name: 'eatbid 처음으로' }).click();
  await expectLanding(page);
});

test('로그인을 마친 사람이 로그인 화면에 오면 랜딩을 거치지 않고 대시보드로 간다', async ({
  page,
  context,
  baseURL
}) => {
  await holdSession(context, baseURL!, ACTIVE_SESSION_COOKIE_VALUE);
  const visited: string[] = [];
  page.on('framenavigated', (frame) => {
    if (frame === page.mainFrame()) visited.push(new URL(frame.url()).pathname);
  });
  // 돌아갈 곳으로 `/`가 적혀 있어도 랜딩으로 보내지 않는다.
  for (const entry of ['/login', '/login?next=%2F']) {
    await page.goto(entry);
    await expect(page).toHaveURL(DASHBOARD_URL);
  }
  expect(visited).not.toContain('/');
});

test('업무 화면의 로고는 대시보드를 열고 계정 메뉴와 바닥글의 eatbid 소개는 랜딩을 연다', async ({
  page,
  context,
  baseURL
}) => {
  await holdSession(context, baseURL!, ACTIVE_SESSION_COOKIE_VALUE);
  await page.goto('/account');
  await page.getByRole('banner').getByRole('link', { name: 'eatbid 내 홈으로' }).click();
  await expect(page).toHaveURL(DASHBOARD_URL);

  await page.getByRole('contentinfo').getByRole('link', { name: 'eatbid 소개' }).click();
  await expectLanding(page);
  await page.getByRole('banner').getByRole('link', { name: '내 홈으로', exact: true }).click();
  await expect(page).toHaveURL(DASHBOARD_URL);

  await page.getByRole('button', { name: '계정 메뉴' }).click();
  await page.getByRole('menuitem', { name: 'eatbid 소개' }).click();
  await expectLanding(page);
});

test('약관·방침·도움말의 로고와 바닥글은 랜딩을 연다', async ({ page }) => {
  for (const path of ['/terms', '/privacy', '/help', '/help/install']) {
    await page.goto(path);
    await expect(
      page.getByRole('banner').getByRole('link', { name: 'eatbid 처음으로' })
    ).toHaveAttribute('href', '/');
    await expect(
      page.getByRole('contentinfo').getByRole('link', { name: 'eatbid 소개' })
    ).toHaveAttribute('href', '/');
  }
});

test('/dashboard와 그 아래 주소는 대시보드 첫 주소로 임시 이동하고 색인을 거부한다', async ({
  request
}) => {
  for (const path of ['/dashboard', '/dashboard/overview']) {
    const moved = await request.get(path, { maxRedirects: 0 });
    expect([path, moved.status()]).toEqual([path, 307]);
    expect([path, moved.headers()['location']]).toEqual([path, DASHBOARD_HOME_PATH]);
    expect([path, moved.headers()['x-robots-tag']]).toEqual([path, 'noindex, nofollow']);
  }
});

test('안에서만 쓰는 랜딩 주소를 직접 열면 루트로 간다', async ({ page, context, baseURL }) => {
  await holdSession(context, baseURL!, ACTIVE_SESSION_COOKIE_VALUE);
  await page.goto('/landing-signed-in');
  await expectLanding(page);
});

test('설치한 앱의 첫 주소는 대시보드다', async ({ request }) => {
  const manifest: unknown = await (await request.get('/manifest.webmanifest')).json();
  expect(manifest).toMatchObject({ id: '/', start_url: DASHBOARD_HOME_PATH });
});

test('화면 응답은 검색 색인을 거부한다', async ({ page }) => {
  const response = await page.goto('/login');
  expect(response?.headers()['x-robots-tag']).toBe('noindex, nofollow');
});
