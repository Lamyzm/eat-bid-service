import { mkdirSync } from 'node:fs';
import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import { launchExtension, openPanelFor, shootSideBySide, type ExtensionBrowser } from './extension';

// 시안 대조용 화면 모음이다(#318, #982). 1366×768 창에 eaT 화면과 오른쪽 사이드 패널(360px)을 나란히 찍고, 패널만 360px과 넓게 연
// 600px로 따로 찍는다. 대조할 때만
// `EATBID_PANEL_SHOTS_DIR`에 저장 폴더를 주고 돌린다 — 평소 e2e에서는 건너뛴다. 가짜 eaT·가짜 Server만 쓴다.
const SHOTS_DIRECTORY = process.env.EATBID_PANEL_SHOTS_DIR;
const WINDOW = { width: 1366, height: 768 } as const;
const PANEL_WIDTH = 360;
/** 사이드 패널을 넓게 끌어 연 폭이다. 확인표가 한 줄 네 칸으로 바뀌는지 본다. */
const WIDE_PANEL_WIDTH = 600;

test.describe.configure({ mode: 'serial' });
test.skip(SHOTS_DIRECTORY === undefined, '시안 대조 때만 EATBID_PANEL_SHOTS_DIR로 켠다');

let browser: ExtensionBrowser;
let fakeEatOrigin: string;
let siteOrigin: string;

test.beforeAll(async ({}, testInfo) => {
  fakeEatOrigin = String(testInfo.config.metadata.fakeEatOrigin);
  siteOrigin = String(testInfo.config.metadata.siteOrigin);
  browser = await launchExtension();
  const page = await browser.context.newPage();
  await page.request.get(`${siteOrigin}/__reset`);
  await page.goto(`${siteOrigin}/login`);
  await page.close();
});

test.afterAll(async () => {
  await browser?.context.close();
});

test.afterEach(() => {
  expect(browser.outsideRequests).toEqual([]);
});

const HAEDEUL = { firm: '해들푸드', brno: '900-00-00016', bidNo: 'E261204-702470-0' };
const YEOUBI = { firm: '(주)여우비축산', brno: '900-00-00035' };

async function openEat(query: Record<string, string>): Promise<Page> {
  const page = await browser.context.newPage();
  await page.setViewportSize({ width: WINDOW.width - PANEL_WIDTH, height: WINDOW.height });
  await page.goto(`${fakeEatOrigin}/eat/detail?${new URLSearchParams(query).toString()}`);
  return page;
}

/** eaT 화면과 패널을 한 장(1366×768)으로 붙이고 패널만 따로도 저장한다. */
async function shoot(name: string, eat: Page, panel: Page): Promise<void> {
  const directory = SHOTS_DIRECTORY ?? '';
  mkdirSync(directory, { recursive: true });
  await shootSideBySide(browser, eat, panel, WINDOW, PANEL_WIDTH, path.join(directory, `${name}.png`));
  for (const width of [PANEL_WIDTH, WIDE_PANEL_WIDTH]) {
    await panel.setViewportSize({ width, height: WINDOW.height });
    await panel.screenshot({ path: path.join(directory, `${name}-panel-${width}.png`), fullPage: true });
  }
  await panel.setViewportSize({ width: PANEL_WIDTH, height: WINDOW.height });
}

async function close(...pages: Page[]): Promise<void> {
  for (const page of pages) await page.close();
}

test('1 값: 업체 이름 → eatbid 값 → 금액 칸에 넣기', async () => {
  const eat = await openEat(HAEDEUL);
  const panel = await openPanelFor(browser, eat);
  await expect(panel.getByTestId('panel-fill')).toBeEnabled();
  await shoot('01-value', eat, panel);
  await close(panel, eat);
});

test('1f 값: 이번 달 선정과 펼친 모델 목록(ADR 0124)', async () => {
  const eat = await openEat(HAEDEUL);
  const panel = await openPanelFor(browser, eat);
  await expect(panel.getByTestId('panel-selection')).toBeVisible();
  await panel.getByTestId('panel-models-summary').click();
  await expect(panel.getByTestId('panel-model-line')).toHaveCount(3);
  // 펼친 목록은 360px 창 아래로 길다. 나란히 찍기 전에 패널 전체 길이를 먼저 남긴다.
  await panel.screenshot({ path: path.join(SHOTS_DIRECTORY ?? '', '01f-models-open-full-360.png'), fullPage: true });
  await shoot('01f-models-open', eat, panel);
  await close(panel, eat);
});

