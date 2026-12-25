import { readFileSync } from 'node:fs';
import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import { fakeServerRequests, frontTabId, launchExtension, tabIdOf, type ExtensionBrowser } from './extension';

/** 사이트에서 누르면 eaT에서 그 공고가 열린다(#1437, ADR 0143). 가짜 공고 가는 900000000001, 나는 900000000002다. */
const NOTICE = { id: '900000000001', bidNo: 'E261204-702470-0' };
const OTHER = { id: '900000000002', bidNo: 'E261204-702471-0' };
const BID_MENU = '2310200';
const PUBLIC_MENU = '8061000';

let browser: ExtensionBrowser;
let eatOrigin: string;
let siteOrigin: string;
let site: Page;

interface FakeEat {
  readonly calls: { menu: string; noticeId: string; reload: boolean }[];
  signIn(): Promise<void>;
}
const calls = async (eat: Page) => eat.evaluate(() => (window as unknown as { fakeEat: FakeEat }).fakeEat.calls);
const signIn = async (eat: Page) => {
  await eat.evaluate(async () => (window as unknown as { fakeEat: FakeEat }).fakeEat.signIn());
  await expect(eat.getByTestId('fake-sign-out')).toBeVisible();
};
const press = async (name: string) => site.getByTestId(name).click();
const replies = () => site.getByTestId('replies').locator('li');
const eatPages = () => browser.context.pages().filter((page) => page.url().startsWith(eatOrigin));
/** 확장이 그 탭을 앞으로 꺼냈는가다. 앞에 나온 탭을 먼저 읽는다. 그 탭의 id를 알아내는 도우미가 탭을 앞으로 꺼내기 때문이다. */
const expectInFront = async (page: Page) => {
  const front = await frontTabId(browser);
  expect(front).toBe(await tabIdOf(browser, page));
};

/** 로그인하지 않은 eaT 첫 화면을 사용자가 직접 열어 둔 것이다. */
async function openEatHome(): Promise<Page> {
  const eat = await browser.context.newPage();
  await eat.goto(`${eatOrigin}/eat/start`);
  await expect(eat.getByTestId('fake-sign-in')).toBeVisible();
  return eat;
}

/** 사이트에서 눌러 새로 열린 eaT 탭이다. */
async function newEatTab(name: string): Promise<Page> {
  const opened = browser.context.waitForEvent('page');
  await press(name);
  return opened;
}

test.beforeEach(async ({}, testInfo) => {
  eatOrigin = String(testInfo.config.metadata.fakeEatOrigin);
  siteOrigin = String(testInfo.config.metadata.siteOrigin);
  browser = await launchExtension();
  site = await browser.context.newPage();
  await site.goto(`${siteOrigin}/eat-open`);
  await site.request.get(`${siteOrigin}/__reset`);
});

test.afterEach(async () => {
  // 진짜 eaT로도, 우리 Server로도 요청이 나가지 않는다. 공고를 여는 일은 이 PC 안에서 끝난다.
  expect(browser.outsideRequests).toEqual([]);
  expect(await fakeServerRequests(site, siteOrigin)).toEqual([]);
  for (const eat of eatPages()) expect(await eat.evaluate(() => (window as unknown as { fakeEatBidButtonPresses: number }).fakeEatBidButtonPresses)).toBe(0);
  await browser.context.close();
});

test('eaT 탭이 없고 로그인하지 않았으면 새 탭에서 공개 상세가 열린다', async () => {
  const eat = await newEatTab('open-a');
  await expect(eat.getByTestId('fake-bid-number')).toHaveValue(NOTICE.bidNo);
  await expect(replies()).toHaveText(['{"ok":true}']);
  expect(await calls(eat)).toEqual([{ menu: PUBLIC_MENU, noticeId: NOTICE.id, reload: false }]);
  expect(new URL(eat.url()).pathname).toBe('/eat/start');
  await expectInFront(eat);
});

