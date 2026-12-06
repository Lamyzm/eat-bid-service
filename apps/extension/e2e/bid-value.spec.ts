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

/** 같은 탭의 가짜 eaT 상태를 바꾼다. 연습 화면(practice/main.ts)이 화면과 가짜 Nexacro를 함께 바꾼다. */
async function setFakeEat(page: Page, next: Record<string, string | null>): Promise<void> {
  await page.evaluate((value) => (window as unknown as { fakeEat: { set(next: unknown): void } }).fakeEat.set(value), next);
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
  // eaT 머리의 업체 이름 글자는 잘려 있다. 패널은 eaT 데이터의 온전한 이름을 보인다.
  await expect(eat.getByTestId('fake-login-firm')).toHaveText('청솔..');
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

  // 값만 보였다. 금액 칸은 처음 값 0 그대로이고 입찰 단추는 눌리지 않았다(ADR 0077 조건 1 — 열기만 해서는 넣지 않는다).
  await expect(eat.getByTestId('fake-amount')).toHaveValue('0');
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
  await expect(panel.getByTestId('panel-won')).toHaveText('3,510,184원');

  // 주소가 그대로인 채 페이지 상태만 바뀌어도(eaT는 한 화면 안에서 틀을 갈아 끼운다) 패널이 따라온다.
  await setFakeEat(eat, CHEONGSOL);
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

test('공고 목록 화면이면 로그인 업체만 보이고 공고를 열라는 문장과 함께 등록 목록·값 요청을 보내지 않는다', async () => {
  // eaT는 사업자번호를 공고 상세 화면의 데이터에만 둔다(2026-12-06 실측). 목록에서는 맞출 번호가 없다.
  const eat = await openEat({ ...CHEONGSOL, screen: 'list' });
  const panel = await openPanelFor(browser, eat);
  await expect(panel.getByTestId('panel-message')).toHaveText('공고를 열면 값이 나와요');
  await expect(panel.getByTestId('chip-eat')).toHaveText('eaT 로그인됨');
  await expect(panel.getByTestId('panel-firm')).toHaveText('청솔푸드');
  expect((await fakeServerRequests(panel, siteOrigin)).filter(isValueOrList)).toEqual([]);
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

test('목록에서 공고 상세를 열면 같은 탭에서 그 공고의 값으로 바뀐다', async () => {
  const site = await browser.context.newPage();
  await site.goto(`${siteOrigin}/login`);
  await site.close();

  const eat = await openEat({ ...CHEONGSOL, screen: 'list' });
  const panel = await openPanelFor(browser, eat);
  await expect(panel.getByTestId('panel-message')).toHaveText('공고를 열면 값이 나와요');

  // 상세를 열면 공고번호 칸 value와 상세 데이터가 바뀐다. DOM 글자 바뀜이 없어도 패널이 따라와야 한다.
  await setFakeEat(eat, { screen: 'bid', bidNo: 'E261204-702470-0' });
  await expect(panel.getByTestId('panel-percent')).toHaveText('89.217%');
  await panel.close();
  await eat.close();
});

test('전체공고현황에서 연 상세와 마감 공고에서도 값만 보이고 eaT 화면은 건드리지 않는다', async () => {
  const site = await browser.context.newPage();
  await site.goto(`${siteOrigin}/login`);
  await site.close();

  // 전체공고현황 상세에는 금액 칸이 없다. 그래도 같은 공고라 값은 보인다(어디서 넣어야 하는지 알리는 문구는 시안이 정해지면 더한다).
  const viewOnly = await openEat({ ...CHEONGSOL, screen: 'view', bidNo: 'E261204-702470-0' });
  const viewOnlyPanel = await openPanelFor(browser, viewOnly);
  await expect(viewOnlyPanel.getByTestId('panel-percent')).toHaveText('89.217%');
  await expect(viewOnly.getByTestId('fake-amount')).toBeHidden();
  await viewOnlyPanel.close();
  await viewOnly.close();

  // 마감 공고는 eaT가 넣을 수 없다고 판정하지만 금액 칸은 그대로 있다. 확장은 칸을 건드리지 않는다.
  const closed = await openEat({ ...CHEONGSOL, bidNo: 'E261204-702470-0', able: 'N', reason: '연습: 마감된 공고' });
  const closedPanel = await openPanelFor(browser, closed);
  await expect(closedPanel.getByTestId('panel-percent')).toHaveText('89.217%');
  await expect(closed.getByTestId('fake-amount')).toBeVisible();
  await expect(closed.getByTestId('fake-amount')).toHaveValue('0');
  await expect(closed.getByTestId('fake-bid-button')).toBeHidden();
  await closedPanel.close();
  await closed.close();
});
