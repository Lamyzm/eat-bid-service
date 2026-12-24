import { expect, test, type Page } from '@playwright/test';

import { EXTENSION_ORIGIN } from '../scripts/extension-identity.mjs';
import { fakeServerRequests, launchExtension, openPanelFor, type ExtensionBrowser, type FakeServerRequest } from './extension';

// 확장이 eaT 상세에서 읽은 판정·넣은 금액을 Server에 남기는지 본다(#272). 가짜 eaT·가짜 Server로만 본다.
test.describe.configure({ mode: 'serial' });

let browser: ExtensionBrowser;
let fakeEatOrigin: string;
let siteOrigin: string;

const OBSERVATION_PATH = /\/eat-observations$/u;

test.beforeAll(async ({}, testInfo) => {
  fakeEatOrigin = String(testInfo.config.metadata.fakeEatOrigin);
  siteOrigin = String(testInfo.config.metadata.siteOrigin);
  browser = await launchExtension();
  const site = await browser.context.newPage();
  await site.goto(`${siteOrigin}/login`);
  await site.close();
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

async function openEat(query: Record<string, string>): Promise<Page> {
  const page = await browser.context.newPage();
  await page.goto(`${fakeEatOrigin}/eat/detail?${new URLSearchParams(query).toString()}`);
  return page;
}

async function observations(page: Page): Promise<FakeServerRequest[]> {
  return (await fakeServerRequests(page, siteOrigin)).filter((request) => OBSERVATION_PATH.test(request.path));
}

const HAEDEUL = { firm: '해들푸드', brno: '900-00-00016' };

test('입찰 화면을 열면 판정과 안 넣음을 고정 확장 origin과 사이트 세션으로 한 번 남기고 사업자번호는 싣지 않는다', async () => {
  const eat = await openEat({ ...HAEDEUL, bidNo: 'E261204-702470-0' });
  const panel = await openPanelFor(browser, eat);
  await expect(panel.getByTestId('panel-percent')).toBeVisible();

  await expect.poll(async () => (await observations(panel)).length).toBe(1);
  const [sent] = await observations(panel);
  expect(sent?.path).toBe('/api/v1/me/businesses/41/eat-observations');
  expect(sent?.origin).toBe(EXTENSION_ORIGIN);
  expect(sent?.signedIn).toBe(true);
  expect(sent?.body).toEqual({ bidNo: 'E261204-702470-0', ability: { able: true }, submittedAmount: null });
  expect(JSON.stringify(sent)).not.toContain('9000000016');

  // 같은 공고를 다시 읽어도(eaT 칸에 치기·패널 다시 모으기) 같은 관측은 다시 보내지 않는다.
  await panel.getByTestId('panel-fill').click();
  await expect(panel.getByTestId('panel-compare')).toBeVisible();
  await panel.waitForTimeout(500);
  expect(await observations(panel)).toHaveLength(1);
  await panel.close();
  await eat.close();
});

test('투찰 뒤 eaT가 넣은 금액을 보이면 그 금액으로 새 관측을 남긴다', async () => {
  const eat = await openEat({ ...HAEDEUL, bidNo: 'E261204-702470-0' });
  const panel = await openPanelFor(browser, eat);
  await expect.poll(async () => (await observations(panel)).length).toBe(1);

  // eaT는 투찰을 저장하면 상세를 다시 읽어 ds_eftInfo에 금액을 싣는다. 가짜 eaT는 그 결과만 흉내 낸다.
  await eat.evaluate(() => (window as unknown as { fakeEat: { set(next: unknown): void } }).fakeEat.set({ submitted: '3503135', able: 'N', reason: '이미 응찰하셨습니다.' }));
  await expect.poll(async () => (await observations(panel)).length).toBe(2);
  expect((await observations(panel))[1]?.body).toEqual({
    bidNo: 'E261204-702470-0',
    ability: { able: false, reason: '이미 응찰하셨습니다.' },
    submittedAmount: { amount: '3503135.00', currency: 'KRW' },
  });
  await panel.close();
  await eat.close();
});

test('eaT가 이미 응찰했다는데 금액을 못 읽으면 안 넣음으로 남기지 않는다(#1351)', async () => {
  const eat = await openEat({ ...HAEDEUL, bidNo: 'E261204-702470-0', able: 'N', reason: '이미 응찰하셨습니다.', submitted: '*******' });
  const panel = await openPanelFor(browser, eat);
  await expect(panel.getByTestId('panel-percent')).toBeVisible();
  await panel.waitForTimeout(500);
  expect(await observations(panel)).toEqual([]);

  // 금액이 읽히면 그때 남긴다. 위에서 보내지 않은 것이 관측 길이 끊겨서가 아님을 함께 본다.
  await eat.evaluate(() => (window as unknown as { fakeEat: { set(next: unknown): void } }).fakeEat.set({ submitted: '3503135' }));
  await expect.poll(async () => (await observations(panel)).length).toBe(1);
  expect((await observations(panel))[0]?.body).toMatchObject({ submittedAmount: { amount: '3503135.00', currency: 'KRW' } });
  await panel.close();
  await eat.close();
});

test('넣을 수 없는 공고는 eaT 사유 글과 함께 남기고, 값이 없는 업체여도 남긴다', async () => {
  const eat = await openEat({ ...HAEDEUL, bidNo: 'E261204-702471-0', able: 'N', reason: '입찰 참여 대상이 아닙니다.' });
  const panel = await openPanelFor(browser, eat);
  await expect.poll(async () => (await observations(panel)).length).toBe(1);
  expect((await observations(panel))[0]?.body).toEqual({
    bidNo: 'E261204-702471-0',
    ability: { able: false, reason: '입찰 참여 대상이 아닙니다.' },
    submittedAmount: null,
  });
  await panel.close();
  await eat.close();
});

test('공고 목록이나 등록 안 된 업체에서는 관측을 보내지 않는다', async () => {
  const list = await openEat({ ...HAEDEUL, screen: 'list' });
  const listPanel = await openPanelFor(browser, list);
  await expect(listPanel.getByTestId('panel-message')).toBeVisible();
  const stranger = await openEat({ firm: '모르는 업체', brno: '900-00-00099', bidNo: 'E261204-702470-0' });
  const strangerPanel = await openPanelFor(browser, stranger);
  await expect(strangerPanel.getByTestId('panel-body')).toContainText('등록');
  await strangerPanel.waitForTimeout(500);
  expect(await observations(strangerPanel)).toEqual([]);
});
