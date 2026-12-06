import { chromium, expect, test, type BrowserContext, type Worker } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const EXTENSION_DIRECTORY = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../.output/chrome-mv3');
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

  // 뼈대는 eaT 화면을 건드리지 않는다. 금액 칸은 비어 있고 입찰 단추는 한 번도 눌리지 않았다(ADR 0077).
  await expect(eatPage.getByTestId('fake-amount')).toHaveValue('');
  expect(await eatPage.evaluate(() => (window as unknown as { fakeEatBidButtonPresses: number }).fakeEatBidButtonPresses)).toBe(0);
});
