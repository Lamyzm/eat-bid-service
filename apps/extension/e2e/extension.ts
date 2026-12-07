/**
 * @module 책임: 확장 e2e가 공유하는 브라우저 준비(확장을 실은 Chromium, 127.0.0.1 밖 요청 막기·기록)와 가짜 eaT·가짜 Server를 다루는
 * 도우미를 소유한다.
 */
import { chromium, type BrowserContext, type Page, type Worker } from '@playwright/test';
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
}

export async function launchExtension(): Promise<ExtensionBrowser> {
  const context = await chromium.launchPersistentContext('', {
    // 확장은 새 headless 모드의 Chromium에서만 실린다.
    channel: 'chromium',
    args: [
      `--disable-extensions-except=${EXTENSION_DIRECTORY}`,
      `--load-extension=${EXTENSION_DIRECTORY}`,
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
  return { context, serviceWorker, outsideRequests, extensionId: new URL(serviceWorker.url()).host };
}

/**
 * Chromium 탭 id다. 패널을 보통 탭으로 열 때 읽을 탭으로 넘긴다. 확장은 eaT에 host 권한이 없어 탭 주소를 볼 수 없으므로(그래서
 * 주소로 찾지 않는다) 그 페이지를 앞으로 꺼낸 뒤 지금 탭을 고른다.
 */
export async function tabIdOf(browser: ExtensionBrowser, page: Page): Promise<number> {
  await page.bringToFront();
  const id = await browser.serviceWorker.evaluate(async () => (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0]?.id);
  if (id === undefined) throw new Error(`탭을 찾지 못했습니다: ${page.url()}`);
  return id;
}

/** 사이드 패널을 보통 탭으로 연다. Playwright는 툴바의 확장 단추를 누를 수 없어서다. */
export async function openPanelFor(browser: ExtensionBrowser, eatPage: Page): Promise<Page> {
  const panel = await browser.context.newPage();
  await panel.goto(`chrome-extension://${browser.extensionId}/sidepanel.html?tab=${await tabIdOf(browser, eatPage)}`);
  return panel;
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
