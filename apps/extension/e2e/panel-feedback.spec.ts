import { expect, test, type Page } from '@playwright/test';

import { fakeServerRequests, launchExtension, openPanelFor, type ExtensionBrowser } from './extension';

// 패널이 누른 일의 결과를 사실대로 알리는지(#1309)를 가짜 eaT·가짜 Server로만 본다. 진짜 eaT로는 시험하지 않는다.
// 설정(workers 1)이 순서대로 돌리므로 serial로 묶지 않는다 — 묶으면 첫 실패 뒤의 결함이 가려진다.

let browser: ExtensionBrowser;
let fakeEatOrigin: string;
let siteOrigin: string;

const HAEDEUL = { firm: '해들푸드', brno: '900-00-00016', bidNo: 'E261204-702470-0' };
const FAILED = '넣지 못했어요. eaT 금액 칸을 확인해 주세요';

test.beforeAll(async ({}, testInfo) => {
  fakeEatOrigin = String(testInfo.config.metadata.fakeEatOrigin);
  siteOrigin = String(testInfo.config.metadata.siteOrigin);
  browser = await launchExtension();
});

test.afterAll(async () => {
  await browser?.context.close();
});

test.beforeEach(async () => {
  const page = await browser.context.newPage();
  await page.request.get(`${siteOrigin}/__reset`);
  await page.goto(`${siteOrigin}/login`);
  await page.close();
});

test.afterEach(() => {
  expect(browser.outsideRequests).toEqual([]);
});

async function openPair(query: Record<string, string> = {}): Promise<{ eat: Page; panel: Page }> {
  const eat = await browser.context.newPage();
  await eat.goto(`${fakeEatOrigin}/eat/detail?${new URLSearchParams({ ...HAEDEUL, ...query }).toString()}`);
  const panel = await openPanelFor(browser, eat);
  await panel.setViewportSize({ width: 360, height: 768 });
  await expect(panel.getByTestId('panel-fill')).toBeEnabled();
  return { eat, panel };
}

/**
 * 패널에서 eaT 탭으로 가는 넣기 부탁의 답만 바꾼다. `refuse`는 페이지 쪽 거절, `lose`는 부탁이 닿지 못한 예외, `enter-then-lose`는
 * 실제로 넣은 뒤 답만 잃은 것, `enter-late`는 답을 잃은 뒤 늦게 들어간 것이다.
 */
type FillFault = 'refuse' | 'lose' | 'enter-then-lose' | 'enter-late';
async function breakFill(panel: Page, fault: FillFault): Promise<void> {
  await panel.evaluate((kind) => {
    const send = chrome.tabs.sendMessage.bind(chrome.tabs) as (tabId: number, message: unknown) => Promise<unknown>;
    const faulty = async (tabId: number, message: { type?: string }) => {
      if (message.type !== 'eatbid:fill-eat-amount') return send(tabId, message);
      if (kind === 'refuse') return { outcome: 'refused', reason: 'page' };
      if (kind === 'enter-then-lose') await send(tabId, message);
      if (kind === 'enter-late') setTimeout(() => void send(tabId, message), 1500);
      throw new Error('연결이 끊김');
    };
    Object.defineProperty(chrome.tabs, 'sendMessage', { value: faulty, configurable: true });
  }, fault);
}

async function fakeClipboard(panel: Page, works: boolean): Promise<void> {
  await panel.evaluate((ok) => {
    const writeText = async () => {
      if (!ok) throw new Error('권한 없음');
    };
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  }, works);
}

/** 넣기 단추와 바로 아래 확인표의 세로 자리다. 알림이 떠도 같아야 한다. */
async function places(panel: Page): Promise<unknown> {
  return panel.evaluate(() => ['[data-testid="panel-fill"]', '[data-testid="panel-copy"]', '[data-testid="panel-notice"]'].map((selector) => {
    const box = document.querySelector(selector)?.getBoundingClientRect();
    return box === undefined ? null : [selector, Math.round(box.top), Math.round(box.height), Math.round(box.left), Math.round(box.width)];
  }));
}

