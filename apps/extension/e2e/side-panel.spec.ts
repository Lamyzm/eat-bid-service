import { chromium, expect, test, type BrowserContext, type Worker } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// 기본은 빌드 산출물 폴더다. 배포 zip을 푼 폴더로 같은 시험을 돌릴 때만 환경 값으로 바꾼다.
const EXTENSION_DIRECTORY = process.env.EATBID_EXTENSION_DIR ?? path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../.output/chrome-mv3');
const LOCAL_ORIGIN = /^(?:http:\/\/127\.0\.0\.1:\d+|chrome-extension:\/\/[a-p]{32}|data:|about:|chrome:)/u;

let context: BrowserContext;
let serviceWorker: Worker;
const outsideRequests: string[] = [];

test.beforeAll(async () => {
  context = await chromium.launchPersistentContext('', {
    // 확장은 새 headless 모드의 Chromium에서만 실린다.
    channel: 'chromium',
    args: [
      `--disable-extensions-except=${EXTENSION_DIRECTORY}`,
      `--load-extension=${EXTENSION_DIRECTORY}`,
      // 진짜 eaT를 포함해 127.0.0.1 밖의 이름은 브라우저가 아예 풀지 못하게 한다. service worker 요청도 덮는다.
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
    ],
  });
  context.on('request', (request) => {
    if (!LOCAL_ORIGIN.test(request.url())) outsideRequests.push(request.url());
  });
  await context.route('**/*', async (route) => {
    if (LOCAL_ORIGIN.test(route.request().url())) return route.continue();
    outsideRequests.push(route.request().url());
    return route.abort('blockedbyclient');
  });
  serviceWorker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
});

test.afterAll(async () => {
  await context?.close();
});

test.afterEach(() => {
  // 시험 중 localhost 밖으로 나간 요청은 하나도 없어야 한다. 진짜 eaT(ns.eat.co.kr)로는 시험하지 않는다.
  expect(outsideRequests).toEqual([]);
});

test('가짜 eaT 공고 화면에서 확장 단추가 사이드 패널을 열고 패널에 제목이 뜬다', async ({}, testInfo) => {
  const fakeEatOrigin = String(testInfo.config.metadata.fakeEatOrigin);
  const extensionId = new URL(serviceWorker.url()).host;

  const eatPage = await context.newPage();
  await eatPage.goto(`${fakeEatOrigin}/eat/detail`);
  await expect(eatPage.getByTestId('fake-bid-number')).toHaveText('E000000-000001-0');

  // 툴바의 확장 단추는 Playwright가 누를 수 없다. 단추를 누르면 패널이 열리도록 설정됐는지와, 이 탭에서 패널이
  // 켜져 있고 sidepanel.html을 가리키는지를 크롬 sidePanel API로 확인한다.
  const panelState = await serviceWorker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ url: 'http://127.0.0.1/*' });
    return {
      behavior: await chrome.sidePanel.getPanelBehavior(),
      options: await chrome.sidePanel.getOptions({ tabId: tab?.id }),
      manifestPath: chrome.runtime.getManifest().side_panel?.default_path,
    };
  });
  expect(panelState).toEqual({
    behavior: { openPanelOnActionClick: true },
    options: expect.objectContaining({ enabled: true, path: 'sidepanel.html' }),
    manifestPath: 'sidepanel.html',
  });

  const panel = await context.newPage();
  await panel.goto(`chrome-extension://${extensionId}/sidepanel.html`);
  await expect(panel.getByRole('heading', { level: 1, name: 'eatbid' })).toBeVisible();
  await panel.close();

  // 뼈대는 eaT 화면을 건드리지 않는다. 금액 칸은 비어 있고 입찰 단추는 한 번도 눌리지 않았다(ADR 0077).
  await expect(eatPage.getByTestId('fake-amount')).toHaveValue('');
  expect(await eatPage.evaluate(() => (window as unknown as { fakeEatBidButtonPresses: number }).fakeEatBidButtonPresses)).toBe(0);
});

test('사이드 패널의 연습 화면 단추가 확장 안의 가짜 eaT를 인터넷 없이 연다', async () => {
  const extensionId = new URL(serviceWorker.url()).host;
  const panel = await context.newPage();
  await panel.goto(`chrome-extension://${extensionId}/sidepanel.html`);

  const [practice] = await Promise.all([context.waitForEvent('page'), panel.getByRole('button', { name: '연습 화면' }).click()]);
  await practice.waitForLoadState();
  expect(practice.url()).toBe(`chrome-extension://${extensionId}/practice.html`);
  await expect(practice.getByTestId('practice-banner')).toHaveText('연습 화면');
  await expect(practice.getByTestId('fake-bid-number')).toHaveText('E000000-000001-0');
  await expect(practice.getByLabel('입찰금액(원)')).toHaveValue('');
  expect(await practice.evaluate(() => (window as unknown as { fakeEatBidButtonPresses: number }).fakeEatBidButtonPresses)).toBe(0);
  await practice.close();
  await panel.close();
});

test('확장 단추 메뉴에 연습 화면 항목이 걸려 있다', async () => {
  // 툴바 메뉴는 Playwright가 열 수 없다. 설치 때 만든 항목이 있으면 update가 성공하고, 없으면 크롬이 오류를 낸다.
  // 항목을 누르면 연습 화면을 여는 처리는 background 단위 시험(practice-menu.test.ts)이 본다.
  const exists = await serviceWorker.evaluate(async () => {
    try {
      await chrome.contextMenus.update('eatbid-practice', {});
      return true;
    } catch {
      return false;
    }
  });
  expect(exists).toBe(true);
});
