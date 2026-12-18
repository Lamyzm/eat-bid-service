/**
 * @module 책임: 결과 화면(시안 R3 #1103, `/results` 두 탭)을 사업장 1·3·10곳 계정으로 띄워 다섯 폭(1366·1920·2560·3840·400)에서 콘솔 오류·초록·
 * 답 숫자 하나·가로 넘침을 보고, 머리 판·달 칩·결과 칩·묶기·찾기·열 고르기·접힘·빈 달·탭·다음 쪽·즉시 반영(들어옴·멈춤·늦음)·옛 코드 지역·
 * 옛 주소 redirect·상세에서 돌아올 때 조건 유지를 검사한다.
 *
 * 첫 읽기는 RSC가 fixture 서버에서 받고 수집 표지·바뀐 줄은 브라우저가 30초마다 읽는다. 표본의 "지금"은 2026-12-14 11:20이라 수집 표지도
 * 그 시각으로 바꿔 둔다. 들어옴은 브라우저 요청을 `page.route`로 바꿔 build를 올리고 시계를 30초 앞당겨 다음 읽기를 부른다.
 */
import { intakeV1Operations } from '@eatbid/contracts/api/v1/intake';
import { myAuctionLedgerV1Operations } from '@eatbid/contracts/api/v1/me';
import { expect, test, type Locator, type Page } from '@playwright/test';

import {
  RESULTS_BUILD_ID,
  RESULTS_NOW,
  kst
} from '../src/app/(workspace)/results/__fixtures__/my-results';
import {
  collectConsoleErrors,
  expectNoComputedGreen,
  expectOneAnswerNumber
} from './support/screen-checks';
import { OWNER_SESSION_COOKIE_PREFIX, signedInStorageState } from './support/session-fixture';

const SHOTS = 'test-results/result-screen';
const NEXT_BUILD = String(Number(RESULTS_BUILD_ID) + 1);
const ARRIVED_AT = kst('2026-12-14', '11:31');

const ten = signedInStorageState('127.0.0.1', `${OWNER_SESSION_COOKIE_PREFIX}10`);
const three = signedInStorageState('127.0.0.1', `${OWNER_SESSION_COOKIE_PREFIX}3`);

const list = (page: Page) =>
  page.locator('#main-content').getByRole('region', { name: /개찰 결과/ });
const auctions = (page: Page) => list(page).locator('[data-slot="ledger-auction"]');

type Lane = 'fresh' | 'late';

/** 수집 표지를 표본의 지금과 회차 요약 build에 맞춘다. `late`면 결과 갈래가 늦음이다. */
async function stageIntake(
  page: Page,
  options: { readonly lane?: Lane; readonly build?: string } = {}
) {
  await page.unroute(`**${intakeV1Operations.getIntakeStatus.openApiPath}`);
  await page.route(`**${intakeV1Operations.getIntakeStatus.openApiPath}`, async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    const late = options.lane === 'late';
    await route.fulfill({
      response,
      json: {
        ...body,
        results: late
          ? { state: 'late', lastPublishedAt: kst('2026-12-14', '09:48'), runningSince: null }
          : { state: 'fresh', lastPublishedAt: kst('2026-12-14', '11:18'), runningSince: null },
        visible: { ...body.visible, roundSummaryBuildId: options.build ?? RESULTS_BUILD_ID },
        asOf: options.build === undefined ? RESULTS_NOW : ARRIVED_AT
      }
    });
  });
}

test.beforeEach(async ({ page }) => {
  // 셸의 provider 세션 hook이 `/api/auth/get-session`을 읽는다. fixture 서버는 provider 경로를 재현하지 않아 null로 답한다.
  await page.route('**/api/auth/get-session', (route) => route.fulfill({ json: null }));
  await stageIntake(page);
});

async function openResults(page: Page, width: number, path = '/results') {
  await page.setViewportSize({ width, height: width === 400 ? 860 : 900 });
  await page.goto(path);
  await expect(page.locator('[data-slot="results-head"]')).toBeVisible();
}

