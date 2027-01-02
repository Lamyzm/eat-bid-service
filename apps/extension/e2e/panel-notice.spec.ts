import { expect, test, type Locator, type Page } from '@playwright/test';

import { businessNumber } from './fake-accounts.mjs';
import { fakeServerRequests, launchExtension, openPanelFor, type ExtensionBrowser } from './extension';

// 공고 화면의 머리·판·칸 셋과, 마감·개찰된 공고의 판(PDR-0047)을 가짜 eaT·가짜 Server로만 본다. 진짜 eaT로는 시험하지 않는다.

let browser: ExtensionBrowser;
let fakeEatOrigin: string;
let siteOrigin: string;

const HAEDEUL = { firm: '해들푸드', brno: '900-00-00016', bidNo: 'E261204-702470-0' };
const PANEL_NOTICE = /\/panel-notice$/u;
const PANEL_TODAY = /\/panel-today$/u;
/** 확정 시안의 사업장 10곳 계정에서 아직 넣지 않은 사업장이다. */
const BARO = { firm: '바로유통', brno: businessNumber(10), bidNo: 'E261231-000001-0', base: '5680000' };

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

const control = (route: string) => browser.context.request.get(`${siteOrigin}${route}`);

async function openPair(query: Record<string, string> = {}, size = { width: 360, height: 593 }): Promise<{ eat: Page; panel: Page; close(): Promise<void> }> {
  const eat = await browser.context.newPage();
  await eat.goto(`${fakeEatOrigin}/eat/detail?${new URLSearchParams({ ...HAEDEUL, ...query }).toString()}`);
  const panel = await openPanelFor(browser, eat);
  await panel.setViewportSize(size);
  return { eat, panel, close: async () => void (await Promise.all([panel.close(), eat.close()])) };
}

/** 사업장이 `count`곳인 계정으로 연다. */
async function openAccount(count: number, query: Record<string, string> = BARO, size?: { width: number; height: number }) {
  await control(`/__firms?count=${count}`);
  return openPair(query, size);
}

const box = async (panel: Page, testId: string) => {
  const found = await panel.getByTestId(testId).boundingBox();
  return found === null ? null : { x: Math.round(found.x), y: Math.round(found.y), width: Math.round(found.width), height: Math.round(found.height) };
};
const scrolls = (panel: Page) => panel.evaluate(() => {
  const root = document.scrollingElement ?? document.documentElement;
  return root.scrollHeight > root.clientHeight || root.scrollWidth > root.clientWidth;
});

for (const { size, expandable } of [
  { size: { width: 360, height: 593 }, expandable: ['firms', 'past', 'year'] },
  // 창이 높으면 지난 낙찰과 최근 1년은 처음부터 다 보여 펼치는 단추가 사업장 칸에만 있다.
  { size: { width: 480, height: 905 }, expandable: ['firms'] },
]) {
  test(`칸을 펼치고 닫아도 넣기 단추가 같은 자리에 있고 화면이 넘치지 않는다: 폭 ${size.width}`, async () => {
    const { panel, close } = await openAccount(10, BARO, size);
    await expect(panel.getByTestId('panel-past-summary')).toBeVisible();
    const before = [await box(panel, 'panel-fill'), await box(panel, 'panel-copy')];
    expect(await scrolls(panel)).toBe(false);
    await expect(panel.locator('.plus:visible')).toHaveCount(expandable.length);
    for (const id of expandable) {
      await panel.getByTestId(`panel-open-${id}`).click();
      // 펼친 칸 하나가 아래 자리를 다 쓴다.
      await expect(panel.locator('[data-testid="panel-firms"], [data-testid="panel-past"], [data-testid="panel-year"]')).toHaveCount(1);
      await expect(panel.getByTestId('panel-close')).toBeFocused();
      expect([await box(panel, 'panel-fill'), await box(panel, 'panel-copy')]).toEqual(before);
      expect(await scrolls(panel)).toBe(false);
      await panel.keyboard.press('Escape');
      await expect(panel.getByTestId(`panel-open-${id}`)).toBeFocused();
      expect([await box(panel, 'panel-fill'), await box(panel, 'panel-copy')]).toEqual(before);
    }
    await close();
  });
}