test('다른 탭이 로딩을 마쳐도 값 화면이 그대로고 서버에 다시 묻지 않으며 보고 있는 탭이 마치면 다시 묻는다', async () => {
  const other = await browser.context.newPage();
  const { eat, panel } = await openPair();
  const asked = (await fakeServerRequests(panel, siteOrigin)).length;

  // 앞 탭은 패널 그대로 두고 뒤에서 다른 사이트와 다른 eaT 공고를 연다.
  await other.goto(`${siteOrigin}/work`);
  await other.goto(`${fakeEatOrigin}/eat/detail?${new URLSearchParams({ ...HAEDEUL, bidNo: 'E261204-702471-0' }).toString()}`);
  await panel.waitForTimeout(1500);
  expect((await fakeServerRequests(panel, siteOrigin)).length).toBe(asked);
  await expect(panel.getByTestId('panel-percent')).toHaveText('88.463%');

  await eat.reload();
  await expect.poll(async () => (await fakeServerRequests(panel, siteOrigin)).length).toBeGreaterThan(asked);
  await panel.close();
  await eat.close();
  await other.close();
});

for (const fault of ['refuse', 'lose'] as const) {
  test(`넣기가 ${fault === 'refuse' ? '거절되면' : '닿지 못하면'} 다르게 넣음이 아니라 넣지 못했다고 보이고 다시 누르면 들어간다`, async () => {
    const { eat, panel } = await openPair();
    const before = await places(panel);
    await breakFill(panel, fault);
    await panel.getByTestId('panel-fill').click();
    await expect(panel.getByTestId('panel-fill-failed')).toHaveText(FAILED);
    await expect(panel.getByTestId('panel-compare')).toHaveCount(0);
    await expect(panel.getByTestId('panel-fill')).toHaveText('해들푸드 금액 칸에 넣기');
    await expect(eat.getByTestId('fake-amount')).toHaveValue('0');
    expect(await places(panel)).toEqual(before);

    await panel.reload();
    await panel.getByTestId('panel-fill').click();
    await expect(panel.getByTestId('panel-fill-tag')).toHaveText('eatbid 값과 같게 넣음');
    await panel.close();
    await eat.close();
  });
}

for (const fault of ['enter-then-lose', 'enter-late'] as const) {
  test(`답은 못 받았지만 ${fault === 'enter-late' ? '늦게라도 ' : ''}칸에 들어갔으면 칸을 다시 읽어 넣은 것으로 보인다`, async () => {
    const { eat, panel } = await openPair();
    await breakFill(panel, fault);
    await panel.getByTestId('panel-fill').click();
    if (fault === 'enter-late') await expect(panel.getByTestId('panel-fill-failed')).toBeVisible();
    await expect(panel.getByTestId('panel-fill-tag')).toHaveText('eatbid 값과 같게 넣음');
    await expect(panel.getByTestId('panel-fill-failed')).toHaveCount(0);
    await expect(eat.getByTestId('fake-amount')).toHaveValue('3,503,135');

    // 들어간 것을 본 뒤 사장님이 칸을 고치면 넣지 못한 것이 아니라 다르게 넣은 것이다.
    await eat.getByTestId('fake-amount').fill('3541000');
    await eat.getByTestId('fake-amount').press('0');
    await expect(panel.getByTestId('panel-fill-tag')).toHaveText('eatbid 값과 다르게 넣음');
    await expect(panel.getByTestId('panel-fill-failed')).toHaveCount(0);
    await panel.close();
    await eat.close();
  });
}

