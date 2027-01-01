/**
 * @module 책임: 확장 e2e가 공유하는 브라우저 준비(확장을 실은 Chromium, 127.0.0.1 밖 요청 막기·기록)와 가짜 eaT·가짜 Server를 다루는
 * 도우미를 소유한다.
 */
import { chromium, expect, type BrowserContext, type Page, type Worker } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// 기본은 빌드 산출물 폴더다. 배포 zip을 푼 폴더로 같은 시험을 돌릴 때만 환경 값으로 바꾼다.
const EXTENSION_DIRECTORY = process.env.EATBID_EXTENSION_DIR ?? path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../.output/chrome-mv3');
const LOCAL_ORIGIN = /^(?:http:\/\/127\.0\.0\.1:\d+|chrome-extension:\/\/[a-p]{32}|data:|about:|chrome:)/u;

export interface ExtensionBrowser {
  readonly context: BrowserContext;
  readonly serviceWorker: Worker;
  /** 127.0.0.1 밖으로 나가려던 요청이다. 시험마다 비어 있어야 한다 — 진짜 eaT(ns.eat.co.kr)로는 시험하지 않는다. */
  readonly outsideRequests: string[];
  readonly extensionId: string;
  /** 확장을 처음 설치할 때 열린 안내 탭의 주소다(#1629). 탭은 이미 닫혀 있다. */
  readonly installTabs: readonly string[];
}

/**
 * 첫 설치 안내 탭이 열리기를 기다렸다가 닫는다. 시험이 탭을 고르는 사이에 앞으로 나오면 엉뚱한 탭을 eaT 탭으로 읽는다.
 */
