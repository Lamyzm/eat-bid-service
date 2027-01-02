/**
 * @module 책임: 확장을 실은 시험 크롬을 연다. 이 PC(127.0.0.1)와 확장이 붙은 사이트 하나만 열어 두고 나머지는 이름 풀기와 요청 두 곳에서 막아, 진짜 eaT로는
 * 아무 요청도 나가지 않게 한다. e2e, 손으로 눌러 보는 자리, 체험 계정 시험대가 함께 쓴다.
 */
import { setTimeout as sleep } from "node:timers/promises";

import { chromium } from "@playwright/test";

const LOCAL_HOST = "127.0.0.1";
/** 시험 크롬이 이 PC 밖에서 닿아도 되는 유일한 곳이다. */
export const PRODUCTION_SITE_ORIGIN = "https://eatbid.net";
/** 네트워크로 나가지 않는 주소다. */
const BROWSER_INTERNAL = /^(?:chrome-extension:\/\/[a-p]{32}|data:|blob:|about:|chrome:)/u;
const GUIDE_TAB = /^http[^?#]*\/help(?:[/?#]|$)/u;
const GUIDE_DEADLINE_MILLISECONDS = 20_000;

/** 크롬의 이름 풀기 규칙이다. Playwright가 보지 못하는 요청(다시 켜진 service worker)도 막는다. */
export function resolverRules(siteOrigin) {
  const { hostname } = new URL(siteOrigin);
  if (siteOrigin !== PRODUCTION_SITE_ORIGIN && hostname !== LOCAL_HOST) throw new Error(`시험 크롬을 붙일 수 없는 사이트입니다: ${siteOrigin}`);
  return ["MAP * ~NOTFOUND", ...new Set([LOCAL_HOST, hostname])].map((rule, index) => (index === 0 ? rule : `EXCLUDE ${rule}`)).join(", ");
}

/** 이 주소로 요청을 보내도 되는가. 사이트는 origin이 똑같아야 한다. */
export function isInsideWalls(url, siteOrigin) {
  if (BROWSER_INTERNAL.test(url)) return true;
  const { origin, hostname, protocol } = new URL(url);
  return origin === siteOrigin || (hostname === LOCAL_HOST && protocol === "http:");
}

/**
 * 첫 설치 안내 탭(#1629)이 열리기를 기다렸다가 닫는다. 시험이 탭을 고르는 사이에 앞으로 나오면 엉뚱한 탭을 eaT 탭으로 읽는다.
 *
 * @param {import("@playwright/test").BrowserContext} context
 */
async function closeInstallTabs(context) {
  const guides = () => context.pages().filter((page) => GUIDE_TAB.test(page.url()));
  const deadline = Date.now() + GUIDE_DEADLINE_MILLISECONDS;
  while (guides().length === 0) {
    if (Date.now() > deadline) throw new Error("첫 설치 안내 탭이 열리지 않았습니다");
    await sleep(100);
  }
  const opened = guides();
  const urls = opened.map((page) => page.url());
  for (const page of opened) await page.close();
  return urls;
}

/**
 * @param {{ extensionDirectory: string, siteOrigin: string, profileDirectory?: string } & import("@playwright/test").LaunchOptions & import("@playwright/test").BrowserContextOptions} input
 */
export async function launchWalledExtension({ extensionDirectory, siteOrigin, profileDirectory = "", args = [], ...options }) {
  const context = await chromium.launchPersistentContext(profileDirectory, {
    // 확장은 새 headless 모드의 Chromium에서만 실린다.
    channel: "chromium",
    ...options,
    args: [
      `--disable-extensions-except=${extensionDirectory}`,
      `--load-extension=${extensionDirectory}`,
      `--host-resolver-rules=${resolverRules(siteOrigin)}`,
      ...args,
    ],
  });
  /** 벽 밖으로 나가려던 요청의 주소다. @type {string[]} */
  const outsideRequests = [];
  context.on("request", (request) => {
    if (!isInsideWalls(request.url(), siteOrigin)) outsideRequests.push(request.url());
  });
  await context.route("**/*", async (route) => {
    if (isInsideWalls(route.request().url(), siteOrigin)) return route.continue();
    outsideRequests.push(route.request().url());
    return route.abort("blockedbyclient");
  });
  const serviceWorker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
  const installTabs = await closeInstallTabs(context);
  return { context, serviceWorker, outsideRequests, extensionId: new URL(serviceWorker.url()).host, installTabs };
}

/**
 * 지금 앞에 나와 있는 탭의 id다. Playwright는 모든 페이지에 보이고 초점이 있다고 흉내 내므로 페이지에 묻지 않고 크롬에 묻는다.
 *
 * @param {{ serviceWorker: import("@playwright/test").Worker }} browser
 * @returns {Promise<number | undefined>}
 */
export function frontTabId({ serviceWorker }) {
  return serviceWorker.evaluate(async () => (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0]?.id);
}

/**
 * Chromium 탭 id다. 패널을 보통 탭으로 열 때 읽을 탭으로 넘긴다. 확장은 eaT에 host 권한이 없어 탭 주소를 볼 수 없으므로(그래서 주소로 찾지 않는다) 그
 * 페이지를 앞으로 꺼낸 뒤 지금 탭을 고른다.
 *
 * @param {{ serviceWorker: import("@playwright/test").Worker }} browser
 * @param {import("@playwright/test").Page} page
 */
export async function tabIdOf(browser, page) {
  await page.bringToFront();
  const id = await frontTabId(browser);
  if (id === undefined) throw new Error(`탭을 찾지 못했습니다: ${page.url()}`);
  return id;
}

/**
 * 사이드 패널을 보통 탭으로 연다. Playwright는 툴바의 확장 단추를 누를 수 없어서다.
 *
 * @param {{ context: import("@playwright/test").BrowserContext, serviceWorker: import("@playwright/test").Worker, extensionId: string }} browser
 * @param {import("@playwright/test").Page} eatPage
 */
export async function openPanelFor(browser, eatPage) {
  const tabId = await tabIdOf(browser, eatPage);
  const panel = await browser.context.newPage();
  await panel.goto(`chrome-extension://${browser.extensionId}/sidepanel.html?tab=${tabId}`);
  return panel;
}
