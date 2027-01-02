import { expect, test, type Page } from '@playwright/test';

import { fakeServerRequests, launchExtension, openPanelFor, type ExtensionBrowser } from './extension';

// 금액 넣기·복사(ADR 0077 다섯 조건)를 가짜 eaT·가짜 Server로만 본다. 진짜 eaT로는 시험하지 않는다(#271).
test.describe.configure({ mode: 'serial' });

let browser: ExtensionBrowser;
let fakeEatOrigin: string;
let siteOrigin: string;

const HAEDEUL = { firm: '해들푸드', brno: '900-00-00016', bidNo: 'E261204-702470-0' };
const SAME = 'eaT 금액 칸 3,503,135원, 추천과 같아요';
const VALUE_PATH = /\/bid-value$/u;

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
  // 사이트 로그인 흉내다. 가짜 Server가 세션 쿠키를 심는다.
  await page.goto(`${siteOrigin}/login`);
  await page.close();
});

test.afterEach(() => {
  expect(browser.outsideRequests).toEqual([]);
});

async function openEat(query: Record<string, string>): Promise<Page> {
  const page = await browser.context.newPage();
  await page.goto(`${fakeEatOrigin}/eat/detail?${new URLSearchParams(query).toString()}`);
  return page;
}

/** 금액 칸과 투찰률 표시를 뺀 eaT 화면의 모든 입력·단추 상태다. 넣기 전후로 같아야 한다(조건 2). */
async function otherControls(page: Page): Promise<unknown> {
  return page.evaluate(() => {
    const skip = new Set(['fake-amount', 'fake-bid-rate']);
    return [...document.querySelectorAll('input, button, select, textarea')]
      .filter((node) => !skip.has((node as HTMLElement).dataset.testid ?? ''))
      .map((node) => ({
        id: (node as HTMLElement).dataset.testid ?? node.id,
        value: (node as HTMLInputElement).value,
        checked: (node as HTMLInputElement).checked,
        disabled: (node as HTMLButtonElement).disabled,
        hidden: (node as HTMLElement).closest('[hidden]') !== null,
      }));
  });
}

test('화면을 열기만 해서는 칸이 그대로고 금액 넣기를 누르면 금액 칸 하나만 바뀌고 다시 읽은 값이 맞다고 보인다', async () => {
  const eat = await openEat(HAEDEUL);
  const panel = await openPanelFor(browser, eat);
  await expect(panel.getByTestId('panel-percent')).toHaveText('88.463%');
  await expect(panel.getByTestId('panel-fill')).toBeEnabled();
  await expect(panel.getByTestId('panel-fill')).toHaveText('해들푸드 금액 칸에 넣기');
  await expect(eat.getByTestId('fake-amount')).toHaveValue('0');
  const before = await otherControls(eat);

  await panel.getByTestId('panel-fill').click();

  await expect(panel.getByTestId('panel-compare')).toHaveAttribute('data-result', 'filled');
  // 같게 들어갔으면 넣기 단추 자리에 확인이 선다. 더 누를 것이 없다.
  await expect(panel.getByTestId('panel-fill')).toHaveAccessibleName(SAME);
  await expect(panel.getByTestId('panel-fill')).toHaveAttribute('aria-disabled', 'true');
  await expect(eat.getByTestId('fake-amount')).toHaveValue('3,503,135');
  // eaT가 칸 옆에 보이는 %가 패널의 %와 같다. 사장님은 이 %로 맞춘다.
  await expect(eat.getByTestId('fake-bid-rate')).toHaveText('(연습 투찰률 : 88.463%)');
  expect(await otherControls(eat)).toEqual(before);
  expect(await eat.evaluate(() => (window as unknown as { fakeEatBidButtonPresses: number }).fakeEatBidButtonPresses)).toBe(0);
  await panel.close();
  await eat.close();
});

test('소수 넷째 자리 %도 패널과 eaT 칸 옆 표시가 같은 88.463로 보인다', async () => {
  const eat = await openEat({ ...HAEDEUL, bidNo: 'E261204-702472-0' });
  const panel = await openPanelFor(browser, eat);
  await expect(panel.getByTestId('panel-percent')).toHaveText('88.463%');
  await expect(panel.getByTestId('panel-won')).toHaveText('3,503,155원');
  await panel.getByTestId('panel-fill').click();
  await expect(panel.getByTestId('panel-fill')).toContainText('추천과 같아요');
  await expect(eat.getByTestId('fake-bid-rate')).toHaveText('(연습 투찰률 : 88.463%)');
  await panel.close();
  await eat.close();
});

