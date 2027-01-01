import { expect, test, type Page } from '@playwright/test';

import { launchExtension, openPanelFor, type ExtensionBrowser } from './extension';

// 가짜 eaT·가짜 Server로만 본다. 갱신 요청이 진짜 provider에서 받아지는지는 server의 `trusted-origins.test.ts`가 본다(#1663).
test.describe.configure({ mode: 'serial' });

let browser: ExtensionBrowser;
let fakeEatOrigin: string;
let siteOrigin: string;

const DAY_SECONDS = 24 * 60 * 60;
/** 보내지 않는다는 것은 기다려 봐야 안다. 가짜 Server는 바로 답하므로 이만큼이면 뒤따르는 요청이 와 있다. */
const SETTLE_MS = 500;

test.beforeAll(async ({}, testInfo) => {
  fakeEatOrigin = String(testInfo.config.metadata.fakeEatOrigin);
  siteOrigin = String(testInfo.config.metadata.siteOrigin);
  browser = await launchExtension();
});

test.afterAll(async () => {
  await browser?.context.close();
});

test.beforeEach(async () => {
  await browser.context.request.get(`${siteOrigin}/__reset`);
  await visit('/logout');
});

test.afterEach(() => {
  expect(browser.outsideRequests).toEqual([]);
});

async function visit(path: string): Promise<void> {
  const page = await browser.context.newPage();
  await page.goto(`${siteOrigin}${path}`);
  await page.close();
}

async function openPair(): Promise<{ readonly eat: Page; readonly panel: Page; close(): Promise<void> }> {
  const eat = await browser.context.newPage();
  await eat.goto(`${fakeEatOrigin}/eat/detail?${new URLSearchParams({ firm: '예시푸드', brno: '900-00-00016', bidNo: 'E261204-702470-0' }).toString()}`);
  const panel = await openPanelFor(browser, eat);
  return { eat, panel, close: async () => { await Promise.all([panel.close(), eat.close()]); } };
}

/** 확장이 인증 경로로 보낸 요청이다. 세션 쿠키를 실었는지를 함께 본다. */
async function signInRequests(): Promise<readonly string[]> {
  const response = await browser.context.request.get(`${siteOrigin}/__sign-in`);
  return ((await response.json()) as { method: string; signedIn: boolean }[]).map(({ method, signedIn }) => `${method}${signedIn ? '' : ' 쿠키 없음'}`);
}

/** 브라우저가 든 로그인 쿠키에 남은 날이다. 값은 보지 않는다. */
async function signInDaysLeft(): Promise<number> {
  const [cookie] = (await browser.context.cookies(siteOrigin)).filter(({ httpOnly }) => httpOnly);
  return cookie === undefined ? 0 : (cookie.expires - Date.now() / 1000) / DAY_SECONDS;
}

const percent = (panel: Page) => panel.getByTestId('panel-percent');

test('갱신할 때가 된 로그인으로 패널을 열면 브라우저의 로그인 쿠키 수명이 늘고 같은 날 다시 열면 갱신을 보내지 않는다', async () => {
  await visit('/login?renewal=due');
  expect(await signInDaysLeft()).toBeLessThan(5.1);

  const first = await openPair();
  await expect(percent(first.panel)).toHaveText('88.463%');
  await expect.poll(signInRequests).toEqual(['GET', 'POST']);
  await expect.poll(signInDaysLeft).toBeGreaterThan(6.9);
  await first.close();

  const again = await openPair();
  await expect(percent(again.panel)).toHaveText('88.463%');
  await expect.poll(signInRequests).toEqual(['GET', 'POST', 'GET']);
  // 갱신은 확인의 답이 온 뒤에 나간다. 잠시 기다려 뒤따르는 요청이 없는지도 본다.
  await again.panel.waitForTimeout(SETTLE_MS);
  expect(await signInRequests()).toEqual(['GET', 'POST', 'GET']);
  await again.close();
});

test('같은 패널에서 공고를 옮겨도 세션 확인을 다시 보내지 않는다', async () => {
  await visit('/login');
  const { eat, panel, close } = await openPair();
  await expect(percent(panel)).toHaveText('88.463%');
  await expect.poll(signInRequests).toEqual(['GET']);

  await eat.evaluate((next) => (window as unknown as { fakeEat: { set(next: unknown): void } }).fakeEat.set(next), { bidNo: 'E261204-702472-0' });
  await expect(panel.getByTestId('panel-won')).toHaveText('3,503,155원');
  await panel.waitForTimeout(SETTLE_MS);
  expect(await signInRequests()).toEqual(['GET']);
  await close();
});

test('로그인하지 않았으면 인증 경로로 아무것도 보내지 않고 로그인 안내를 보인다', async () => {
  const { panel, close } = await openPair();
  await expect(panel.getByRole('button', { name: 'eatbid 로그인', exact: true })).toBeVisible();
  await panel.waitForTimeout(SETTLE_MS);
  expect(await signInRequests()).toEqual([]);
  await close();
});

for (const [renewal, sent, name] of [
  ['refused', ['GET', 'POST'], '갱신을 거절해도'],
  // 답 없이 끊긴 GET은 브라우저가 새 연결로 한 번 더 보낼 수 있다. 횟수가 아니라 보낸 종류를 본다.
  ['down', ['GET'], '인증 경로가 답하지 않아도'],
] as const) {
  const sentKinds = async () => [...new Set(await signInRequests())];
  test(`${name} 값과 단추가 그대로이고 아무것도 알리지 않는다`, async () => {
    await visit('/login');
    const plain = await openPair();
    await expect(percent(plain.panel)).toHaveText('88.463%');
    await expect(plain.panel.getByTestId('panel-past')).toBeVisible();
    const expected = await plain.panel.locator('#app').innerText();
    await plain.close();
    await browser.context.request.get(`${siteOrigin}/__reset`);

    await visit(`/login?renewal=${renewal}`);
    const { panel, close } = await openPair();
    await expect(percent(panel)).toHaveText('88.463%');
    await expect.poll(sentKinds).toEqual([...sent]);
    await panel.waitForTimeout(SETTLE_MS);
    await expect.poll(() => panel.locator('#app').innerText()).toBe(expected);
    expect(await sentKinds()).toEqual([...sent]);
    await close();
  });
}
