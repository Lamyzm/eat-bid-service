import { expect, test, type Page } from '@playwright/test';

import { fakeServerRequests, launchExtension, openPanelFor, type ExtensionBrowser } from './extension';

// 가짜 eaT·가짜 Server로만 본다. 진짜 eaT와 우리 운영 Server로는 시험하지 않는다(#270).
test.describe.configure({ mode: 'serial' });

let browser: ExtensionBrowser;
let fakeEatOrigin: string;
let siteOrigin: string;

const VALUE_PATH = /\/bid-value$/u;
const BUSINESSES_PATH = /\/me\/businesses$/u;

test.beforeAll(async ({}, testInfo) => {
  fakeEatOrigin = String(testInfo.config.metadata.fakeEatOrigin);
  siteOrigin = String(testInfo.config.metadata.siteOrigin);
  browser = await launchExtension();
});

test.afterAll(async () => {
  await browser?.context.close();
});

test.beforeEach(async () => {
  const page = await browser.context.newPage();
  await page.request.get(`${siteOrigin}/__reset`);
  await page.close();
});

test.afterEach(() => {
  expect(browser.outsideRequests).toEqual([]);
});

function eatUrl(query: Record<string, string>): string {
  return `${fakeEatOrigin}/eat/detail?${new URLSearchParams(query).toString()}`;
}

async function openEat(query: Record<string, string>): Promise<Page> {
  const page = await browser.context.newPage();
  await page.goto(eatUrl(query));
  return page;
}

const CHEONGSOL = { firm: '청솔푸드', brno: '900-00-00016' };
const OTTOGI = { firm: '오뚜기축산', brno: '900-00-00035' };
const isValueOrList = (request: { path: string }) => BUSINESSES_PATH.test(request.path) || VALUE_PATH.test(request.path);

test('사이트에 로그인하지 않았으면 로그인 안내만 보이고 등록 목록과 값 요청을 보내지 않는다', async () => {
  const eat = await openEat({ ...CHEONGSOL, bidNo: 'E261204-702470-0' });
  const panel = await openPanelFor(browser, eat);

  await expect(panel.getByTestId('panel-message')).toHaveText('로그인하면 값이 나와요');
  await expect(panel.getByTestId('chip-eatbid')).toHaveText('eatbid 로그인 안 됨');
  await expect(panel.getByTestId('chip-eat')).toHaveText('eaT 로그인됨');
  await expect(panel.getByTestId('panel-firm')).toHaveText('청솔푸드');
  await expect(panel.getByRole('button', { name: '로그인', exact: true })).toBeVisible();
  await expect(panel.getByTestId('panel-percent')).toHaveCount(0);

  const requests = await fakeServerRequests(panel, siteOrigin);
  expect(requests.length).toBeGreaterThan(0);
  expect(requests.filter(isValueOrList)).toEqual([]);
  await panel.close();
  await eat.close();
});

test('사이트에 로그인하면 확장이 그 세션으로 이 업체·이 공고의 %와 원 금액을 띄운다', async () => {
  // 사이트 로그인 흉내다. 가짜 Server가 HttpOnly·SameSite=Lax 세션 쿠키를 심는다 — 확장은 토큰 없이 이 쿠키로 묻는다.
  const site = await browser.context.newPage();
  await site.goto(`${siteOrigin}/login`);
  await site.close();

  const eat = await openEat({ ...CHEONGSOL, bidNo: 'E261204-702470-0' });
  const panel = await openPanelFor(browser, eat);

  await expect(panel.getByTestId('panel-percent')).toHaveText('89.217%');
  await expect(panel.getByTestId('panel-won')).toHaveText('3,532,994원');
  await expect(panel.getByTestId('panel-firm')).toHaveText('청솔푸드');
  await expect(panel.getByTestId('panel-bid-number')).toHaveText('E261204-702470-0');
  await expect(panel.getByTestId('panel-auction')).toContainText('김해수남고등학교');
  await expect(panel.getByTestId('panel-auction')).toContainText('하한 90% · 12월 9일 10:00 마감');
  await expect(panel.getByTestId('chip-eatbid')).toHaveText('eatbid 로그인됨');
  await expect(panel.getByTestId('panel-account')).toHaveText('t***@example.com');

  const requests = await fakeServerRequests(panel, siteOrigin);
  expect(requests.filter((request) => VALUE_PATH.test(request.path))).toEqual([
    { path: '/api/v1/me/businesses/41/bid-value', search: '?bidNo=E261204-702470-0', signedIn: true },
  ]);
  // 사업자번호는 맞추기에만 쓴다. Server로 가는 요청 어디에도 싣지 않는다.
  expect(requests.filter((request) => request.search.includes('9000000016'))).toEqual([]);

  // 값만 보였다. 금액 칸은 비어 있고 입찰 단추는 눌리지 않았다(ADR 0077, 넣기는 #271).
  await expect(eat.getByTestId('fake-amount')).toHaveValue('');
  expect(await eat.evaluate(() => (window as unknown as { fakeEatBidButtonPresses: number }).fakeEatBidButtonPresses)).toBe(0);
  await panel.close();
  await eat.close();
});