test('넣을 수 없는 화면에서는 넣기 단추가 없고 복사만 남는다', async () => {
  const cases: Record<string, string>[] = [
    // 마감 공고: eaT가 넣을 수 없다고 판정했지만 금액 칸은 켜져 있다.
    { able: 'N', reason: '연습: 마감된 공고' },
    // 전체공고현황에서 연 상세: 금액 칸이 없다.
    { screen: 'view' },
    // 칸을 못 찾는 변형.
    { field: 'none' },
    // 단가계약: 넣을 칸이 단가 칸이다. 이 조각은 총액 칸만 넣는다.
    { contract: 'unit' },
    // eaT 기초가격이 우리 기초금액과 다르다.
    { base: '3970000' },
  ];
  for (const variant of cases) {
    const eat = await openEat({ ...HAEDEUL, ...variant });
    const panel = await openPanelFor(browser, eat);
    await expect(panel.getByTestId('panel-won'), JSON.stringify(variant)).toHaveText('3,503,135원');
    await expect(panel.getByTestId('panel-fill'), JSON.stringify(variant)).toHaveCount(0);
    await expect(panel.getByTestId('panel-copy'), JSON.stringify(variant)).toBeEnabled();
    await panel.close();
    await eat.close();
  }
});

test('eaT가 합성 키를 받지 않아 투찰률이 안 바뀌면 들어갔다고 하지 않고 다르다고 보인다', async () => {
  const eat = await openEat({ ...HAEDEUL, synthetic: 'ignore' });
  const panel = await openPanelFor(browser, eat);
  await panel.getByTestId('panel-fill').click();
  await expect(panel.getByTestId('panel-compare')).toHaveAttribute('data-result', 'differs');
  await expect(panel.getByTestId('panel-compare')).toContainText('eaT 화면 표시가 달라요. 칸을 확인해 주세요');
  await expect(eat.getByTestId('fake-bid-rate')).toHaveText('');
  await panel.close();
  await eat.close();
});

test('넣은 뒤 사용자가 칸에 다른 금액을 치면 패널이 그 금액으로 다르다고 보이고 값을 다시 묻지 않는다', async () => {
  const eat = await openEat(HAEDEUL);
  const panel = await openPanelFor(browser, eat);
  await panel.getByTestId('panel-fill').click();
  await expect(panel.getByTestId('panel-fill')).toContainText('추천과 같아요');
  const valueRequests = async () => (await fakeServerRequests(panel, siteOrigin)).filter((request) => VALUE_PATH.test(request.path)).length;
  const asked = await valueRequests();

  await eat.getByTestId('fake-amount').fill('3541000');
  await eat.getByTestId('fake-amount').press('0');
  await expect(panel.getByTestId('panel-field')).toHaveText('35,410,000원');
  await expect(panel.getByTestId('panel-compare')).toContainText('31,906,865원 높아요');

  // 0을 두 번 더 친 금액도 좁은 폭에서 잘리지 않는다.
  await panel.setViewportSize({ width: 360, height: 593 });
  await eat.getByTestId('fake-amount').press('0');
  await expect(panel.getByTestId('panel-compare')).toContainText('350,596,865원 높아요');
  expect(await panel.getByTestId('panel-compare').evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
  // 다르면 추천으로 되돌릴 수 있게 넣기 단추가 다시 선다.
  await expect(panel.getByTestId('panel-fill')).toHaveText('해들푸드 금액 칸에 넣기');
  await expect(panel.getByTestId('panel-fill')).not.toHaveAttribute('aria-disabled');
  expect(await valueRequests()).toBe(asked);
  await panel.close();
  await eat.close();
});

test('넣은 뒤 확인 글의 금액은 폭 360에서 10자리까지 잘리지 않고 단추 높이가 같다', async () => {
  const eat = await openEat(HAEDEUL);
  const panel = await openPanelFor(browser, eat);
  await panel.setViewportSize({ width: 360, height: 593 });
  await panel.getByTestId('panel-fill').click();
  await expect(panel.getByTestId('panel-fill')).toContainText('추천과 같아요');
  await panel.evaluate(() => document.fonts.ready);

  for (const amount of ['19,039,733원', '1,903,973,300원']) {
    await panel.getByTestId('panel-field').evaluate((node, text) => { node.textContent = text; }, amount);
    const cut = await panel.getByTestId('panel-fill').evaluate((button) => [...button.querySelectorAll('*')]
      .filter((node) => node instanceof HTMLElement && node.scrollWidth > node.clientWidth)
      .map((node) => node.textContent));
    expect(cut, amount).toEqual([]);
    expect((await panel.getByTestId('panel-fill').boundingBox())?.height, amount).toBe(48);
  }
  await panel.close();
  await eat.close();
});

test('복사는 쉼표 없는 원 금액을 클립보드에 넣고 eaT 칸은 건드리지 않는다', async () => {
  const eat = await openEat(HAEDEUL);
  const panel = await openPanelFor(browser, eat);
  await expect(panel.getByTestId('panel-copy')).toBeEnabled();
  // 시험 브라우저의 클립보드 권한 대신 쓰기 호출을 기록한다.
  await panel.evaluate(() => {
    const copied: string[] = [];
    Object.defineProperty(window, 'copied', { value: copied });
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => void copied.push(text) } });
  });
  await panel.getByTestId('panel-copy').click();
  await expect.poll(() => panel.evaluate(() => (window as unknown as { copied: string[] }).copied)).toEqual(['3503135']);
  await expect(eat.getByTestId('fake-amount')).toHaveValue('0');
  await panel.close();
  await eat.close();
});