test('빌드한 확장이 Pretendard와 고정폭 숫자로 그린다', async () => {
  const { panel, close } = await openAccount(10);
  await expect(panel.getByTestId('panel-percent')).toHaveText('89.804%');
  // 크롬이 확장 화면에 넣는 글꼴과 CSS 압축기의 선언 순서 때문에, 소스가 맞아도 빌드 결과에서만 틀어진다.
  const drawn = await panel.getByTestId('panel-percent').evaluate((node) => {
    const { fontFamily, fontVariantNumeric } = getComputedStyle(node);
    return { family: fontFamily.split(',')[0]?.replaceAll('"', ''), digits: fontVariantNumeric };
  });
  expect(drawn).toEqual({ family: 'Pretendard Variable', digits: 'tabular-nums' });
  await close();
});

test('넣음 9곳을 펼치면 사업장마다 넣음과 로그인 중을 보이고 다른 사업장의 금액은 없다', async () => {
  const { panel, close } = await openAccount(10);
  await expect(panel.getByTestId('panel-firms')).toContainText('넣음 9곳');
  await panel.getByTestId('panel-open-firms').click();
  await expect(panel.getByTestId('panel-firms')).toContainText('사업장 10곳, 넣음 9곳');
  const lines = panel.getByTestId('panel-firm-list').locator('li');
  await expect(lines).toHaveCount(10);
  await expect(lines.first()).toHaveText('가나푸드넣음');
  await expect(lines.last()).toHaveText('바로유통로그인 중');
  await expect(panel.getByTestId('panel-firms')).not.toContainText(/원|%/u);
  await close();
});

test('사업장이 하나면 넣은 사업장 칸이 없고 셋이면 넣은 사업장의 이름을 바로 보인다', async () => {
  const one = await openAccount(1, { ...BARO, firm: '소담푸드', brno: businessNumber(1) });
  await expect(one.panel.getByTestId('panel-year-mine')).toHaveText('28건');
  await expect(one.panel.getByTestId('panel-firms')).toHaveCount(0);
  await one.close();

  const three = await openAccount(3, { ...BARO, firm: '큰들유통', brno: businessNumber(3) });
  await expect(three.panel.getByTestId('panel-firms')).toContainText('이든식품, 나래푸드');
  await three.close();
});

test('사업장 14곳을 폭 360에서 펼쳐도 이름이 모두 보인다', async () => {
  const { panel, close } = await openAccount(14, { ...BARO, firm: '보름미트', brno: businessNumber(11) });
  await panel.getByTestId('panel-open-firms').click();
  const names = panel.getByTestId('panel-firm-list').locator('li b');
  await expect(names).toHaveCount(14);
  await panel.evaluate(() => document.fonts.ready);
  expect(await names.evaluateAll((nodes) => nodes.filter((node) => node.scrollWidth > node.clientWidth).map((node) => node.textContent))).toEqual([]);
  await expect(names.last()).toBeInViewport({ ratio: 1 });
  await close();
});

test('지난 낙찰은 추천에서 떨어진 만큼을 건마다 적고, 이미 넣은 공고면 넣은 값에서 잰다', async () => {
  const { panel, close } = await openAccount(10);
  await expect(panel.getByTestId('panel-past-summary')).toHaveText('추천보다 높음 3번, 낮음 2번');
  await panel.getByTestId('panel-open-past').click();
  const rows = panel.getByTestId('panel-past-rows').locator('li');
  await expect(rows).toHaveCount(5);
  // 추천 89.804%와 90.876%의 차이다. 두 숫자를 손으로 빼도 같다.
  await expect(rows.first()).toHaveText('11월 참빛축산 90.876 1.072 높음');
  await expect(rows.last()).toHaveText('7월 가나푸드 89.512 0.292 낮음');
  await close();

  const entered = await openAccount(10, { ...BARO, firm: '마루식품', brno: businessNumber(4), submitted: '5158122', able: 'N', reason: '이미 응찰하셨습니다.' });
  await expect(entered.panel.getByTestId('panel-past-summary')).toHaveText('넣은 값보다 높음 1번, 낮음 4번');
  await entered.close();
});

test('같은 하한율의 지난 낙찰만 보이고 없으면 어느 하한율로 찾았는지 말한다', async () => {
  const { panel, close } = await openPair({ bidNo: 'E261204-702473-0' });
  await expect(panel.getByTestId('panel-message')).toHaveText('값 없음');
  await expect(panel.getByTestId('panel-detail')).toHaveText('하한율 88% 공고는 값이 없어요');
  await expect(panel.getByTestId('panel-past-rows')).toContainText('87.214');
  await expect(panel.locator('body')).not.toContainText('88.912');
  await close();

  const none = await openPair({ bidNo: 'E261204-702475-0' });
  await expect(none.panel.getByTestId('panel-past')).toContainText('하한율 90% 공고의 낙찰 기록이 없어요');
  await expect(none.panel.getByTestId('panel-open-past')).toHaveCount(0);
  await none.close();
});