test('1b 값: 금액 칸이 없는 화면은 복사만, 긴 상호는 단추를 세로로', async () => {
  const viewOnly = await openEat({ ...HAEDEUL, screen: 'view' });
  const viewOnlyPanel = await openPanelFor(browser, viewOnly);
  await expect(viewOnlyPanel.getByTestId('panel-copy')).toBeVisible();
  await expect(viewOnlyPanel.getByTestId('panel-fill')).toHaveCount(0);
  await shoot('01b-copy-only', viewOnly, viewOnlyPanel);
  await close(viewOnlyPanel, viewOnly);

  const long = await openEat({ ...YEOUBI, bidNo: 'E261204-702470-0' });
  const longPanel = await openPanelFor(browser, long);
  await expect(longPanel.getByTestId('panel-fill')).toHaveText('(주)여우비축산 금액 칸에 넣기');
  await shoot('01c-long-firm', long, longPanel);
  await close(longPanel, long);
});

test('1d eaT 로그인 안 됨', async () => {
  const eat = await openEat({ firm: 'none', brno: 'none', bidNo: 'E261204-702470-0' });
  const panel = await openPanelFor(browser, eat);
  await expect(panel.getByTestId('panel-message')).toHaveText('eaT에 로그인해 주세요');
  await shoot('01d-eat-signed-out', eat, panel);
  await close(panel, eat);
});

test('1e 값: 이용권 만료 7일 안이면 넣기 단추 아래에 만료 칩', async () => {
  const control = await browser.context.newPage();
  await control.request.get(`${siteOrigin}/__pass?state=active&expiresOn=2026-12-15&endingSoon=1`);
  const eat = await openEat(HAEDEUL);
  const panel = await openPanelFor(browser, eat);
  await expect(panel.getByTestId('panel-pass-ending')).toContainText('만료');
  await shoot('01e-pass-ending', eat, panel);
  await control.request.get(`${siteOrigin}/__pass`);
  await close(panel, eat, control);
});

test('2 채움: 넣은 뒤 eaT 칸을 다시 읽어 같게 넣음', async () => {
  const eat = await openEat(HAEDEUL);
  const panel = await openPanelFor(browser, eat);
  await panel.getByTestId('panel-fill').click();
  await expect(panel.getByTestId('panel-fill-tag')).toHaveText('eatbid 값과 같게 넣음');
  await shoot('02-filled', eat, panel);

  await eat.getByTestId('fake-amount').fill('3541000');
  await eat.getByTestId('fake-amount').press('0');
  await expect(panel.getByTestId('panel-fill-tag')).toHaveText('eatbid 값과 다르게 넣음');
  await shoot('02b-filled-differs', eat, panel);
  await close(panel, eat);
});

test('2c 넣지 못함과 복사 결과: 단추와 확인표는 제자리에 남는다', async () => {
  const eat = await openEat(HAEDEUL);
  const panel = await openPanelFor(browser, eat);
  await expect(panel.getByTestId('panel-fill')).toBeEnabled();
  await panel.evaluate(() => {
    const send = chrome.tabs.sendMessage.bind(chrome.tabs) as (tabId: number, message: unknown) => Promise<unknown>;
    const refuse = async (tabId: number, message: { type?: string }) =>
      message.type === 'eatbid:fill-eat-amount' ? { outcome: 'refused', reason: 'page' } : send(tabId, message);
    Object.defineProperty(chrome.tabs, 'sendMessage', { value: refuse, configurable: true });
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => { throw new Error('권한 없음'); } }, configurable: true });
  });
  await panel.getByTestId('panel-fill').click();
  await expect(panel.getByTestId('panel-fill-failed')).toBeVisible();
  await shoot('02c-fill-failed', eat, panel);
  await panel.getByTestId('panel-copy').click();
  await expect(panel.getByTestId('panel-copy')).toHaveText('복사 실패');
  await shoot('02d-copy-failed', eat, panel);
  await close(panel, eat);

  const copied = await openEat(HAEDEUL);
  const copiedPanel = await openPanelFor(browser, copied);
  await expect(copiedPanel.getByTestId('panel-copy')).toBeEnabled();
  await copiedPanel.setViewportSize({ width: PANEL_WIDTH, height: WINDOW.height });
  await copiedPanel.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => undefined }, configurable: true });
  });
  await copiedPanel.getByTestId('panel-copy').click();
  await expect(copiedPanel.getByTestId('panel-copy')).toHaveText('복사됨');
  // 복사됨은 잠깐 보였다 돌아오므로 여러 폭을 찍지 않고 패널 한 장만 바로 남긴다.
  await copiedPanel.screenshot({ path: path.join(SHOTS_DIRECTORY ?? '', '02e-copied-panel-360.png'), fullPage: true });
  await close(copiedPanel, copied);
});

