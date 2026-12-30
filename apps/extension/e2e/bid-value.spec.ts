import { expect, test, type Page } from '@playwright/test';

import { fakeServerRequests, launchExtension, openPanelFor, type ExtensionBrowser } from './extension';

// 가짜 eaT·가짜 Server로만 본다. 진짜 eaT와 우리 운영 Server로는 시험하지 않는다(#270).
test.describe.configure({ mode: 'serial' });

let browser: ExtensionBrowser;
let fakeEatOrigin: string;
let siteOrigin: string;

const VALUE_PATH = /\/bid-value$/u;
const BUSINESSES_PATH = /\/me\/businesses$/u;

/** 가짜 공고의 마감은 사흘 뒤다(`fake-notices.mjs`). 마감이 다른 해이면 화면이 연도까지 쓴다. */
const closesYearPrefix = () => {
  const koreanYear = (days: number) => new Date(Date.now() + (9 + days * 24) * 60 * 60 * 1000).getUTCFullYear();
  return koreanYear(3) === koreanYear(0) ? '' : `${koreanYear(3)}-`;
};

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

const HAEDEUL = { firm: '해들푸드', brno: '900-00-00016' };
const YEOUBI = { firm: '여우비축산', brno: '900-00-00035' };
const isValueOrList = (request: { path: string }) => BUSINESSES_PATH.test(request.path) || VALUE_PATH.test(request.path);

test('서버가 이 확장 버전을 막으면 업데이트 안내만 보이고 세션·등록 목록·값 요청을 하나도 보내지 않는다', async () => {
  const control = await browser.context.newPage();
  // 로그인한 사용자도 막힌다. 막힘은 세션보다 먼저다.
  await control.goto(`${siteOrigin}/login`);
  await control.request.get(`${siteOrigin}/__minimum?version=99.0.0`);
  const eat = await openEat({ ...HAEDEUL, bidNo: 'E261204-702470-0' });
  const panel = await openPanelFor(browser, eat);

  await expect(panel.getByTestId('panel-update')).toHaveText('새 버전 받기');
  await expect(panel.getByTestId('panel-message')).toHaveText('새 버전이 필요해요');
  await expect(panel.getByTestId('panel-value')).toHaveCount(0);
  expect(await fakeServerRequests(panel, siteOrigin)).toEqual([]);
  // 시험 확장은 스토어에서 받을 수 없다. 누르면 받지 못했다는 안내가 보이고 단추는 다시 누를 수 있다.
  await panel.getByTestId('panel-update').click();
  await expect(panel.getByTestId('panel-update-note')).toBeVisible();
  await expect(panel.getByTestId('panel-update')).toBeEnabled();

  // 스위치를 끄면 같은 패널이 다시 모을 때 값으로 돌아온다.
  await control.request.get(`${siteOrigin}/__minimum`);
  await panel.reload();
  await expect(panel.getByTestId('panel-percent')).toHaveText('88.463%');
  await control.goto(`${siteOrigin}/logout`);
  await Promise.all([control.close(), panel.close(), eat.close()]);
});

