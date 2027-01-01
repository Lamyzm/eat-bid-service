import { mkdirSync } from 'node:fs';
import path from 'node:path';

import { expect, test, type Page, type TestInfo } from '@playwright/test';

import { coveredWhileScrolling, wearEatLayout } from './eat-layout';
import { launchExtension, openPanelFor, openSidePanels, sleepServiceWorker, updateExtension, type ExtensionBrowser } from './extension';

/** eaT 화면의 `eatbid 열기` 단추가 크롬의 진짜 사이드 패널을 여는지 본다(#1629, ADR 0155). */
let browser: ExtensionBrowser;
let eatOrigin: string;

const door = (eat: Page) => eat.getByRole('button', { name: 'eatbid 열기', exact: true });
const putAway = (eat: Page) => eat.getByRole('button', { name: '지금만 숨기기' });
/** 단추는 화면이 바뀐 것을 알아챈 뒤(최대 1초) 잠깐 더 기다렸다가 보인다. 그 시간이 모두 지나도 숨어 있는지 본다. */
async function staysHidden(eat: Page) {
  await eat.waitForTimeout(1700);
  await expect(door(eat)).toBeHidden();
}
const openPanels = () => openSidePanels(browser);
/** 리뷰에 쓰는 사진이다. `EATBID_PANEL_DOOR_SHOTS`에 폴더를 주면 거기 남긴다. */
async function shoot(eat: Page, testInfo: TestInfo, name: string) {
  const folder = process.env.EATBID_PANEL_DOOR_SHOTS ?? testInfo.outputPath();
  mkdirSync(folder, { recursive: true });
  await eat.screenshot({ path: path.join(folder, `${name}.png`) });
}

async function openEat(route = '/eat/detail'): Promise<Page> {
  const eat = await browser.context.newPage();
  await eat.goto(`${eatOrigin}${route}`);
  await eat.bringToFront();
  return eat;
}

test.beforeEach(async ({}, testInfo) => {
  eatOrigin = String(testInfo.config.metadata.fakeEatOrigin);
  browser = await launchExtension();
});

test.afterEach(async () => {
  expect(browser.outsideRequests).toEqual([]);
  // 단추를 누르는 일이 eaT의 입찰 단추를 누르는 일로 이어지지 않는다(ADR 0077).
  for (const eat of browser.context.pages().filter((page) => page.url().startsWith(eatOrigin))) {
    expect(await eat.evaluate(() => (window as unknown as { fakeEatBidButtonPresses: number }).fakeEatBidButtonPresses)).toBe(0);
  }
  await browser.context.close();
});

test('eaT 화면의 단추를 누르면 사이드 패널이 열리고 단추는 숨는다', async () => {
  const eat = await openEat();
  await expect(door(eat)).toBeVisible();
  expect(await openPanels()).toBe(0);
  await door(eat).click();
  await expect.poll(openPanels).toBe(1);
  await expect(door(eat)).toBeHidden();
});

test('사이드 패널을 닫으면 단추가 다시 보이고 다시 누르면 또 열린다', async () => {
  const eat = await openEat();
  await door(eat).click();
  await expect.poll(openPanels).toBe(1);
  await expect(door(eat)).toBeHidden();
  await browser.serviceWorker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    await (chrome.sidePanel as unknown as { close(options: { windowId: number }): Promise<void> }).close({ windowId: tab?.windowId ?? 0 });
  });
  await expect.poll(openPanels).toBe(0);
  await expect(door(eat)).toBeVisible();
  await door(eat).click();
  await expect.poll(openPanels).toBe(1);
});

test('확장의 service worker가 잠들어 있어도 누르면 깨어나 패널을 연다', async () => {
  const eat = await openEat();
  await expect(door(eat)).toBeVisible();
  await sleepServiceWorker(browser);
  await door(eat).click();
  await expect.poll(openPanels).toBe(1);
  await expect(door(eat)).toBeHidden();
});

test('패널이 열린 채 다시 불러온 화면과 옮겨 간 eaT 탭에도 단추가 나오지 않는다', async () => {
  const eat = await openEat();
  await door(eat).click();
  await expect(door(eat)).toBeHidden();
  await eat.reload();
  const other = await openEat();
  for (const page of [other, eat]) {
    await page.bringToFront();
    await staysHidden(page);
  }
});