test('eaT 로그인 업체가 바뀌면 패널의 업체 이름과 값이 그 업체 것으로 바뀐다', async () => {
  const eat = await openEat({ ...CHEONGSOL, bidNo: 'E261204-702470-0' });
  const panel = await openPanelFor(browser, eat);
  await expect(panel.getByTestId('panel-percent')).toHaveText('89.217%');

  // 같은 탭에서 다른 업체로 다시 로그인한 화면이다.
  await eat.goto(eatUrl({ ...OTTOGI, bidNo: 'E261204-702470-0' }));
  await expect(panel.getByTestId('panel-firm')).toHaveText('오뚜기축산');
  await expect(panel.getByTestId('panel-percent')).toHaveText('88.641%');
  await expect(panel.getByTestId('panel-won')).toHaveText('3,510,172원');

  // 주소가 그대로인 채 화면 글자만 바뀌어도(eaT는 한 화면 안에서 틀을 갈아 끼운다) 패널이 따라온다.
  await eat.evaluate(({ firm, brno }) => {
    document.querySelector('[data-testid="fake-login-firm"]')!.textContent = firm;
    document.querySelector('[data-testid="fake-login-brno"]')!.textContent = brno;
  }, CHEONGSOL);
  await expect(panel.getByTestId('panel-firm')).toHaveText('청솔푸드');
  await expect(panel.getByTestId('panel-percent')).toHaveText('89.217%');
  await panel.close();
  await eat.close();
});

test('열린 공고에 없는 공고번호면 값 없이 상태 문장만 보인다', async () => {
  const eat = await openEat({ ...CHEONGSOL, bidNo: 'E261204-999999-0' });
  const panel = await openPanelFor(browser, eat);
  await expect(panel.getByTestId('panel-message')).toHaveText('이 공고는 값이 없어요');
  await expect(panel.getByTestId('panel-bid-number')).toHaveText('E261204-999999-0');
  await expect(panel.getByTestId('panel-percent')).toHaveCount(0);
  await panel.close();
  await eat.close();
});

test('공고번호가 없는 화면이면 공고를 열라는 문장만 보이고 값 요청을 보내지 않는다', async () => {
  const eat = await openEat({ ...CHEONGSOL, bidNo: 'none' });
  const panel = await openPanelFor(browser, eat);
  await expect(panel.getByTestId('panel-message')).toHaveText('공고를 열면 값이 나와요');
  await expect(panel.getByText('eaT 입찰공고 목록에서 공고 이름을 눌러 주세요')).toBeVisible();
  await expect(panel.getByTestId('panel-auction')).toHaveCount(0);
  expect((await fakeServerRequests(panel, siteOrigin)).filter((request) => VALUE_PATH.test(request.path))).toEqual([]);
  await panel.close();
  await eat.close();
});

test('등록되지 않은 사업자번호면 등록 안내를 보이고 값 요청을 보내지 않는다', async () => {
  const eat = await openEat({ firm: '없는상회', brno: '123-45-67890', bidNo: 'E261204-702470-0' });
  const panel = await openPanelFor(browser, eat);
  await expect(panel.getByTestId('panel-message')).toHaveText('이 업체는 등록되지 않았어요');
  await expect(panel.getByText('사업자번호 123-45-67890')).toBeVisible();
  await expect(panel.getByTestId('panel-firm')).toHaveText('없는상회');
  const requests = await fakeServerRequests(panel, siteOrigin);
  expect(requests.filter((request) => BUSINESSES_PATH.test(request.path))).toHaveLength(1);
  expect(requests.filter((request) => VALUE_PATH.test(request.path))).toEqual([]);

  // 등록은 사이트 설정 화면에서 한다. 사업자번호는 주소의 # 뒤로만 넘겨 Server 요청에 남지 않는다.
  const [setup] = await Promise.all([
    browser.context.waitForEvent('page'),
    panel.getByRole('button', { name: '사이트에서 등록' }).click(),
  ]);
  await setup.waitForLoadState();
  expect(setup.url()).toBe(`${siteOrigin}/setup#business-number=1234567890`);
  await setup.close();
  await panel.close();
  await eat.close();
});

test('eaT에 로그인하지 않았으면 eaT 칩이 꺼지고 eaT 로그인 안내만 보인다', async () => {
  const eat = await openEat({ firm: 'none', brno: 'none', bidNo: 'E261204-702470-0' });
  const panel = await openPanelFor(browser, eat);
  await expect(panel.getByTestId('panel-message')).toHaveText('eaT에 로그인하면 값이 나와요');
  await expect(panel.getByTestId('chip-eat')).toHaveText('eaT 로그인 안 됨');
  await expect(panel.getByTestId('panel-firm')).toHaveText('');
  expect((await fakeServerRequests(panel, siteOrigin)).filter(isValueOrList)).toEqual([]);
  await panel.close();
  await eat.close();
});

test('값이 없는 공고와 값이 아직 없는 업체는 각자의 문장을 보인다', async () => {
  const noValue = await openEat({ ...CHEONGSOL, bidNo: 'E261204-702471-0' });
  const noValuePanel = await openPanelFor(browser, noValue);
  await expect(noValuePanel.getByTestId('panel-message')).toHaveText('이 공고는 값이 없어요');
  await expect(noValuePanel.getByTestId('panel-auction')).toContainText('김해수남고등학교');
  await noValuePanel.close();
  await noValue.close();

  const notEnabled = await openEat({ ...OTTOGI, bidNo: 'E261204-702471-0' });
  const notEnabledPanel = await openPanelFor(browser, notEnabled);
  await expect(notEnabledPanel.getByTestId('panel-message')).toHaveText('이 업체는 값이 아직 없어요');
  await expect(notEnabledPanel.getByTestId('panel-percent')).toHaveCount(0);
  await notEnabledPanel.close();
  await notEnabled.close();
});
