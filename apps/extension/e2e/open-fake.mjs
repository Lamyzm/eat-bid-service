/**
 * @module 책임: 패널을 손으로 눌러 보는 자리를 연다(#1390). 가짜 Server와 가짜 eaT를 켜고, 확장을 실은 Chromium에 상태 목록을 띄운다. 목록에서
 * 하나를 누르면 가짜 eaT 창과 패널 창이 나란히 열린다. 이 PC 밖으로 나가는 요청은 막으므로 진짜 eaT에는 닿지 않는다.
 */
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "@playwright/test";

import { CONFIRMED_STATES, UNDRAWN_STATES } from "./panel-states.mjs";
import { E2E_FAKE_EAT_ORIGIN, E2E_FAKE_EAT_PORT, E2E_FAKE_SERVER_PORT, E2E_SITE_ORIGIN } from "./ports.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const extension = path.join(root, ".output/chrome-mv3");
const PANEL_WIDTH = 360;
const EAT_WIDTH = 760;
const HEIGHT = 760;
const states = [...CONFIRMED_STATES, ...UNDRAWN_STATES].filter((state) => state.testOnly !== true);

const env = { ...process.env, EATBID_FAKE_EAT_PORT: E2E_FAKE_EAT_PORT, EATBID_FAKE_SERVER_PORT: E2E_FAKE_SERVER_PORT };
const servers = ["fake-eat/serve.mjs", "e2e/fake-server.mjs"].map((file) => spawn(process.execPath, [path.join(root, file)], { stdio: "inherit", env }));
const stop = () => {
  for (const server of servers) server.kill();
};
process.on("exit", stop);
process.on("SIGINT", () => process.exit(0));

async function waitFor(url) {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    if (await fetch(url).then((response) => response.ok, () => false)) return;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`켜지지 않았습니다: ${url}`);
}
await Promise.all([waitFor(`${E2E_FAKE_EAT_ORIGIN}/health`), waitFor(`${E2E_SITE_ORIGIN}/health`)]);

const context = await chromium.launchPersistentContext("", {
  channel: "chromium",
  headless: process.env.EATBID_FAKE_HEADLESS === "1",
  viewport: null,
  args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`, "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"],
});
// 확장을 처음 설치할 때 열리는 안내 탭(#1629)은 상태 목록을 가리므로 닫는다.
context.on("page", (page) => void page.waitForURL(`${E2E_SITE_ORIGIN}/help**`, { timeout: 3000 }).then(() => page.close(), () => undefined));
const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
const extensionId = new URL(worker.url()).host;
const control = (route) => context.request.get(`${E2E_SITE_ORIGIN}${route}`);

let opened = [];

const [list] = context.pages();
// 창이 화면 밖으로 나가면 크롬이 열지 않는다. 작은 화면에서는 패널을 오른쪽 끝에 붙이고 eaT 창을 남은 자리에 맞춘다.
const screenSize = await list.evaluate(() => ({ width: screen.availWidth, height: screen.availHeight }));
const panelLeft = Math.min(1230, screenSize.width - PANEL_WIDTH - 16);

/** 앞에 연 두 창을 닫고 Server 스위치를 되돌린 뒤 고른 상태를 연다. */
async function openState(name) {
  const state = states.find((candidate) => candidate.name === name);
  if (state === undefined) return;
  await Promise.all(opened.map(async (page) => page.close().catch(() => undefined)));
  await control("/__reset");
  await control("/login");
  for (const route of state.control ?? []) await control(route);
  const open = async (url, left, width) => {
    const page = context.waitForEvent("page");
    const tabId = await worker.evaluate(async (window) => (await chrome.windows.create(window))?.tabs?.[0]?.id, { url, left, width, top: 0, height: Math.min(HEIGHT + 90, screenSize.height), type: "popup" });
    return { page: await page, tabId };
  };
  const eat = await open(`${E2E_FAKE_EAT_ORIGIN}/eat/detail?${new URLSearchParams(state.eat)}`, Math.max(0, panelLeft - EAT_WIDTH - 10), Math.min(EAT_WIDTH, panelLeft - 10));
  await eat.page.waitForLoadState();
  const panel = await open(`chrome-extension://${extensionId}/sidepanel.html?tab=${eat.tabId}`, panelLeft, PANEL_WIDTH + 16);
  opened = [eat.page, panel.page];
}

const rows = (list) => list.map(({ name, label, step }) => `<li><button data-name="${name}">${name} ${label}</button>${step === undefined ? "" : `<small> 연 뒤 ${step}</small>`}</li>`).join("");
await list.exposeFunction("openState", openState);
// 사이트에서 누르면 eaT에서 그 공고가 열리는지 보는 자리다(ADR 0143). 크롬이 탭을 옆에 여는지까지 보려고 보통 창으로 연다.
await list.exposeFunction("openSite", async () => {
  const page = await context.newPage();
  await page.goto(`${E2E_SITE_ORIGIN}/eat-open`);
});
// eaT 공고 화면의 `eatbid 열기` 단추를 누르는 자리다(ADR 0155). 단추와 진짜 사이드 패널은 보통 창에만 있어 아래 상태들의 팝업 창으로는 볼 수 없다.
await list.exposeFunction("openEat", async () => {
  const page = await context.newPage();
  await page.goto(`${E2E_FAKE_EAT_ORIGIN}/eat/detail`);
});
await control("/login");
await list.setContent(`<!doctype html><meta charset="utf-8"><title>패널 상태</title><body style="font:15px sans-serif;line-height:2">
<h1 style="font-size:18px">사이트에서 공고 열기</h1><p><button data-site="open">eaT에서 열기를 눌러 보는 자리</button></p>
<h1 style="font-size:18px">eaT 공고 화면에서 패널 열기</h1><p><button data-site="eat">eatbid 열기를 눌러 보는 자리</button></p>
<h1 style="font-size:18px">확정 시안의 상태</h1><ol>${rows(CONFIRMED_STATES)}</ol>
<h2 style="font-size:18px">시안에 그림이 없는 상태</h2><ol>${rows(states.slice(CONFIRMED_STATES.length))}</ol></body>`);
await list.evaluate(() => document.addEventListener("click", (event) => {
  const name = event.target instanceof HTMLButtonElement ? event.target.dataset.name : undefined;
  if (name !== undefined) void window.openState(name);
  else if (event.target instanceof HTMLButtonElement && event.target.dataset.site === "open") void window.openSite();
  else if (event.target instanceof HTMLButtonElement && event.target.dataset.site === "eat") void window.openEat();
}));
console.log("상태 목록을 열었습니다. 목록 창을 닫으면 끝납니다.");
if (process.env.EATBID_FAKE_HEADLESS === "1") {
  await openState("18-done");
  await opened[1].getByTestId("panel-track").waitFor();
  console.log((await opened[1].locator("body").innerText()).slice(0, 200));
  await list.close();
} else {
  await list.waitForEvent("close", { timeout: 0 });
}
await context.close();
process.exit(0);