test('복사하면 단추가 복사됨으로 바뀌었다 돌아오고 실패하면 복사 실패로 남으며 화면은 밀리지 않는다', async () => {
  const { eat, panel } = await openPair();
  const copy = panel.getByTestId('panel-copy');
  const before = await places(panel);
  await fakeClipboard(panel, true);
  await copy.click();
  await expect(copy).toHaveText('복사됨');
  expect(await places(panel)).toEqual(before);
  await expect(copy).toHaveText('복사');

  await fakeClipboard(panel, false);
  await copy.click();
  await expect(copy).toHaveText('복사 실패');
  expect(await places(panel)).toEqual(before);
  await panel.waitForTimeout(2500);
  await expect(copy).toHaveText('복사 실패');
  await panel.close();
  await eat.close();
});

test('키보드로 넣거나 복사한 뒤 초점이 누른 단추에 남고 넣은 결과가 단추 설명으로 이어진다', async () => {
  const { eat, panel } = await openPair();
  const fill = panel.getByTestId('panel-fill');
  await fill.focus();
  await panel.keyboard.press('Enter');
  await expect(panel.getByTestId('panel-fill-tag')).toHaveText('eatbid 값과 같게 넣음');
  await expect(fill).toBeFocused();
  await expect(fill).toHaveAccessibleDescription('eatbid 값과 같게 넣음');

  const copy = panel.getByTestId('panel-copy');
  await fakeClipboard(panel, true);
  await panel.keyboard.press('Tab');
  await expect(copy).toBeFocused();
  await panel.keyboard.press('Enter');
  await expect(copy).toHaveText('복사됨');
  await expect(copy).toBeFocused();
  await panel.close();
  await eat.close();
});

test('넣은 결과가 같거나 달라도 단추와 확인표가 제자리에 있다', async () => {
  const { eat, panel } = await openPair();
  const before = await places(panel);
  await panel.getByTestId('panel-fill').click();
  await expect(panel.getByTestId('panel-fill-tag')).toHaveText('eatbid 값과 같게 넣음');
  expect(await places(panel)).toEqual(before);
  await eat.getByTestId('fake-amount').fill('3541000');
  await eat.getByTestId('fake-amount').press('0');
  await expect(panel.getByTestId('panel-fill-tag')).toHaveText('eatbid 값과 다르게 넣음');
  expect(await places(panel)).toEqual(before);
  await panel.close();
  await eat.close();
});

test('모으는 사이에 넣기가 들어가도 다 모은 뒤 칸을 다시 읽어 넣은 것으로 보인다', async () => {
  const { eat, panel } = await openPair();
  await panel.evaluate(() => {
    const later = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    const toTab = chrome.tabs.sendMessage.bind(chrome.tabs) as (tabId: number, message: unknown) => Promise<unknown>;
    const toBackground = chrome.runtime.sendMessage.bind(chrome.runtime) as (message: unknown) => Promise<unknown>;
    // 넣기는 0.4초 뒤에 들어가고, 그사이 시작한 모으기는 세션을 1.5초 기다린다. 모으기가 읽은 칸은 넣기 전의 0원이다.
    const slowFill = async (tabId: number, message: { type?: string }) => {
      if (message.type === 'eatbid:fill-eat-amount') await later(400);
      return toTab(tabId, message);
    };
    const slowSession = async (message: { type?: string }) => {
      if (message.type === 'eatbid:session') await later(1500);
      return toBackground(message);
    };
    Object.defineProperty(chrome.tabs, 'sendMessage', { value: slowFill, configurable: true });
    Object.defineProperty(chrome.runtime, 'sendMessage', { value: slowSession, configurable: true });
  });
  await panel.getByTestId('panel-fill').click();
  await panel.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(panel.getByTestId('panel-body')).toHaveAttribute('data-state', 'checking');
  await expect(panel.getByTestId('panel-fill-tag')).toHaveText('eatbid 값과 같게 넣음');
  await expect(eat.getByTestId('fake-amount')).toHaveValue('3,503,135');
  await panel.close();
  await eat.close();
});

