import { expect, test, type Page } from '@playwright/test';

import { fakeServerRequests, launchExtension, openPanelFor, type ExtensionBrowser } from './extension';

// 이 학교 지난 낙찰 칸과 마감·개찰된 공고의 맨 위 판(#1390)을 가짜 eaT·가짜 Server로만 본다. 진짜 eaT로는 시험하지 않는다.

let browser: ExtensionBrowser;
let fakeEatOrigin: string;
let siteOrigin: string;

const HAEDEUL = { firm: '해들푸드', brno: '900-00-00016', bidNo: 'E261204-702470-0' };
const PANEL_NOTICE = /\/panel-notice$/u;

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

async function openPair(query: Record<string, string> = {}, height = 640): Promise<{ eat: Page; panel: Page }> {
  const eat = await browser.context.newPage();
  await eat.goto(`${fakeEatOrigin}/eat/detail?${new URLSearchParams({ ...HAEDEUL, ...query }).toString()}`);
  const panel = await openPanelFor(browser, eat);
  await panel.setViewportSize({ width: 360, height });
  return { eat, panel };
}

const scrollTop = async (panel: Page): Promise<number> => panel.evaluate(() => document.scrollingElement?.scrollTop ?? 0);

test('접힌 칸에 가장 최근 낙찰이 보이고 누르면 앞선 네 건까지 화면 안으로 내려오며 다시 누르면 제자리로 돌아간다', async () => {
  const { eat, panel } = await openPair();
  const tile = panel.getByTestId('panel-past');
  await expect(tile).toHaveText('이 학교 지난 낙찰88.912%11-20 라마식품');
  await expect(panel.getByTestId('panel-past-row')).toHaveCount(0);
  const before = await scrollTop(panel);

  await tile.click();
  const rows = panel.getByTestId('panel-past-row');
  await expect(rows).toHaveCount(4);
  await expect(rows.first()).toHaveText('10-22마바식품89.104%');
  // 지난해 낙찰은 연도까지 쓴다.
  await expect(rows.last()).toHaveText('2025-12-18마바식품88.780%');
  await expect(rows.last()).toBeInViewport({ ratio: 1 });
  await expect(tile).toBeFocused();

  await tile.click();
  await expect(rows).toHaveCount(0);
  expect(await scrollTop(panel)).toBe(before);
  await panel.close();
  await eat.close();
});

test('모델 칸을 펼친 채 지난 낙찰을 누르면 하나만 펼쳐지고 누른 칸이 밀리지 않는다', async () => {
  const { eat, panel } = await openPair({}, 760);
  await expect(panel.getByTestId('panel-past')).toContainText('88.912%');
  await panel.getByTestId('panel-models').click();
  await expect(panel.getByTestId('panel-model-line')).toHaveCount(3);
  await panel.waitForTimeout(600);
  const top = async () => Math.round((await panel.getByTestId('panel-past').boundingBox())?.y ?? -1);
  const before = await top();
  await panel.getByTestId('panel-past').click();
  await expect(panel.getByTestId('panel-model-line')).toHaveCount(0);
  await expect(panel.getByTestId('panel-past-row')).toHaveCount(4);
  await panel.waitForTimeout(600);
  expect(await top()).toBe(before);
  await panel.close();
  await eat.close();
});

test('값이 없는 하한 88% 공고도 같은 하한율의 지난 낙찰을 보이고 90% 공고의 값은 섞이지 않는다', async () => {
  const { eat, panel } = await openPair({ bidNo: 'E261204-702473-0' });
  await expect(panel.getByTestId('panel-message')).toHaveText('이 공고는 값을 드리지 않아요');
  await expect(panel.getByTestId('panel-past-slot')).toContainText('87.214%');
  await expect(panel.locator('body')).not.toContainText('88.912');
  await panel.close();
  await eat.close();

  const none = await openPair({ bidNo: 'E261204-702474-0' });
  await expect(none.panel.getByTestId('panel-past-slot')).toContainText('하한율 88% 공고의 낙찰 기록이 없어요');
  await none.panel.close();
  await none.eat.close();
});

test('값이 있는 공고에 지난 낙찰이 없으면 하한율을 밝혀 그 하한율의 기록만 없다고 말한다', async () => {
  const { eat, panel } = await openPair({ bidNo: 'E261204-702475-0' });
  const past = panel.getByTestId('panel-past');
  await expect(past).toHaveText('이 학교 지난 낙찰하한율 90% 기록 없음');
  const line = past.locator('.cap');
  // 좁은 칸에서도 한 줄에 다 들어간다.
  expect(await line.evaluate((node) => ({ rows: node.getClientRects().length, cut: node.scrollWidth > node.clientWidth }))).toEqual({ rows: 1, cut: false });
  await panel.close();
  await eat.close();
});

test('마감된 공고는 계산하지 못한 값이어도 아직 계산 전이라고 말하지 않는다', async () => {
  const { eat, panel } = await openPair({ bidNo: 'E261204-702483-0' });
  await expect(panel.getByTestId('panel-message')).toHaveText('이 공고는 값을 드리지 않아요');
  await expect(panel.locator('body')).not.toContainText('아직 계산 전이에요');
  await panel.close();
  await eat.close();
});

test('마감되고 명단이 안 나온 공고는 내 값과 eatbid 값의 차이를 보이고 넣기 단추가 없다', async () => {
  const { eat, panel } = await openPair({ bidNo: 'E261204-702480-0' });
  await expect(panel.getByTestId('panel-tag')).toHaveText('명단 나오기 전');
  await expect(panel.getByTestId('panel-big')).toHaveText('89.419%');
  await expect(panel.getByTestId('panel-versus')).toHaveText('eatbid 값 88.463%내 값이 0.956%p, 37,865원 높아요');
  await expect(panel.getByTestId('panel-fill')).toHaveCount(0);
  await expect(panel.getByTestId('panel-copy')).toHaveCount(0);
  await panel.close();
  await eat.close();
});

