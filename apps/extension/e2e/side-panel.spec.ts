import { expect, test, type BrowserContext, type Worker } from '@playwright/test';

import { launchExtension, type ExtensionBrowser } from './extension';

let browser: ExtensionBrowser;
let context: BrowserContext;
let serviceWorker: Worker;

test.beforeAll(async () => {
  browser = await launchExtension();
  ({ context, serviceWorker } = browser);
});

test.afterAll(async () => {
  await context?.close();
});

test.afterEach(() => {
  // 시험 중 localhost 밖으로 나간 요청은 하나도 없어야 한다. 진짜 eaT(ns.eat.co.kr)로는 시험하지 않는다.
  expect(browser.outsideRequests).toEqual([]);
});

test('가짜 eaT 공고 화면에서 확장 단추가 사이드 패널을 열고 탭 없이 연 패널은 공고 상세를 열라는 말을 보인다', async ({}, testInfo) => {
  const fakeEatOrigin = String(testInfo.config.metadata.fakeEatOrigin);
  const extensionId = new URL(serviceWorker.url()).host;

  const eatPage = await context.newPage();
  await eatPage.goto(`${fakeEatOrigin}/eat/detail`);
  await expect(eatPage.getByTestId('fake-bid-number')).toHaveValue('E000000-000001-0');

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
  // 탭 없이 연 패널은 eaT 화면을 읽지 못한다. 로그인 칩이 아니라 eaT 공고가 아니라고만 한다(#281 지적 ㉑).
  await expect(panel.getByTestId('panel-message')).toHaveText('eaT 공고 상세를 열어 주세요');
  // 표지에 이은 도움말 글이 있으면 제목 아래에 도움말 단추가 선다(#1065, 공개 도움말 #706 운영 뒤).
  await expect(panel.getByTestId('panel-help')).toBeVisible();
  await panel.close();

  // 뼈대는 eaT 화면을 건드리지 않는다. 금액 칸은 처음 값 0 그대로이고 입찰 단추는 한 번도 눌리지 않았다(ADR 0077).
  await expect(eatPage.getByTestId('fake-amount')).toHaveValue('0');
  expect(await eatPage.evaluate(() => (window as unknown as { fakeEatBidButtonPresses: number }).fakeEatBidButtonPresses)).toBe(0);
});

test('연습 화면은 확장 안의 가짜 eaT를 인터넷 없이 연다', async () => {
  // 패널의 연습 화면 단추는 값 화면에서 뺐다(#281 지적 ⑬). 확장 단추 메뉴(아래 시험)로 여는 같은 주소다.
  const extensionId = new URL(serviceWorker.url()).host;
  const practice = await context.newPage();
  await practice.goto(`chrome-extension://${extensionId}/practice.html`);
  await expect(practice.getByTestId('practice-banner')).toHaveText('연습 화면');
  await expect(practice.getByTestId('fake-bid-number')).toHaveValue('E000000-000001-0');
  await expect(practice.getByLabel('입찰금액(원)')).toHaveValue('0');
  // 로그인과 창 여닫기 단추는 `/eat/start`에서만 보인다. 사용자가 여는 연습 화면에는 없다.
  await expect(practice.getByTestId('fake-controls')).toBeHidden();
  expect(await practice.evaluate(() => (window as unknown as { fakeEatBidButtonPresses: number }).fakeEatBidButtonPresses)).toBe(0);
  await practice.close();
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