test('공고 상세에서만 보이고 목록과 첫 화면과 로그인하지 않은 상세에서는 나오지 않는다', async () => {
  const eat = await openEat('/eat/detail?screen=list');
  const go = (screen: string) => eat.evaluate((next) => (window as unknown as { fakeEat: { set(state: object): void } }).fakeEat.set({ screen: next }), screen);
  await staysHidden(eat);
  for (const detail of ['bid', 'view']) {
    await go(detail);
    await expect(door(eat)).toBeVisible();
    await go('list');
    await expect(door(eat)).toBeHidden();
  }
  for (const elsewhere of ['home', 'public']) {
    await go(elsewhere);
    await staysHidden(eat);
  }
});

test('누르면 패널만 열리고 eaT의 값과 동의 칸과 단추는 하나도 바뀌지 않는다', async () => {
  const eat = await openEat();
  await eat.getByTestId('fake-amount').fill('3510000');
  await eat.getByTestId('fake-agreements').getByRole('checkbox').first().check();
  await expect(door(eat)).toBeVisible();
  /** eaT가 가진 것 전부다. 화면의 칸과 단추, 그리고 확장이 읽고 쓰는 Nexacro 값을 함께 적는다. */
  const everything = () => eat.evaluate(() => {
    const fake = window as unknown as { fakeEat: { calls: unknown[] }; fakeEatBidButtonPresses: number };
    return {
      controls: [...document.querySelectorAll<HTMLInputElement | HTMLButtonElement>('input, button, select, textarea')]
        .map((node) => [node.dataset.testid, node.value, node instanceof HTMLInputElement && node.checked, node.disabled, node.hidden]),
      text: document.body.innerText,
      presses: fake.fakeEatBidButtonPresses,
      opened: fake.fakeEat.calls.length,
    };
  });
  await eat.evaluate(() => {
    const touched: string[] = [];
    (window as unknown as { touched: string[] }).touched = touched;
    new MutationObserver((records) => touched.push(...records.map((record) => `${record.type} ${record.target.nodeName}`)))
      .observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
    for (const type of ['input', 'change', 'focusin', 'focusout', 'submit']) document.addEventListener(type, () => touched.push(type), true);
  });
  const before = await everything();
  expect(before.controls.filter(([, , checked]) => checked)).toHaveLength(1);
  await door(eat).click();
  await expect.poll(openPanels).toBe(1);
  await expect(door(eat)).toBeHidden();
  // 패널이 eaT를 읽고 그리는 일이 끝날 때까지 본다.
  await eat.waitForTimeout(1500);
  expect(await everything()).toEqual(before);
  expect(await eat.evaluate(() => (window as unknown as { touched: string[] }).touched)).toEqual([]);
});

test('입찰금액을 치다가 눌러도 칸의 초점과 적은 글자가 그대로이고 누름이 eaT 문서로 올라가지 않는다', async () => {
  const eat = await openEat();
  await eat.evaluate(() => {
    const heard: string[] = [];
    (window as unknown as { heard: string[] }).heard = heard;
    for (const type of ['pointerdown', 'mousedown', 'mouseup', 'click', 'keydown']) document.addEventListener(type, () => heard.push(type));
  });
  const amount = eat.getByTestId('fake-amount');
  await amount.fill('5100868');
  await door(eat).click();
  await expect.poll(openPanels).toBe(1);
  await expect(amount).toBeFocused();
  await expect(amount).toHaveValue('5100868');
  expect(await eat.evaluate(() => (window as unknown as { heard: string[] }).heard)).toEqual([]);
});