test('로그인 전에 연 공고는 로그인하면 내공고 상세로 한 번만 다시 열린다', async () => {
  const eat = await newEatTab('open-a');
  await expect(eat.getByTestId('fake-bid-number')).toHaveValue(NOTICE.bidNo);
  // 로그인하며 창이 지워진 뒤에 돌아온다. 그 전에 연 공고는 남지 않아 아래 단언이 실패한다.
  await signIn(eat);
  await expect(eat.getByTestId('fake-amount-row')).toBeVisible();
  await expect(eat.getByTestId('fake-bid-number')).toHaveValue(NOTICE.bidNo);
  const both = [{ menu: PUBLIC_MENU, noticeId: NOTICE.id, reload: false }, { menu: BID_MENU, noticeId: NOTICE.id, reload: false }];
  expect(await calls(eat)).toEqual(both);
  // 사용자가 그 화면을 닫으면 다시 열지 않는다. 다리는 1초마다 본다.
  await eat.getByTestId('fake-close').click();
  await eat.waitForTimeout(2_500);
  await expect(eat.getByTestId('fake-home')).toBeVisible();
  expect(await calls(eat)).toEqual(both);
});

test('로그인한 eaT 탭이 있으면 그 탭을 앞으로 가져와 내공고 상세를 연다', async () => {
  const eat = await openEatHome();
  await signIn(eat);
  await site.bringToFront();
  await press('open-a');
  await expect(replies()).toHaveText(['{"ok":true}']);
  await expect(eat.getByTestId('fake-bid-number')).toHaveValue(NOTICE.bidNo);
  await expect(eat.getByTestId('fake-amount-row')).toBeVisible();
  expect(await calls(eat)).toEqual([{ menu: BID_MENU, noticeId: NOTICE.id, reload: false }]);
  expect(eatPages()).toEqual([eat]);
  await expectInFront(eat);
});

test('다른 공고 화면이 열려 있으면 적어 둔 금액과 동의를 그대로 두고 새 탭에서 연다', async () => {
  const eat = await openEatHome();
  await signIn(eat);
  await eat.getByTestId('fake-open-from-list').click();
  await expect(eat.getByTestId('fake-bid-number')).toHaveValue(OTHER.bidNo);
  await eat.getByTestId('fake-amount').fill('3503135');
  await eat.getByTestId('fake-agree-0').check();
  const before = await calls(eat);
  await site.bringToFront();

  const added = await newEatTab('open-a');
  // 새 탭은 이어진 로그인으로 들어가 내공고 상세가 열린다.
  await expect(added.getByTestId('fake-amount-row')).toBeVisible();
  await expect(added.getByTestId('fake-bid-number')).toHaveValue(NOTICE.bidNo);
  await expect(replies()).toHaveText(['{"ok":true}']);
  await expect(eat.getByTestId('fake-bid-number')).toHaveValue(OTHER.bidNo);
  await expect(eat.getByTestId('fake-amount')).toHaveValue('3503135');
  await expect(eat.getByTestId('fake-agree-0')).toBeChecked();
  expect(await calls(eat)).toEqual(before);
  // 새 탭의 로그인이 이어지기 전에 공개 상세를 열지 않았다. 일찍 열면 로그인되며 지워진다.
  expect(await calls(added)).toEqual([{ menu: BID_MENU, noticeId: NOTICE.id, reload: false }]);
});

test('같은 공고가 이미 열려 있으면 적어 둔 금액을 두고 그 탭을 앞으로 가져온다', async () => {
  const eat = await openEatHome();
  await signIn(eat);
  await press('open-a');
  await expect(eat.getByTestId('fake-bid-number')).toHaveValue(NOTICE.bidNo);
  // 첫 답이 오기 전에 다시 누르면 여는 중인 한 번으로 합쳐진다. 그 경우는 아래 `연달아 눌러도`가 본다.
  await expect(replies()).toHaveText(['{"ok":true}']);
  await eat.getByTestId('fake-amount').fill('3503135');
  await site.bringToFront();
  await press('open-a');
  await expect(replies()).toHaveText(['{"ok":true}', '{"ok":true}']);
  await expect(eat.getByTestId('fake-amount')).toHaveValue('3503135');
  // 두 번째 누름도 eaT에 그 창을 앞으로 가져오라고 부탁한다. 다시 부르지는 않는다(`reload` 거짓).
  const front = { menu: BID_MENU, noticeId: NOTICE.id, reload: false };
  expect(await calls(eat)).toEqual([front, front]);
  expect(eatPages()).toEqual([eat]);
  await expectInFront(eat);
});