test('3 값 없음: 이용권 없음과 계산 전', async () => {
  const outside = await openEat({ ...YEOUBI, bidNo: 'E261204-702471-0' });
  const outsidePanel = await openPanelFor(browser, outside);
  await expect(outsidePanel.getByTestId('panel-message')).toHaveText('이용권 없음');
  await shoot('03-no-value-outside-pass', outside, outsidePanel);
  await close(outsidePanel, outside);

  const notComputed = await openEat({ ...HAEDEUL, bidNo: 'E261204-702471-0' });
  const notComputedPanel = await openPanelFor(browser, notComputed);
  await expect(notComputedPanel.getByTestId('panel-message')).toHaveText('아직 계산 전이에요');
  await shoot('03b-no-value-not-computed', notComputed, notComputedPanel);
  await close(notComputedPanel, notComputed);

  const notOffered = await openEat({ ...HAEDEUL, bidNo: 'E261204-702473-0' });
  const notOfferedPanel = await openPanelFor(browser, notOffered);
  await expect(notOfferedPanel.getByTestId('panel-message')).toHaveText('이 공고는 값을 드리지 않아요');
  await shoot('03c-no-value-not-offered', notOffered, notOfferedPanel);
  await close(notOfferedPanel, notOffered);

  const control = await browser.context.newPage();
  await control.request.get(`${siteOrigin}/__pass?state=ended&expiresOn=2026-12-01`);
  const ended = await openEat({ ...YEOUBI, bidNo: 'E261204-702471-0' });
  const endedPanel = await openPanelFor(browser, ended);
  await expect(endedPanel.getByTestId('panel-message')).toHaveText('이용권 만료');
  await shoot('03d-no-value-pass-ended', ended, endedPanel);
  await control.request.get(`${siteOrigin}/__pass`);
  await close(endedPanel, ended, control);
});

test('4 eaT 목록', async () => {
  const eat = await openEat({ ...HAEDEUL, screen: 'list' });
  const panel = await openPanelFor(browser, eat);
  await expect(panel.getByTestId('panel-message')).toHaveText('eaT 공고 상세를 열어 주세요');
  await shoot('04-eat-list', eat, panel);
  await close(panel, eat);
});

test('5 eaT가 아닌 화면', async () => {
  const other = await browser.context.newPage();
  await other.setViewportSize({ width: WINDOW.width - PANEL_WIDTH, height: WINDOW.height });
  await other.setContent('<body style="font:17px sans-serif;padding:24px">다른 사이트</body>');
  const panel = await openPanelFor(browser, other);
  await expect(panel.getByTestId('panel-message')).toHaveText('eaT 공고 상세를 열어 주세요');
  await shoot('05-not-eat-page', other, panel);
  await close(panel, other);
});

test('6 미등록 사업장', async () => {
  const eat = await openEat({ firm: '외부 업체 A', brno: '123-45-67890' });
  const panel = await openPanelFor(browser, eat);
  await expect(panel.getByTestId('panel-message')).toHaveText('등록 안 된 사업장이에요');
  await shoot('06-unregistered', eat, panel);
  await close(panel, eat);
});

test('7 새 버전 필요: 서버가 이 확장 버전을 막음(#488)', async () => {
  const control = await browser.context.newPage();
  await control.request.get(`${siteOrigin}/__minimum?version=99.0.0`);
  const eat = await openEat(HAEDEUL);
  const panel = await openPanelFor(browser, eat);
  await expect(panel.getByTestId('panel-update')).toBeVisible();
  await shoot('07-update-required', eat, panel);
  // 압축 풀어 깐 시험 확장은 스토어 주소가 없어 새 버전을 받지 못한다. 누른 뒤의 안내 줄 화면이다.
  await panel.getByTestId('panel-update').click();
  await expect(panel.getByTestId('panel-update-note')).toBeVisible();
  await expect(panel.getByTestId('panel-update')).toBeEnabled();
  await shoot('07b-update-not-received', eat, panel);
  await control.request.get(`${siteOrigin}/__minimum`);
  await close(panel, eat, control);
});

test('8 eatbid 로그인 전: eaT에서 읽은 공고만 확인표에', async () => {
  const control = await browser.context.newPage();
  await control.goto(`${siteOrigin}/logout`);
  const eat = await openEat(HAEDEUL);
  const panel = await openPanelFor(browser, eat);
  await expect(panel.getByTestId('panel-message')).toHaveText('eatbid 로그인이 필요해요');
  await shoot('08-eatbid-signed-out', eat, panel);
  await control.goto(`${siteOrigin}/login`);
  await close(panel, eat, control);
});