test('사이트에 로그인하지 않았으면 로그인 안내만 보이고 등록 목록과 값 요청을 보내지 않는다', async () => {
  const eat = await openEat({ ...HAEDEUL, bidNo: 'E261204-702470-0' });
  const panel = await openPanelFor(browser, eat);

  await expect(panel.getByRole('button', { name: 'eatbid 로그인', exact: true })).toBeVisible();
  // 로그인 전에는 어느 사업장 값인지 모르므로 제목에 사업장을 두지 않는다.
  await expect(panel.getByTestId('panel-firm')).toHaveCount(0);
  await expect(panel.getByTestId('panel-account')).toHaveCount(0);
  await expect(panel.getByTestId('panel-percent')).toHaveCount(0);
  // 로그인 전에는 eaT에서 읽은 공고번호·기초금액 줄만 있다. 모르는 줄은 빈칸으로 두지 않고 뺀다.
  await expect(panel.getByTestId('panel-notice-head')).toHaveText('지금 보는 공고');
  await expect(panel.getByTestId('panel-notice-bid-no')).toHaveText('E261204-702470-0');
  await expect(panel.getByTestId('panel-notice-base')).toHaveText('3,960,000원');
  await expect(panel.getByTestId('panel-notice-closes')).toHaveCount(0);
  await expect(panel.getByTestId('panel-open-auction')).toHaveCount(0);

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

  const eat = await openEat({ ...HAEDEUL, bidNo: 'E261204-702470-0' });
  const panel = await openPanelFor(browser, eat);

  await expect(panel.getByTestId('panel-percent')).toHaveText('88.463%');
  await expect(panel.getByTestId('panel-won')).toHaveText('3,503,135원');
  // eaT 머리의 업체 이름 글자는 잘려 있다. 패널은 eaT 데이터의 온전한 이름을 보인다.
  await expect(eat.getByTestId('fake-login-firm')).toHaveText('해들..');
  await expect(panel.getByTestId('panel-firm')).toHaveText('해들푸드');
  // 값 아래 확인표가 어느 공고의 값인지 댄다(#967 B안). 기초금액은 eaT 화면에서, 학교·공고명·마감·하한율은 Server가 찾은 공고에서 온다.
  await expect(panel.getByTestId('panel-notice-head')).toHaveText('가온중학교');
  await expect(panel.getByTestId('panel-notice-title')).toHaveText('2027년 1월 육류 구매');
  await expect(panel.getByTestId('panel-notice-base')).toHaveText('3,960,000원');
  await expect(panel.getByTestId('panel-notice-closes')).toHaveText(new RegExp(`^${closesYearPrefix()}\\d{2}-\\d{2} \\d{2}:\\d{2}, 3일 0시간 남음$`, 'u'));
  await expect(panel.getByTestId('panel-notice-bid-no')).toHaveText('E261204-702470-0');
  await expect(panel.getByTestId('panel-notice-floor')).toHaveText('90%');
  await expect(panel.getByTestId('panel-account')).toHaveText('t***@example.com');

  const requests = await fakeServerRequests(panel, siteOrigin);
  expect(requests.filter((request) => VALUE_PATH.test(request.path))).toEqual([
    {
      path: '/api/v1/me/businesses/41/bid-value',
      search: '?bidNo=E261204-702470-0&include=business-value&include=auction-context&include=value-models',
      signedIn: true,
    },
  ]);

  // 사이트의 그 공고 상세는 우리 숫자 id로 연다. 공고번호 글자는 주소에 싣지 않는다.
  const [detail] = await Promise.all([browser.context.waitForEvent('page'), panel.getByTestId('panel-open-auction').click()]);
  await detail.waitForLoadState();
  expect(detail.url()).toBe(`${siteOrigin}/auctions/2797346`);
  await detail.close();
  // 사업자번호는 맞추기에만 쓴다. Server로 가는 요청 어디에도 싣지 않는다.
  expect(requests.filter((request) => request.search.includes('9000000016'))).toEqual([]);

  // 값만 보였다. 금액 칸은 처음 값 0 그대로이고 입찰 단추는 눌리지 않았다(ADR 0077 조건 1 — 열기만 해서는 넣지 않는다).
  await expect(eat.getByTestId('fake-amount')).toHaveValue('0');
  expect(await eat.evaluate(() => (window as unknown as { fakeEatBidButtonPresses: number }).fakeEatBidButtonPresses)).toBe(0);
  await panel.close();
  await eat.close();
});

