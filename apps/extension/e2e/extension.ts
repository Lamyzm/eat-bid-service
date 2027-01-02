/**
 * @module 책임: 확장 e2e가 공유하는 브라우저 준비(가짜 Server에만 붙는 확장을 실은 Chromium)와 확장의 service worker·가짜 Server를 다루는 도우미를 소유한다.
 * 요청을 막고 패널을 여는 일은 `walled-browser.mjs`가 맡는다.
 */
import { expect, type BrowserContext, type Page, type Worker } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { E2E_SITE_ORIGIN } from './ports.mjs';
import { launchWalledExtension } from './walled-browser.mjs';

export { frontTabId, openPanelFor, tabIdOf } from './walled-browser.mjs';

// 기본은 빌드 산출물 폴더다. 배포 zip을 푼 폴더로 같은 시험을 돌릴 때만 환경 값으로 바꾼다.
const EXTENSION_DIRECTORY = process.env.EATBID_EXTENSION_DIR ?? path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../.output/chrome-mv3');

export interface ExtensionBrowser {
  readonly context: BrowserContext;
  readonly serviceWorker: Worker;
  /** 127.0.0.1 밖으로 나가려던 요청이다. 시험마다 비어 있어야 한다 — 진짜 eaT(ns.eat.co.kr)로는 시험하지 않는다. */
  readonly outsideRequests: string[];
  readonly extensionId: string;
  /** 확장을 처음 설치할 때 열린 안내 탭의 주소다(#1629). 탭은 이미 닫혀 있다. */
  readonly installTabs: readonly string[];
}

export async function launchExtension(): Promise<ExtensionBrowser> {
  return launchWalledExtension({
    extensionDirectory: EXTENSION_DIRECTORY,
    siteOrigin: E2E_SITE_ORIGIN,
    // `updateExtension`이 확장을 다시 실을 때 쓴다.
    args: ['--enable-unsafe-extension-debugging'],
  });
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