test('다른 공고로 옮기면 앞 공고의 넣기에 있던 초점을 새 공고의 넣기로 옮기지 않는다', async () => {
  const { eat, panel } = await openPair();
  await panel.getByTestId('panel-fill').focus();
  await eat.goto(`${fakeEatOrigin}/eat/detail?${new URLSearchParams({ ...HAEDEUL, bidNo: 'E261204-702472-0' }).toString()}`);
  await expect(panel.getByTestId('panel-notice')).toContainText('702472');
  await expect(panel.getByTestId('panel-fill')).toBeEnabled();
  await panel.waitForTimeout(500);
  await expect(panel.locator('[data-testid="panel-fill"]:focus, [data-testid="panel-copy"]:focus')).toHaveCount(0);
  await panel.close();
  await eat.close();
});

test('같은 공고라도 사업장이 바뀌면 앞 사업장의 넣은 결과와 넣기 초점을 새 사업장에 붙이지 않는다', async () => {
  const { eat, panel } = await openPair();
  await panel.getByTestId('panel-fill').focus();
  await panel.keyboard.press('Enter');
  await expect(panel.getByTestId('panel-fill-tag')).toHaveText('eatbid 값과 같게 넣음');
  await eat.goto(`${fakeEatOrigin}/eat/detail?${new URLSearchParams({ ...HAEDEUL, firm: '(주)여우비축산', brno: '900-00-00035' }).toString()}`);
  await expect(panel.getByTestId('panel-fill')).toHaveText('(주)여우비축산 금액 칸에 넣기');
  await expect(panel.getByTestId('panel-compare')).toHaveCount(0);
  await expect(panel.getByTestId('panel-fill')).not.toBeFocused();
  await panel.close();
  await eat.close();
});

test('로그인 표지에서 창으로 돌아와도 로그인 단추를 새로 그리지 않고 로그인했으면 값을 보인다', async () => {
  const { eat, panel } = await openPair();
  // 크롬 창 신호는 시험에서 울릴 수 없어 패널이 붙인 귀를 받아 두었다가 직접 부른다.
  await panel.addInitScript(() => {
    const ears: ((windowId: number) => void)[] = [];
    Object.assign(globalThis, { windowEars: ears });
    chrome.windows.onFocusChanged.addListener = ((ear: (windowId: number) => void) => void ears.push(ear)) as never;
  });
  const comeBack = () => panel.evaluate(async () => {
    const { id } = await chrome.windows.getCurrent();
    const { windowEars } = globalThis as unknown as { windowEars: ((windowId: number) => void)[] };
    for (const ear of windowEars) ear(id ?? -1);
    return windowEars.length;
  });
  await panel.request.get(`${siteOrigin}/__reset`);
  await browser.context.clearCookies();
  await panel.reload();
  const signIn = panel.getByTestId('panel-sign-in');
  await expect(signIn).toBeVisible();
  await signIn.evaluate((node) => { node.dataset.same = 'yes'; });
  const asked = (await fakeServerRequests(panel, siteOrigin)).length;
  expect(await comeBack()).toBe(1);
  await expect.poll(async () => (await fakeServerRequests(panel, siteOrigin)).length).toBeGreaterThan(asked);
  await panel.waitForTimeout(500);
  await expect(signIn).toHaveAttribute('data-same', 'yes');

  const site = await browser.context.newPage();
  await site.goto(`${siteOrigin}/login`);
  await comeBack();
  await expect(panel.getByTestId('panel-percent')).toHaveText('88.463%');
  await site.close();
  await panel.close();
  await eat.close();
});

test('복사 뒤 다른 단추로 옮긴 초점은 복사됨이 돌아올 때도 그 단추에 남는다', async () => {
  const { eat, panel } = await openPair();
  await fakeClipboard(panel, true);
  await panel.getByTestId('panel-copy').click();
  await expect(panel.getByTestId('panel-copy')).toHaveText('복사됨');
  await panel.getByTestId('panel-sign-out').focus();
  await expect(panel.getByTestId('panel-copy')).toHaveText('복사');
  await expect(panel.getByTestId('panel-sign-out')).toBeFocused();
  await panel.close();
  await eat.close();
});