test('최근 1년은 지금 로그인한 사업장의 두 건수이고 기록을 못 찾은 사업장에는 0건이라고 하지 않는다', async () => {
  const { panel, eat, close } = await openAccount(10);
  await expect(panel.getByTestId('panel-year-mine')).toHaveText('11건');
  await expect(panel.getByTestId('panel-year-ours')).toHaveText('16건');
  // 두 수가 어디서 센 것인지는 사이트와 같은 글로 적는다(#1707).
  await expect(panel.getByTestId('panel-year-basis')).toHaveText('비교한 공고 55건 기준');
  await panel.getByTestId('panel-open-year').click();
  await expect(panel.getByTestId('panel-year')).toContainText('바로유통 최근 1년');
  await expect(panel.getByTestId('panel-year').locator('li')).toHaveCount(12);

  // 공고를 옮겨도 최근 1년은 다시 묻지 않고, 펼친 칸은 그대로다.
  await eat.goto(`${fakeEatOrigin}/eat/detail?${new URLSearchParams({ ...BARO, bidNo: 'E261231-000003-0', base: '2979000' }).toString()}`);
  await expect(panel.getByTestId('panel-notice')).toHaveText('달맞이초등학교');
  await expect(panel.getByTestId('panel-year-mine')).toHaveText('11건');
  const asked = (await fakeServerRequests(panel, siteOrigin)).filter(({ path }) => PANEL_NOTICE.test(path));
  expect(asked.filter(({ search }) => search.includes('recent-year'))).toHaveLength(1);

  // 공고를 옮겨도 그대로 둔 칸의 단추가 앞 공고의 값과 복사할 금액을 되살리지 않는다.
  await expect(panel.getByTestId('panel-message')).toHaveText('값 없음');
  for (const press of ['panel-close', 'panel-open-year']) {
    await panel.getByTestId(press).click();
    await expect(panel.getByTestId('panel-notice')).toHaveText('달맞이초등학교');
    await expect(panel.getByTestId('panel-message')).toHaveText('값 없음');
    await expect(panel.getByTestId('panel-copy')).toHaveCount(0);
  }
  await close();

  await control('/__firms');
  const unlinked = await openPair({ firm: '여우비축산', brno: '900-00-00035' });
  await expect(unlinked.panel.getByTestId('panel-year')).toContainText('투찰 기록을 아직 못 찾았어요');
  await expect(unlinked.panel.getByTestId('panel-year')).not.toContainText('0건');
  await unlinked.close();
});

test('둘째 사업장으로 보던 공고의 상세는 그 사업장으로 열고 등록이 풀리면 공고만 연다', async () => {
  const addressOpenedBy = async (press: Locator) => {
    const [detail] = await Promise.all([browser.context.waitForEvent('page'), press.click()]);
    await detail.waitForLoadState();
    const address = detail.url();
    await detail.close();
    return address;
  };
  const { panel, eat, close } = await openAccount(3, { ...BARO, firm: '예시푸드', brno: businessNumber(2) });
  expect(await addressOpenedBy(panel.getByTestId('panel-open-auction'))).toBe(`${siteOrigin}/auctions/3000001?biz=102`);
  // 같은 패널을 열어 둔 채 그 사업장의 등록이 풀린다. 앞에 보던 사업장을 들고 있으면 여기서 드러난다.
  await control('/__firms?count=1');
  await eat.reload();
  await expect(panel.getByTestId('panel-message')).toHaveText('등록 안 된 사업장이에요');
  const address = await addressOpenedBy(panel.getByTestId('panel-today-list').getByRole('button').first());
  expect(address).toBe(`${siteOrigin}/auctions/3000101`);
  await close();
});