/** 표지 읽기 주기(30초)를 시계로 앞당겨 `expected`가 보일 때까지 다음 읽기를 부른다. */
async function pollUntil(page: Page, expected: Locator) {
  await expect(async () => {
    await page.clock.fastForward('00:31');
    await expect(expected).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
}

for (const width of [1366, 1920, 2560, 3840, 400] as const) {
  test.describe(`${width}폭`, () => {
    test.use({ storageState: ten });
    test(`${width}폭에서 콘솔 오류·초록 없이 답 숫자 하나로 서고 문서가 옆으로 넘치지 않는다`, async ({
      page
    }) => {
      const console = collectConsoleErrors(page);
      await openResults(page, width);
      await expect(auctions(page).nth(2)).toBeVisible();
      await expectOneAnswerNumber(page);
      await expectNoComputedGreen(page);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      ).toBeLessThanOrEqual(0);
      await page.screenshot({ path: `${SHOTS}/mine-10-${width}.png` });
      console.expectNone();
    });
  });
}

test.describe('사업장 10곳', () => {
  test.use({ storageState: ten });

  test('머리 판은 제목·기준 줄·보기 탭과 오늘 개찰 줄(들어온 결과·명단 대기·멈춤)을 한 판에 둔다', async ({
    page
  }) => {
    await openResults(page, 1366);
    const head = page.locator('[data-slot="results-head"]');
    await expect(head.getByRole('heading', { name: '결과', level: 1 })).toBeVisible();
    await expect(head.getByText('12-14 (월) 11:20 기준 · 개찰한 내 공고')).toBeVisible();
    await expect(head.getByRole('link', { name: '내 공고' })).toHaveAttribute(
      'aria-current',
      'page'
    );
    const today = head.locator('[data-slot="today-line"]');
    await expect(today.getByRole('status')).toHaveText('결과 5건 들어옴');
    await expect(today.getByRole('link', { name: '명단 대기 2건' })).toBeVisible();
    await expect(today.getByRole('button', { name: '자동 반영 멈추기' })).toBeVisible();
  });

  test('판 맨 위 달 칩은 최근 넉 달이고 주인공 옆에 결과 칩이 선다', async ({ page }) => {
    await openResults(page, 1366);
    const months = page.getByRole('navigation', { name: '개찰 달' }).getByRole('link');
    await expect(months).toHaveText(['9월', '10월', '11월', '12월']);
    await expect(page.getByRole('heading', { name: '12월 낙찰' })).toBeVisible();
    await expect(
      page.getByRole('group', { name: '결과로 거르기' }).getByRole('button')
    ).toHaveCount(7);
  });

  test('결과 칩을 누르면 그 결과의 공고만 남고 주소에 남는다', async ({ page }) => {
    await openResults(page, 1366);
    await page.getByRole('button', { name: /^하한미달/ }).click();
    await expect(page).toHaveURL(/result=below-floor/);
    await expect(auctions(page).first()).toBeVisible();
    await expect(auctions(page).filter({ hasNotText: '하한미달' })).toHaveCount(0);
  });

  test('결과로 묶으면 결과 차례의 묶음이 서고 주소에 남는다', async ({ page }) => {
    await openResults(page, 1366);
    await page.getByRole('button', { name: '결과로' }).click();
    await expect(page).toHaveURL(/group=result/);
    await expect(page.getByRole('heading', { name: /^하한 위/ })).toBeVisible();
    await expect(page.getByText('낙찰과 차이가 작은 순')).toBeVisible();
  });

  test('학교·공고번호를 찾으면 서버가 거른 공고만 남고, 조건 빼기로 돌아온다', async ({ page }) => {
    await openResults(page, 1366);
    await page.getByRole('searchbox', { name: '학교, 공고번호 찾기' }).fill('봉명');
    await expect(page).toHaveURL(/q=/);
    await expect(auctions(page).first()).toBeVisible();
    await expect(auctions(page).filter({ hasNotText: '봉명' })).toHaveCount(0);
  });

  test('열 고르기로 그때 보인 eatbid 값 칸을 끄면 그 칸이 사라진다', async ({ page }) => {
    await openResults(page, 1366);
    await expect(page.getByText('그때 보인 eatbid 값').first()).toBeVisible();
    await page.getByRole('button', { name: '열 고르기' }).click();
    await page.getByRole('checkbox', { name: '그때 보인 eatbid 값' }).click();
    await page.keyboard.press('Escape');
    await expect(list(page).getByText('그때 보인 eatbid 값')).toHaveCount(0);
  });

  test('사업장이 넷을 넘는 공고는 +N곳 더로 접히고 펼칠 수 있다', async ({ page }) => {
    await openResults(page, 1366);
    const more = list(page)
      .getByRole('button', { name: /^\+\d+곳 더$/ })
      .first();
    await expect(more).toHaveAttribute('aria-expanded', 'false');
    await more.click();
    await expect(list(page).getByRole('button', { name: '접기' }).first()).toHaveAttribute(
      'aria-expanded',
      'true'
    );
  });

  test('넣은 공고가 없는 달은 그 사실과 앞 달 길을 낸다', async ({ page }) => {
    await openResults(page, 1366, '/results?m=2026-10');
    await expect(page.getByText('10월에 넣은 공고가 없어요')).toBeVisible();
    await page.getByRole('link', { name: '9월 결과 보기' }).click();
    await expect(page).toHaveURL(/m=2026-09/);
  });

  test('공고 상세로 갔다가 뒤로 오면 고른 결과 칩과 목록이 그대로다', async ({ page }) => {
    await openResults(page, 1366, '/results?result=below-floor');
    await auctions(page).first().getByRole('link').first().click();
    await expect(page).toHaveURL(/\/auctions\//);
    await page.goBack();
    await expect(page).toHaveURL(/result=below-floor/);
    await expect(page.getByRole('button', { name: /^하한미달/ })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  test('다음 쪽을 펼치면 100줄 뒤 공고가 이어진다', async ({ page }) => {
    await openResults(page, 1366, '/results?m=2026-11');
    const before = await auctions(page).count();
    await page.getByRole('button', { name: '더 보기' }).click();
    await expect(async () => expect(await auctions(page).count()).toBeGreaterThan(before)).toPass();
  });

  test('내 지역 다른 공고 탭은 지난 30일 낙찰 총수와 낙찰 업체 실명을 보이고 30줄씩 더 펼친다', async ({
    page
  }) => {
    await page.setViewportSize({ width: 1366, height: 900 });
    await page.goto('/results');
    await page.getByRole('link', { name: '내 지역 다른 공고' }).click();
    await expect(page).toHaveURL(/\/results\/others/);
    await expect(page.getByRole('heading', { name: '지난 30일 낙찰' })).toBeVisible();
    await expect(page.getByText(/^개찰 기준 지난 30일 · 11-15 ~ 12-14$/)).toBeVisible();
    const table = page.getByRole('table', { name: /내 지역 다른 공고 낙찰/ });
    await expect(table.locator('[data-slot="award-row"]')).toHaveCount(30);
    await expect(table.getByText('주식회사 젠프').first()).toBeVisible();
    await page.getByRole('button', { name: /30줄 더 보기/ }).click();
    await expect(table.locator('[data-slot="award-row"]')).toHaveCount(60);
    await expectOneAnswerNumber(page);
    await page.screenshot({ path: `${SHOTS}/others-10-1366.png` });
  });

  test('옛 코드 지역만 가진 사업장은 0건이라 하지 않고 그 사실과 지역 고르기 길을 낸다', async ({
    page
  }) => {
    await openResults(page, 1366, '/results/others?biz=109');
    await expect(
      page.getByText('이 사업장 참가제한지역(광주 전체·전남 전체)은 지금 eaT 공고에 쓰이지 않아요')
    ).toBeVisible();
    await expect(page.getByRole('link', { name: '사업장 지역 다시 고르기' })).toBeVisible();
  });

  test('결과 갈래가 늦으면 오늘 줄이 마지막 수집 시각과 eaT 확인 길을 낸다', async ({ page }) => {
    await stageIntake(page, { lane: 'late' });
    await openResults(page, 1366);
    const today = page.locator('[data-slot="today-line"]');
    await expect(today.getByText(/마지막 수집 1시간/)).toBeVisible();
    await expect(today.getByRole('link', { name: /eaT에서 확인/ })).toBeVisible();
  });

  test('명단 대기 공고에 결과가 들어오면 그 공고를 바꿔 끼우고 들어옴 표지를 붙이며, 멈춤이면 기다린다', async ({
    page
  }) => {
    await page.clock.install({ time: new Date(RESULTS_NOW) });
    const firstIntake = page.waitForResponse((response) =>
      response.url().includes(intakeV1Operations.getIntakeStatus.openApiPath)
    );
    await openResults(page, 1366);
    await firstIntake;
    await page.getByRole('button', { name: '자동 반영 멈추기' }).click();
    await stageIntake(page, { build: NEXT_BUILD });
    await page.route(
      `**${myAuctionLedgerV1Operations.listMyAuctionLedgerArrivals.openApiPath}?*`,
      (route) =>
        route.fulfill({
          json: {
            kind: 'rows',
            ids: [{ auctionId: '900005', businessId: '106', arrivedAt: ARRIVED_AT }],
            throughBuildId: NEXT_BUILD,
            asOf: ARRIVED_AT
          }
        })
    );
    await page.route(
      `**${myAuctionLedgerV1Operations.getMyAuctionLedger.openApiPath}?*ids=*`,
      async (route) => {
        const response = await route.fetch();
        const body = await response.json();
        await route.fulfill({
          response,
          json: {
            ...body,
            rows: body.rows.map((row: Record<string, unknown>) => ({
              ...row,
              result: 'above-floor',
              floor: {
                rate: { value: '89.1000', unit: 'percentage-points' },
                amount: { amount: '1000000.00', currency: 'KRW' }
              },
              bidderCount: 18,
              outcome: {
                state: 'awarded',
                winning: {
                  rate: { value: '89.4000', unit: 'percentage-points' },
                  amount: { amount: '1000000.00', currency: 'KRW' }
                }
              },
              own: {
                value: {
                  rate: { value: '89.6000', unit: 'percentage-points' },
                  amount: { amount: '1000000.00', currency: 'KRW' }
                },
                belowFloor: false,
                won: false
              }
            }))
          }
        });
      }
    );
    const today = page.locator('[data-slot="today-line"]');
    await pollUntil(page, today.getByText('결과 5건 들어옴 · 새 결과 1건'));
    const resume = today.getByRole('button', { name: '자동 반영 다시 켜기' });
    await page.screenshot({ path: `${SHOTS}/mine-paused-1366.png` });
    await resume.click();
    await expect(list(page).getByText('방금 들어옴').first()).toBeVisible();
    await expect(list(page).getByText('+0.200%p').first()).toBeVisible();
    await expect(today.getByRole('status')).toHaveText('결과 6건 들어옴');
    await page.screenshot({ path: `${SHOTS}/mine-arrived-1366.png` });
  });
});

test.describe('사업장 3곳', () => {
  test.use({ storageState: three });
  test('사업장 고르기로 한 곳을 고르면 그 사업장 공고만 남고 내 값이 크게 선다', async ({
    page
  }) => {
    await openResults(page, 1366);
    await page.getByRole('button', { name: '사업장 전체' }).click();
    await page.getByRole('button', { name: '한빛정육' }).click();
    await expect(page).toHaveURL(/biz=22/);
    await expect(page.getByRole('heading', { name: '한빛정육 · 12월 낙찰' })).toBeVisible();
    await expect(auctions(page).first()).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/mine-3-1366.png` });
    await page.setViewportSize({ width: 2560, height: 900 });
    await page.screenshot({ path: `${SHOTS}/mine-3-2560.png` });
  });
});

test.describe('사업장 1곳', () => {
  test('사업장이 하나면 사업장 고르기 없이 선다', async ({ page }) => {
    for (const width of [1366, 2560, 400] as const) {
      await openResults(page, width);
      await expect(page.getByRole('button', { name: '사업장 전체' })).toHaveCount(0);
      await expectOneAnswerNumber(page);
      await page.screenshot({ path: `${SHOTS}/mine-1-${width}.png` });
    }
  });
});

test('옛 주소 /today는 결과로 영구 이동한다', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto('/today');
  await expect(page).toHaveURL(/\/results$/);
});