test('개찰된 공고는 내 등수와 낙찰 업체와의 차이, eatbid 추천의 판정을 보인다', async () => {
  const { eat, panel } = await openPair({ bidNo: 'E261204-702490-0' });
  await expect(panel.getByTestId('panel-big')).toHaveText('6등');
  await expect(panel.getByTestId('panel-caption')).toHaveText('라마식품보다 0.800%p 높았어요');
  await expect(panel.getByTestId('panel-verdict')).toHaveText('eatbid 추천이었다면 낙찰');
  await expect(panel.getByTestId('panel-notice-bidders')).toHaveText('27곳, 하한미달 4곳');
  await expect(panel.getByTestId('panel-fill')).toHaveCount(0);

  await eat.goto(`${fakeEatOrigin}/eat/detail?${new URLSearchParams({ ...HAEDEUL, bidNo: 'E261204-702492-0' }).toString()}`);
  await expect(panel.getByTestId('panel-verdict')).toHaveText('eatbid 추천이었다면 하한미달');
  await panel.close();
  await eat.close();
});

test('공고 기록 주소가 없는 옛 서버여도 값과 넣기는 그대로이고 지난 낙찰 칸만 빠진다', async () => {
  const control = await browser.context.newPage();
  await control.request.get(`${siteOrigin}/__old?on=1`);
  const { eat, panel } = await openPair();
  await expect(panel.getByTestId('panel-percent')).toHaveText('88.463%');
  await expect(panel.getByTestId('panel-fill')).toBeEnabled();
  await expect(panel.getByTestId('panel-past')).toHaveCount(0);
  await expect(panel.locator('body')).not.toContainText('기록 없음');
  await panel.close();
  await eat.close();
  await control.close();
});

test('이용권이 없으면 공고 기록을 묻지 않고 지난 낙찰도 보이지 않는다', async () => {
  const { eat, panel } = await openPair({ firm: '(주)여우비축산', brno: '900-00-00035', bidNo: 'E261204-702471-0' });
  await expect(panel.getByTestId('panel-message')).toHaveText('이용권 없음');
  await expect(panel.locator('body')).not.toContainText('지난 낙찰');
  expect((await fakeServerRequests(panel, siteOrigin)).filter(({ path }) => PANEL_NOTICE.test(path))).toEqual([]);
  await panel.close();
  await eat.close();
});

test('다시 시도로 값이 오면 초점은 판의 제목으로 가고 누르고 있던 Enter가 금액을 넣지 않는다', async () => {
  const { eat, panel } = await openPair({ bidNo: 'E261204-702499-0' });
  const retry = panel.getByTestId('panel-retry');
  await expect(retry).toBeVisible();
  await panel.request.get(`${siteOrigin}/__heal?on=1`);
  await retry.focus();
  // 같은 키를 거듭 내리면 브라우저는 누르고 있는 키의 되풀이로 본다.
  await panel.keyboard.down('Enter');
  await expect(panel.getByTestId('panel-percent')).toHaveText('88.463%');
  await panel.keyboard.down('Enter');
  await panel.keyboard.down('Enter');
  await panel.keyboard.up('Enter');
  await expect(panel.locator('.hero h2')).toBeFocused();
  await expect(eat.getByTestId('fake-amount')).toHaveValue('0');
  await panel.close();
  await eat.close();
});

test('다시 시도 뒤 값이 없는 공고의 기록이 늦게 와 판이 갈려도 초점은 새 제목에 남는다', async () => {
  const { eat, panel } = await openPair({ bidNo: 'E261204-702498-0' });
  const retry = panel.getByTestId('panel-retry');
  await expect(retry).toBeVisible();
  await panel.request.get(`${siteOrigin}/__heal?on=1`);
  await retry.focus();
  await panel.keyboard.press('Enter');
  await expect(panel.locator('.hero')).toContainText('라마식품');
  await expect(panel.locator('.hero h2')).toBeFocused();
  await panel.close();
  await eat.close();
});

for (const bidNo of ['E261204-702487-0', 'E261204-702488-0']) {
  test(`긴 상호 둘이 선의 양 끝에 서도 폭 360에서 이름표가 겹치지 않는다: ${bidNo}`, async () => {
    const { eat, panel } = await openPair({ bidNo });
    await expect(panel.getByTestId('panel-track')).toBeVisible();
    const boxes = await panel.locator('.dn .lb').evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect()).map(({ left, right }) => ({ left, right })).sort((a, b) => a.left - b.left));
    expect(boxes).toHaveLength(2);
    expect(boxes[1]!.left - boxes[0]!.right).toBeGreaterThanOrEqual(2);
    await panel.close();
    await eat.close();
  });
}

test('검정 주 단추의 초점 테두리는 판의 글자색이라 밝은 판에서도 보인다', async () => {
  const { eat, panel } = await openPair();
  await panel.getByTestId('panel-copy').focus();
  await panel.keyboard.press('Shift+Tab');
  const fill = panel.getByTestId('panel-fill');
  await expect(fill).toBeFocused();
  expect(await fill.evaluate((node) => getComputedStyle(node).outlineColor)).toBe(await panel.locator('.hero').evaluate((node) => getComputedStyle(node).color));
  await panel.close();
  await eat.close();
});