test('공고를 열지 않은 화면은 오늘 넣을 공고를 값 없이 보이고 누르면 사이트의 그 공고를 연다', async () => {
  const { panel, close } = await openAccount(10, { ...BARO, firm: '가나푸드', brno: businessNumber(1), screen: 'list' });
  await expect(panel.getByTestId('panel-today')).toContainText('오늘 넣을 공고 18건');
  const rows = panel.getByTestId('panel-today-list').locator('li');
  await expect(rows).toHaveCount(18);
  await expect(rows.first()).toHaveText(/^\d{2}:00 가온중학교 넣음 9곳$/u);
  // 넣은 공고는 88%여도 넣었다는 사실이 먼저다.
  await expect(rows.nth(5)).toHaveText(/달맞이초등학교 넣음 6곳$/u);
  await expect(rows.nth(13)).toHaveText(/바람골초등학교 하한율 88%$/u);
  await expect(panel.getByTestId('panel-today-list')).not.toContainText(/\d원|\d\.\d/u);
  const [detail] = await Promise.all([browser.context.waitForEvent('page'), rows.nth(1).getByRole('button').click()]);
  await detail.waitForLoadState();
  expect(detail.url()).toBe(`${siteOrigin}/auctions/3000102`);
  await detail.close();
  await close();
});

test('마감된 공고는 계산하지 못한 값이어도 계산 전이라고 말하지 않는다', async () => {
  const { panel, close } = await openPair({ bidNo: 'E261204-702483-0' });
  await expect(panel.getByTestId('panel-message')).toHaveText('값 없음');
  await expect(panel.locator('body')).not.toContainText('계산 전');
  await close();
});

test('마감되고 명단이 안 나온 공고는 넣은 값과 추천을 보이고 넣기와 복사 단추가 없다', async () => {
  const { panel, close } = await openPair({ bidNo: 'E261204-702480-0' });
  await expect(panel.getByTestId('panel-left')).toHaveText('명단 나오기 전');
  await expect(panel.getByTestId('panel-big')).toHaveText('89.419%');
  await expect(panel.getByTestId('panel-advice')).toHaveText('추천 88.463% 3,503,135원');
  await expect(panel.getByTestId('panel-fill')).toHaveCount(0);
  await expect(panel.getByTestId('panel-copy')).toHaveCount(0);
  await close();
});

test('개찰된 공고는 내 등수와 낙찰 업체와의 차이, eatbid 추천의 판정을 보인다', async () => {
  const { eat, panel, close } = await openPair({ bidNo: 'E261204-702490-0' });
  await expect(panel.getByTestId('panel-big')).toHaveText('6등');
  await expect(panel.getByTestId('panel-amount')).toHaveText('라마식품보다 0.800%p 높았어요');
  await expect(panel.getByTestId('panel-verdict')).toHaveText('eatbid 추천이었다면 낙찰');
  await expect(panel.getByTestId('panel-facts')).toContainText('참여 업체 수 27곳');
  await expect(panel.getByTestId('panel-fill')).toHaveCount(0);
  await expect(panel.getByTestId('panel-firms')).toHaveCount(0);

  await eat.goto(`${fakeEatOrigin}/eat/detail?${new URLSearchParams({ ...HAEDEUL, bidNo: 'E261204-702492-0' }).toString()}`);
  await expect(panel.getByTestId('panel-verdict')).toHaveText('eatbid 추천이었다면 하한미달');
  await close();
});

test('공고 기록 주소가 없는 옛 서버여도 값과 넣기는 그대로이고 모르는 칸만 빠진다', async () => {
  await control('/__old?on=1');
  const { panel, close } = await openPair();
  await expect(panel.getByTestId('panel-percent')).toHaveText('88.463%');
  await expect(panel.getByTestId('panel-fill')).toBeEnabled();
  await expect(panel.getByTestId('panel-past')).toHaveCount(0);
  await expect(panel.getByTestId('panel-year')).toHaveCount(0);
  await expect(panel.locator('body')).not.toContainText('기록이 없어요');
  await close();

  const list = await openPair({ screen: 'list' });
  await expect(list.panel.getByTestId('panel-message')).toHaveText('eaT 공고 상세를 열어 주세요');
  await expect(list.panel.getByTestId('panel-today')).toHaveCount(0);
  await list.close();
});

test('덧붙인 칸을 모르는 옛 서버에는 덧붙이지 않고 다시 물어 지난 낙찰을 보인다', async () => {
  await control('/__old?on=include');
  const { panel, close } = await openPair();
  await expect(panel.getByTestId('panel-percent')).toHaveText('88.463%');
  await expect(panel.getByTestId('panel-past-rows')).toContainText('88.912');
  await expect(panel.getByTestId('panel-year')).toHaveCount(0);
  await close();
});