test('값 아래 이번 달 선정과 이유를 보이고, 펼친 모델 칸은 다시 그려도 펼친 채로 남는다(ADR 0124)', async () => {
  const eat = await openEat({ ...HAEDEUL, bidNo: 'E261204-702470-0' });
  const panel = await openPanelFor(browser, eat);
  await expect(panel.getByTestId('panel-selection')).toHaveText('이번 달 선정 K2지난달과 같아요. 1등 V6이 낙찰 4건 앞서지만, 7건 이상 앞서야 바꿔요');
  const tile = panel.getByTestId('panel-models');
  await expect(tile).toHaveText('모델 3개이 값이면 낙찰12건 K216건 V612건 B0');
  await expect(tile).toHaveAttribute('aria-expanded', 'false');

  await tile.click();
  await expect(tile).toHaveAttribute('aria-expanded', 'true');
  const lines = panel.getByTestId('panel-model-line');
  await expect(lines).toHaveCount(3);
  await expect(panel.getByTestId('panel-tile-more')).toContainText('낙찰 건수는 넣은 공고 44건에서');
  await expect(lines.nth(0)).toContainText('K288.463%');
  await expect(lines.nth(1)).toContainText('V688.585%');
  // 이 공고에 값을 못 낸 모델은 `–`이다. 줄에는 넣기·고르기 단추가 없다.
  await expect(lines.nth(2)).toContainText('B0–');
  await expect(panel.getByTestId('panel-tile-more').locator('button')).toHaveCount(0);

  // 같은 탭에서 eaT 틀만 바뀌어 패널이 다시 그려져도 펼친 칸은 접히지 않고, 칸에 있던 초점도 돌아온다.
  await tile.focus();
  await setFakeEat(eat, YEOUBI);
  await expect(panel.getByTestId('panel-selection')).toHaveText('이번 달 선정 K2이 사업장 기록이 적어 전국 1등 방식을 써요');
  await expect(panel.getByTestId('panel-model-line').first()).toBeVisible();
  await expect(tile).toBeFocused();
  await expect(tile).toContainText('낙찰 기록 없음');
  await expect(panel.getByTestId('panel-model-line').nth(1)).toContainText('V6–');

  // 사장님이 다른 곳으로 초점을 옮겼으면 다시 그려도 칸으로 끌어오지 않는다.
  await panel.getByTestId('panel-copy').focus();
  await setFakeEat(eat, HAEDEUL);
  await expect(panel.getByTestId('panel-selection')).toHaveText('이번 달 선정 K2지난달과 같아요. 1등 V6이 낙찰 4건 앞서지만, 7건 이상 앞서야 바꿔요');
  await expect(tile).not.toBeFocused();
  await panel.close();
  await eat.close();
});

test('eaT 로그인 업체가 바뀌면 패널의 업체 이름과 값이 그 업체 것으로 바뀐다', async () => {
  const eat = await openEat({ ...HAEDEUL, bidNo: 'E261204-702470-0' });
  const panel = await openPanelFor(browser, eat);
  await expect(panel.getByTestId('panel-percent')).toHaveText('88.463%');

  // 같은 탭에서 다른 업체로 다시 로그인한 화면이다.
  await eat.goto(eatUrl({ ...YEOUBI, bidNo: 'E261204-702470-0' }));
  await expect(panel.getByTestId('panel-firm')).toHaveText('여우비축산');
  await expect(panel.getByTestId('panel-percent')).toHaveText('88.127%');
  await expect(panel.getByTestId('panel-won')).toHaveText('3,489,830원');

  // 주소가 그대로인 채 페이지 상태만 바뀌어도(eaT는 한 화면 안에서 틀을 갈아 끼운다) 패널이 따라온다.
  await setFakeEat(eat, HAEDEUL);
  await expect(panel.getByTestId('panel-firm')).toHaveText('해들푸드');
  await expect(panel.getByTestId('panel-percent')).toHaveText('88.463%');
  await panel.close();
  await eat.close();
});

test('긴 상호는 넣기 단추 안에서 두 줄이 되어도 단추 높이가 48px 그대로다', async () => {
  const eat = await openEat({ ...YEOUBI, firm: '(주)여우비축산', bidNo: 'E261204-702470-0' });
  const panel = await openPanelFor(browser, eat);
  await expect(panel.getByTestId('panel-fill')).toHaveText('(주)여우비축산 금액 칸에 넣기');
  expect((await panel.getByTestId('panel-fill').boundingBox())?.height).toBe(48);
  expect((await panel.getByTestId('panel-copy').boundingBox())?.height).toBe(48);
  await panel.close();
  await eat.close();
});