test('eaT에서 시작한 끌기를 단추 위에서 놓으면 eaT가 그 놓음을 듣고 패널은 열리지 않는다', async () => {
  const eat = await openEat();
  await expect(door(eat)).toBeVisible();
  await eat.evaluate(() => {
    const heard: string[] = [];
    (window as unknown as { heard: string[] }).heard = heard;
    for (const type of ['mousedown', 'mouseup']) document.addEventListener(type, () => heard.push(type));
  });
  const [from, to] = [await eat.locator('body').boundingBox(), await door(eat).boundingBox()];
  if (from === null || to === null) throw new Error('끌 자리를 찾지 못했습니다');
  await eat.mouse.move(from.x + 5, from.y + 5);
  await eat.mouse.down();
  await eat.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 5 });
  await eat.mouse.up();
  expect(await eat.evaluate(() => (window as unknown as { heard: string[] }).heard)).toEqual(['mousedown', 'mouseup']);
  await eat.waitForTimeout(500);
  expect(await openPanels()).toBe(0);
});

test('숨긴 단추는 그 화면에서 다시 나오지 않고 화면을 새로 열면 나온다', async () => {
  const eat = await openEat();
  await expect(door(eat)).toBeVisible();
  await putAway(eat).click();
  await expect(door(eat)).toHaveCount(0);
  const panel = await openPanelFor(browser, eat);
  // 패널이 이 탭에 통로를 이었다가 끊는 것까지 겪게 한다.
  await panel.waitForTimeout(700);
  await panel.close();
  await eat.bringToFront();
  await staysHidden(eat);
  await eat.reload();
  await expect(door(eat)).toBeVisible();
});

test('확장이 갱신돼 끊긴 화면에서 누르면 새로고침하라고 알리고 그 글도 eaT의 칸을 가리지 않는다', async ({}, testInfo) => {
  const eat = await openEat();
  await expect(door(eat)).toBeVisible();
  await updateExtension(browser);
  await eat.setViewportSize({ width: 1366, height: 657 });
  await wearEatLayout(eat);
  await door(eat).click();
  const notice = eat.getByRole('status');
  await expect(notice).toHaveText('열지 못했어요. 새로고침한 뒤 공고를 다시 열어 주세요');
  await expect(door(eat)).toBeHidden();
  const box = await notice.boundingBox();
  if (box === null) throw new Error('글이 그려지지 않았습니다');
  expect(await coveredWhileScrolling(eat, box)).toEqual([]);
  await shoot(eat, testInfo, 'door-stale-1366');
  await putAway(eat).click();
  await expect(eat.getByRole('status')).toHaveCount(0);
});

test('사이드 패널 자리가 없는 팝업 창에는 단추를 그리지 않는다', async () => {
  const opened = browser.context.waitForEvent('page');
  await browser.serviceWorker.evaluate(async (url) => { await chrome.windows.create({ url, type: 'popup' }); }, `${eatOrigin}/eat/detail`);
  const popup = await opened;
  await popup.waitForLoadState();
  await popup.waitForTimeout(1700);
  await expect(door(popup)).toHaveCount(0);
});

// 1242는 1366 창에서 크롬을 110%로 확대한 너비다.
for (const [width, height] of [[1242, 597], [1366, 657], [1920, 969], [2560, 1329]] as const) {
  test(`${width} 창에서 단추와 숨기기가 입찰금액 칸과 추첨 번호와 입찰 단추를 가리지 않는다`, async ({}, testInfo) => {
    const eat = await openEat();
    await eat.setViewportSize({ width, height });
    await wearEatLayout(eat);
    await expect(door(eat)).toBeVisible();
    const [openBox, hideBox] = [await door(eat).boundingBox(), await putAway(eat).boundingBox()];
    if (openBox === null || hideBox === null) throw new Error('단추가 그려지지 않았습니다');
    for (const box of [openBox, hideBox]) {
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(await coveredWhileScrolling(eat, box)).toEqual([]);
    }
    // 여는 단추를 누르려다 숨기지 않게 ×는 24px보다 크고 떨어져 있다.
    expect(Math.min(hideBox.width, hideBox.height)).toBeGreaterThanOrEqual(24);
    expect(openBox.y - (hideBox.y + hideBox.height)).toBeGreaterThanOrEqual(8);
    for (const [name, top] of [['amount', 4208 - height * 0.4], ['end', 99_999]] as const) {
      await eat.locator('main').evaluate((main, scroll) => { main.scrollTop = scroll; }, top);
      await shoot(eat, testInfo, `door-${name}-${width}`);
    }
  });
}