for (const { firm, order, digits } of [{ firm: '바로유통', order: 10, digits: '한 자리' }, { firm: '한결유통', order: 8, digits: '두 자리' }]) {
  test(`최근 1년의 막대마다 건수가 있고 숫자끼리 닿지 않는다: ${digits}`, async () => {
    const { panel, close } = await openAccount(10, { ...BARO, firm, brno: businessNumber(order) });
    await panel.getByTestId('panel-open-year').click();
    for (const size of [{ width: 360, height: 593 }, { width: 480, height: 593 }, { width: 360, height: 905 }]) {
      await panel.setViewportSize(size);
      const figure = panel.locator('.fig.yr');
      await expect(figure.locator('text.wo, text.ea')).toHaveCount(24);
      await panel.evaluate(() => document.fonts.ready);
      const drawn = await figure.evaluate((node) => {
        const boxes = [...node.querySelectorAll('text')].map((text) => text.getBoundingClientRect());
        const touching = boxes.flatMap((one, index) => boxes.slice(index + 1).filter((other) =>
          // 글자 상자의 위아래 여백은 겹쳐도 된다. 같은 줄에 선 것끼리만 옆 간격을 잰다.
          Math.abs(one.top - other.top) < 10 && one.left < other.right + 1 && other.left < one.right + 1));
        return { touching: touching.length, smallest: Math.min(...[...node.querySelectorAll('text')].map((text) => Number.parseFloat(getComputedStyle(text).fontSize))) };
      });
      expect(drawn).toEqual({ touching: 0, smallest: 13 });
    }
    await close();
  });
}

test('이용권이 없으면 추천 값만 빠지고 공고와 지난 낙찰, 넣은 사업장, 최근 1년은 보인다', async () => {
  await control('/__pass?state=none');
  const { panel, close } = await openAccount(10);
  await expect(panel.getByTestId('panel-message')).toHaveText('이용권 없음');
  await expect(panel.getByTestId('panel-notice')).toHaveText('가온중학교');
  await expect(panel.getByTestId('panel-firms')).toContainText('넣음 9곳');
  await expect(panel.getByTestId('panel-past-rows')).toContainText('90.876');
  await expect(panel.getByTestId('panel-past-summary')).toHaveCount(0);
  await expect(panel.getByTestId('panel-year-ours')).toHaveText('16건');
  await expect(panel.locator('body')).not.toContainText('89.804');
  await expect(panel.getByTestId('panel-fill')).toHaveCount(0);
  await expect(panel.getByTestId('panel-copy')).toHaveCount(0);
  await close();
});

test('다시 시도로 값이 오면 초점은 판의 제목으로 가고 누르고 있던 Enter가 금액을 넣지 않는다', async () => {
  const { eat, panel, close } = await openPair({ bidNo: 'E261204-702499-0' });
  const retry = panel.getByTestId('panel-retry');
  await expect(retry).toBeVisible();
  await control('/__heal?on=1');
  await retry.focus();
  // 같은 키를 거듭 내리면 브라우저는 누르고 있는 키의 되풀이로 본다.
  await panel.keyboard.down('Enter');
  await expect(panel.getByTestId('panel-percent')).toHaveText('88.463%');
  await panel.keyboard.down('Enter');
  await panel.keyboard.down('Enter');
  await panel.keyboard.up('Enter');
  await expect(panel.locator('.hero h2')).toBeFocused();
  await expect(eat.getByTestId('fake-amount')).toHaveValue('0');
  await close();
});

test('다시 시도 뒤 값이 없는 공고의 기록이 늦게 와도 초점은 판의 제목에 남는다', async () => {
  const { panel, close } = await openPair({ bidNo: 'E261204-702498-0' });
  const retry = panel.getByTestId('panel-retry');
  await expect(retry).toBeVisible();
  await control('/__heal?on=1');
  await retry.focus();
  await panel.keyboard.press('Enter');
  await expect(panel.getByTestId('panel-past-rows')).toContainText('라마식품');
  await expect(panel.locator('.hero h2')).toBeFocused();
  await close();
});

for (const bidNo of ['E261204-702487-0', 'E261204-702488-0']) {
  test(`긴 상호 둘이 선의 양 끝에 서도 폭 360에서 이름표가 겹치지 않는다: ${bidNo}`, async () => {
    const { panel, close } = await openPair({ bidNo });
    await expect(panel.getByTestId('panel-track')).toBeVisible();
    const boxes = await panel.locator('.dn .lb').evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect()).map(({ left, right }) => ({ left, right })).sort((a, b) => a.left - b.left));
    expect(boxes).toHaveLength(2);
    expect(boxes[1]!.left - boxes[0]!.right).toBeGreaterThanOrEqual(2);
    await close();
  });
}