test('연달아 눌러도 탭 하나에서 한 번만 열리고 누를 때마다 답이 온다', async () => {
  const opened = browser.context.waitForEvent('page');
  for (const _ of [1, 2, 3]) await site.evaluate(() => document.querySelector<HTMLButtonElement>('[data-testid="open-a"]')?.click());
  const eat = await opened;
  await expect(replies()).toHaveText(['{"ok":true}', '{"ok":true}', '{"ok":true}']);
  expect(await calls(eat)).toHaveLength(1);
  expect(eatPages()).toHaveLength(1);
});

test('공고번호를 id로 보내면 열지 않고 까닭을 답한다', async () => {
  await press('open-wrong');
  await press('presence');
  await expect(replies()).toHaveText(['{"ok":false,"reason":"bad-request"}', /^\{"version":"[0-9.]+","can":\["open-notice"\]\}$/u]);
  expect(eatPages()).toEqual([]);
});

test('eaT에 없는 공고면 보이지 않았다고 답하고 다시 열지 않는다', async () => {
  const eat = await newEatTab('open-missing');
  await expect(replies()).toHaveText(['{"ok":false,"reason":"not-shown"}'], { timeout: 25_000 });
  expect(await calls(eat)).toHaveLength(1);
});

test('다른 사이트에는 말을 걸 길이 없다', async () => {
  const eat = await openEatHome();
  const answer = await eat.evaluate(async (extensionId) => {
    const runtime = (globalThis as { chrome?: { runtime?: { sendMessage?: (id: string, message: unknown) => Promise<unknown> } } }).chrome?.runtime;
    if (runtime?.sendMessage === undefined) return '길 없음';
    return Promise.race([runtime.sendMessage(extensionId, { type: 'eatbid:presence' }), new Promise((resolve) => setTimeout(() => resolve('답 없음'), 1_000))]).catch(() => '답 없음');
  }, browser.extensionId);
  expect(['길 없음', '답 없음']).toContain(answer);
});

test('service worker가 잠든 뒤에 눌러도 열린다', async () => {
  // 멈춘 worker를 Playwright는 닫혔다고 알리지 않는다. 크롬이 확장 페이지의 CDP에 알리는 상태로 본다.
  const extensionPage = await browser.context.newPage();
  await extensionPage.goto(`chrome-extension://${browser.extensionId}/practice.html`);
  const session = await browser.context.newCDPSession(extensionPage);
  const states: string[] = [];
  session.on('ServiceWorker.workerVersionUpdated', ({ versions }) => states.push(...versions.map(({ runningStatus }) => runningStatus)));
  await session.send('ServiceWorker.enable');
  await session.send('ServiceWorker.stopAllWorkers');
  await expect.poll(() => states.at(-1)).toBe('stopped');
  states.length = 0;

  const eat = await newEatTab('open-a');
  await expect(eat.getByTestId('fake-bid-number')).toHaveValue(NOTICE.bidNo);
  await expect(replies()).toHaveText(['{"ok":true}']);
  // 누르기 전까지 멈춰 있었고, 누른 뒤에 새로 켜졌다.
  expect(states).toContain('running');
});

test('권한은 그대로이고 크롬이 사용자에게 다시 물을 것이 없다', async () => {
  const directory = process.env.EATBID_EXTENSION_DIR ?? path.resolve(import.meta.dirname, '../.output/chrome-mv3');
  const manifest = JSON.parse(readFileSync(path.join(directory, 'manifest.json'), 'utf8')) as Record<string, unknown>;
  expect(manifest.permissions).toEqual(['sidePanel', 'contextMenus']);
  expect(manifest.host_permissions).toEqual([`${siteOrigin}/*`]);
  expect(manifest.externally_connectable).toEqual({ matches: [`${siteOrigin}/*`] });
  expect(manifest.optional_permissions).toBeUndefined();
  const extensionPage = await browser.context.newPage();
  await extensionPage.goto(`chrome-extension://${browser.extensionId}/practice.html`);
  const { externally_connectable: _channel, ...before } = manifest;
  const warnings = await extensionPage.evaluate(
    async (manifests) => Promise.all(manifests.map(async (text) => chrome.management.getPermissionWarningsByManifest(text))),
    [before, manifest].map((value) => JSON.stringify(value)),
  );
  expect(warnings[1]).toEqual(warnings[0]);
});