test('열린 공고에 없는 공고번호면 값 없이 아직 계산 전이에요만 보인다', async () => {
  const eat = await openEat({ ...HAEDEUL, bidNo: 'E261204-999999-0' });
  const panel = await openPanelFor(browser, eat);
  await expect(panel.getByTestId('panel-message')).toHaveText('아직 계산 전이에요');
  await expect(panel.getByTestId('panel-percent')).toHaveCount(0);
  await panel.close();
  await eat.close();
});

test('공고 목록 화면이면 로그인 업체와 공고 상세를 열라는 말만 보이고 등록 목록·값 요청을 보내지 않는다', async () => {
  // eaT는 사업자번호를 공고 상세 화면의 데이터에만 둔다(2026-12-06 실측). 목록에서는 맞출 번호가 없다.
  const eat = await openEat({ ...HAEDEUL, screen: 'list' });
  const panel = await openPanelFor(browser, eat);
  await expect(panel.getByTestId('panel-message')).toHaveText('eaT 공고 상세를 열어 주세요');
  await expect(panel.getByTestId('panel-firm')).toHaveText('해들푸드');
  expect((await fakeServerRequests(panel, siteOrigin)).filter(isValueOrList)).toEqual([]);
  await expect(panel.getByTestId('panel-percent')).toHaveCount(0);
  expect((await fakeServerRequests(panel, siteOrigin)).filter((request) => VALUE_PATH.test(request.path))).toEqual([]);
  // 공고가 아닌 화면에는 확인표 대신 사이트의 넣을 공고 목록으로 가는 길이 있다.
  await expect(panel.getByTestId('panel-notice')).toHaveCount(0);
  const [work] = await Promise.all([browser.context.waitForEvent('page'), panel.getByTestId('panel-open-work').click()]);
  await work.waitForLoadState();
  expect(work.url()).toBe(`${siteOrigin}/work`);
  await work.close();
  await panel.close();
  await eat.close();
});

test('사이트에서 로그아웃을 누르면 랜딩이 아니라 계정 메뉴가 있는 내 계정이 새 탭에 열린다', async () => {
  const eat = await openEat({ ...HAEDEUL, bidNo: 'E261204-702470-0' });
  const panel = await openPanelFor(browser, eat);

  const [account] = await Promise.all([
    browser.context.waitForEvent('page'),
    panel.getByRole('button', { name: '사이트에서 로그아웃' }).click(),
  ]);
  await expect(account).toHaveURL(`${siteOrigin}/account`);
  await Promise.all([account.close(), panel.close(), eat.close()]);
});

test('등록되지 않은 사업자번호면 등록 안 된 사업장과 사업자번호를 보이고 값 요청을 보내지 않는다', async () => {
  const eat = await openEat({ firm: '없는상회', brno: '123-45-67890', bidNo: 'E261204-702470-0' });
  const panel = await openPanelFor(browser, eat);
  await expect(panel.getByTestId('panel-message')).toHaveText('등록 안 된 사업장이에요');
  await expect(panel.getByTestId('panel-detail')).toHaveText('사업자번호 123-45-67890');
  await expect(panel.getByTestId('panel-firm')).toHaveText('없는상회');
  const requests = await fakeServerRequests(panel, siteOrigin);
  expect(requests.filter((request) => BUSINESSES_PATH.test(request.path))).toHaveLength(1);
  expect(requests.filter((request) => VALUE_PATH.test(request.path))).toEqual([]);

  // 등록은 사이트 설정 화면에서 한다. 사업자번호는 주소의 # 뒤로만 넘겨 Server 요청에 남지 않는다.
  const [setup] = await Promise.all([
    browser.context.waitForEvent('page'),
    panel.getByRole('button', { name: '사이트에서 사업장 등록' }).click(),
  ]);
  await setup.waitForLoadState();
  expect(setup.url()).toBe(`${siteOrigin}/setup#business-number=1234567890`);
  await setup.close();
  await panel.close();
  await eat.close();
});