async function closeInstallTab(context: BrowserContext): Promise<readonly string[]> {
  const guides = () => context.pages().filter((page) => /^http[^?#]*\/help(?:[?#]|$)/u.test(page.url()));
  await expect.poll(() => guides().length, { message: '첫 설치 안내 탭을 기다린다', timeout: 20_000 }).toBeGreaterThan(0);
  const opened = guides();
  const urls = opened.map((page) => page.url());
  for (const page of opened) await page.close();
  return urls;
}

/**
 * `profile`을 주면 그 폴더에 설치를 남긴다. `--disable-extensions-except`로 실은 확장은 크롬을 켤 때마다 새로 설치한 것이 되므로, 이때는 확장을 막는
 * 기본 인자를 빼고 싣는다. `installed`는 그 폴더에 확장이 이미 설치돼 있어 안내 탭을 기다리지 않는다는 뜻이다.
 */
export async function launchExtension(options: { readonly profile?: string; readonly installed?: boolean } = {}): Promise<ExtensionBrowser> {
  const context = await chromium.launchPersistentContext(options.profile ?? '', {
    // 확장은 새 headless 모드의 Chromium에서만 실린다.
    channel: 'chromium',
    ignoreDefaultArgs: options.profile === undefined ? [] : ['--disable-extensions'],
    args: [
      ...(options.profile === undefined ? [`--disable-extensions-except=${EXTENSION_DIRECTORY}`] : []),
      `--load-extension=${EXTENSION_DIRECTORY}`,
      // `updateExtension`이 확장을 다시 실을 때 쓴다.
      '--enable-unsafe-extension-debugging',
      // 진짜 eaT를 포함해 127.0.0.1 밖의 이름은 브라우저가 아예 풀지 못하게 한다. service worker 요청도 덮는다.
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
    ],
  });
  const outsideRequests: string[] = [];
  context.on('request', (request) => {
    if (!LOCAL_ORIGIN.test(request.url())) outsideRequests.push(request.url());
  });
  await context.route('**/*', async (route) => {
    if (LOCAL_ORIGIN.test(route.request().url())) return route.continue();
    outsideRequests.push(route.request().url());
    return route.abort('blockedbyclient');
  });
  const serviceWorker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  const installTabs = options.installed === true ? [] : await closeInstallTab(context);
  return { context, serviceWorker, outsideRequests, extensionId: new URL(serviceWorker.url()).host, installTabs };
}

/**
 * 크롬이 지금 띄워 둔 이 확장의 것들이다(service worker, 사이드 패널, 확장 페이지). Playwright는 다시 켜진 service worker와 사이드 패널을 알리지 않아
 * 크롬에 바로 묻는다.
 */
async function extensionTargets(browser: ExtensionBrowser) {
  const chromium = await browser.context.browser()?.newBrowserCDPSession();
  if (chromium === undefined) throw new Error('크롬에 이어지지 못했습니다');
  const { targetInfos } = await chromium.send('Target.getTargets');
  return { chromium, targets: targetInfos.filter(({ url }) => url.startsWith(`chrome-extension://${browser.extensionId}/`)) };
}

const serviceWorkerIds = async (browser: ExtensionBrowser) =>
  (await extensionTargets(browser)).targets.filter(({ type }) => type === 'service_worker').map(({ targetId }) => targetId);

/** 열려 있는 진짜 사이드 패널의 수다. 시험이 보통 탭으로 연 패널은 주소에 탭 번호가 붙어 있어 세지 않는다. */
export const openSidePanels = async (browser: ExtensionBrowser): Promise<number> =>
  (await extensionTargets(browser)).targets.filter(({ url }) => url.endsWith('/sidepanel.html')).length;

/** 크롬이 한동안 쓰지 않은 service worker를 재우는 것과 같은 상태로 만든다. */
export async function sleepServiceWorker(browser: ExtensionBrowser): Promise<void> {
  const { chromium } = await extensionTargets(browser);
  for (const targetId of await serviceWorkerIds(browser)) await chromium.send('Target.closeTarget', { targetId });
  await expect.poll(() => serviceWorkerIds(browser), { message: 'service worker가 꺼지기를 기다린다' }).toEqual([]);
}

/**
 * 확장을 새 버전으로 갈아 끼우는 것과 같은 일이다. 같은 폴더를 다시 실으면 크롬이 갱신으로 알리고, 열려 있던 화면의 스크립트는 끊긴다. 시험용 크롬은
 * `chrome.runtime.reload()`로 내린 확장을 다시 싣지 않는다. 뒤로는 `serviceWorker`를 쓸 수 없다.
 */
export async function updateExtension(browser: ExtensionBrowser): Promise<void> {
  const old = await serviceWorkerIds(browser);
  const { chromium } = await extensionTargets(browser);
  await chromium.send('Extensions.loadUnpacked', { path: EXTENSION_DIRECTORY });
  await expect.poll(async () => (await serviceWorkerIds(browser)).some((id) => !old.includes(id)), { message: '갱신된 service worker를 기다린다' }).toBe(true);
}

/** 지금 앞에 나와 있는 탭의 id다. Playwright는 모든 페이지에 보이고 초점이 있다고 흉내 내므로 페이지에 묻지 않고 크롬에 묻는다. */
export const frontTabId = async (browser: ExtensionBrowser): Promise<number | undefined> =>
  browser.serviceWorker.evaluate(async () => (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0]?.id);

/**
 * Chromium 탭 id다. 패널을 보통 탭으로 열 때 읽을 탭으로 넘긴다. 확장은 eaT에 host 권한이 없어 탭 주소를 볼 수 없으므로(그래서
 * 주소로 찾지 않는다) 그 페이지를 앞으로 꺼낸 뒤 지금 탭을 고른다.
 */
export async function tabIdOf(browser: ExtensionBrowser, page: Page): Promise<number> {
  await page.bringToFront();
  const id = await frontTabId(browser);
  if (id === undefined) throw new Error(`탭을 찾지 못했습니다: ${page.url()}`);
  return id;
}

/** 사이드 패널을 보통 탭으로 연다. Playwright는 툴바의 확장 단추를 누를 수 없어서다. */
export async function openPanelFor(browser: ExtensionBrowser, eatPage: Page): Promise<Page> {
  const panel = await browser.context.newPage();
  await panel.goto(`chrome-extension://${browser.extensionId}/sidepanel.html?tab=${await tabIdOf(browser, eatPage)}`);
  return panel;
}

/**
 * eaT 화면과 패널을 따로 찍어 한 장으로 붙여 저장한다. 크롬 사이드 패널은 Playwright가 열 수 없어 패널을 보통 탭으로 열었으므로
 * 실제 창처럼 왼쪽에 eaT, 오른쪽에 패널을 둔다. 두 페이지의 창 크기는 이 함수가 맞춘다.
 */
export async function shootSideBySide(
  browser: ExtensionBrowser,
  eat: Page,
  panel: Page,
  window: { readonly width: number; readonly height: number },
  panelWidth: number,
  file: string,
): Promise<void> {
  await eat.setViewportSize({ width: window.width - panelWidth, height: window.height });
  await panel.setViewportSize({ width: panelWidth, height: window.height });
  const [left, right] = [await eat.screenshot(), await panel.screenshot()];
  const sheet = await browser.context.newPage();
  await sheet.setViewportSize(window);
  await sheet.setContent(
    `<body style="margin:0;display:flex;background:#fff">`
    + `<img style="width:${window.width - panelWidth}px;height:${window.height}px" src="data:image/png;base64,${left.toString('base64')}">`
    + `<img style="width:${panelWidth}px;height:${window.height}px;box-shadow:-1px 0 0 #e5e8eb" src="data:image/png;base64,${right.toString('base64')}">`
    + `</body>`,
  );
  await sheet.screenshot({ path: file });
  await sheet.close();
}

export interface FakeServerRequest {
  readonly path: string;
  readonly search: string;
  readonly signedIn: boolean;
  /** eaT 관측 남기기(POST)에만 있다. */
  readonly method?: 'POST';
  readonly origin?: string | null;
  readonly body?: unknown;
}

export async function fakeServerRequests(page: Page, siteOrigin: string): Promise<FakeServerRequest[]> {
  const response = await page.request.get(`${siteOrigin}/__requests`);
  return (await response.json()) as FakeServerRequest[];
}