test('eaT에 로그인하지 않았으면 업체 이름 없이 eaT 로그인을 하라는 말만 보인다', async () => {
  const eat = await openEat({ firm: 'none', brno: 'none', bidNo: 'E261204-702470-0' });
  const panel = await openPanelFor(browser, eat);
  await expect(panel.getByTestId('panel-message')).toHaveText('eaT에 로그인해 주세요');
  await expect(panel.getByTestId('panel-firm')).toHaveCount(0);
  expect((await fakeServerRequests(panel, siteOrigin)).filter(isValueOrList)).toEqual([]);
  await panel.close();
  await eat.close();
});

test('값이 없는 공고는 계산 전, 이용권이 없는 계정은 이용권 없음으로 가른다', async () => {
  const noValue = await openEat({ ...HAEDEUL, bidNo: 'E261204-702471-0' });
  const noValuePanel = await openPanelFor(browser, noValue);
  await expect(noValuePanel.getByTestId('panel-message')).toHaveText('아직 계산 전이에요');
  await expect(noValuePanel.getByTestId('panel-locked')).toHaveCount(0);
  await noValuePanel.close();
  await noValue.close();

  const notEnabled = await openEat({ ...YEOUBI, bidNo: 'E261204-702471-0' });
  const notEnabledPanel = await openPanelFor(browser, notEnabled);
  await expect(notEnabledPanel.getByTestId('panel-message')).toHaveText('이용권 없음');
  await expect(notEnabledPanel.getByTestId('panel-percent')).toHaveCount(0);
  // 값 자리는 흐린 고정 글이고 낭독에서 빠진다(#1150). 넣기 단추는 없다.
  await expect(notEnabledPanel.getByTestId('panel-locked')).toHaveAttribute('aria-hidden', 'true');
  await expect(notEnabledPanel.getByTestId('panel-fill')).toHaveCount(0);
  await notEnabledPanel.close();
  await notEnabled.close();
});

test('목록에서 공고 상세를 열면 같은 탭에서 그 공고의 값으로 바뀐다', async () => {
  const site = await browser.context.newPage();
  await site.goto(`${siteOrigin}/login`);
  await site.close();

  const eat = await openEat({ ...HAEDEUL, screen: 'list' });
  const panel = await openPanelFor(browser, eat);
  await expect(panel.getByTestId('panel-message')).toHaveText('eaT 공고 상세를 열어 주세요');

  // 상세를 열면 공고번호 칸 value와 상세 데이터가 바뀐다. DOM 글자 바뀜이 없어도 패널이 따라와야 한다.
  await setFakeEat(eat, { screen: 'bid', bidNo: 'E261204-702470-0' });
  await expect(panel.getByTestId('panel-percent')).toHaveText('88.463%');
  await panel.close();
  await eat.close();
});

test('전체공고현황에서 연 상세와 마감 공고에서도 값만 보이고 eaT 화면은 건드리지 않는다', async () => {
  const site = await browser.context.newPage();
  await site.goto(`${siteOrigin}/login`);
  await site.close();

  // 전체공고현황 상세에는 금액 칸이 없다. 그래도 같은 공고라 값은 보인다(어디서 넣어야 하는지 알리는 문구는 시안이 정해지면 더한다).
  const viewOnly = await openEat({ ...HAEDEUL, screen: 'view', bidNo: 'E261204-702470-0' });
  const viewOnlyPanel = await openPanelFor(browser, viewOnly);
  await expect(viewOnlyPanel.getByTestId('panel-percent')).toHaveText('88.463%');
  await expect(viewOnly.getByTestId('fake-amount')).toBeHidden();
  await viewOnlyPanel.close();
  await viewOnly.close();

  // 마감 공고는 eaT가 넣을 수 없다고 판정하지만 금액 칸은 그대로 있다. 확장은 칸을 건드리지 않는다.
  const closed = await openEat({ ...HAEDEUL, bidNo: 'E261204-702470-0', able: 'N', reason: '연습: 마감된 공고' });
  const closedPanel = await openPanelFor(browser, closed);
  await expect(closedPanel.getByTestId('panel-percent')).toHaveText('88.463%');
  await expect(closed.getByTestId('fake-amount')).toBeVisible();
  await expect(closed.getByTestId('fake-amount')).toHaveValue('0');
  await expect(closed.getByTestId('fake-bid-button')).toBeHidden();
  await closedPanel.close();
  await closed.close();
});
