/**
 * @module 책임: 결과 화면(확정 시안 core9, `/results` 두 탭)을 사업장 1·3·10곳 계정으로 띄워 네 폭(1366·1920·3840·400)에서 콘솔 오류·초록·답
 * 숫자 하나·가로 넘침을 보고, 판 머리(탭·수집 머리)·달 칩·결과 칩·다음 쪽·즉시 반영(들어옴·멈춤·늦음)·옛 주소 redirect·상세에서 돌아올 때 조건 유지를 검사한다.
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
  page.locator('#main-content').getByRole('table', { name: /개찰 결과/ });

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
  // 이번 달·그날 줄이 있는 달은 머리가 개표판이고(#1143) 그 밖은 답 상자다.
  await expect(head(page)).toBeVisible();
}

const head = (page: Page) =>
  page.locator('[data-slot="results-hero"], section[data-slot="opening-board"]');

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
      await expect(list(page).getByRole('row').nth(2)).toBeVisible();
      await expectOneAnswerNumber(page);
      await expectNoComputedGreen(page);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      ).toBeLessThanOrEqual(0);
      await page.screenshot({ path: `${SHOTS}/mine-10-${width}.png`, caret: 'initial' });
      console.expectNone();
    });
  });
}

test.describe('사업장 10곳', () => {
  test.use({ storageState: ten });

  test('판 머리 한 줄에 탭·마지막 수집·멈춤이 서고, 달 칩은 최근 넉 달이며 목록은 개찰 전 줄을 오늘 머리에 접는다', async ({
    page
  }) => {
    await openResults(page, 1366);
    const head = page.locator('[data-slot="results-board-head"]');
    await expect(head.getByRole('navigation', { name: '결과 보기' })).toBeVisible();
    await expect(head.getByRole('button', { name: '자동 반영 멈춤' })).toBeVisible();
    await expect(head.getByText(/마지막 수집/).first()).toBeVisible();
    await expect(page.getByRole('navigation', { name: '개찰 달' }).getByRole('link')).toHaveText([
      '9월',
      '10월',
      '11월',
      '12월'
    ]);
    await expect(page.locator('[data-slot="today-band"]')).toHaveCount(0);
    await expect(list(page).getByText(/개찰 전 4건 · 다음 개찰은 13:00/)).toBeVisible();
  });

  test('머리 개표판은 오늘 열린 내 공고와 결과별 줄 수, 시각 칸과 지금 선을 그리고 들어오는 결과가 판 아래를 밀지 않는다(#1143)', async ({
    page
  }) => {
    await page.clock.install({ time: new Date(RESULTS_NOW) });
    await openResults(page, 1366);
    const board = page.locator('section[data-slot="opening-board"]');
    await expect(board.getByRole('heading', { name: '12월 14일(월) 개찰' })).toBeVisible();
    await expect(board).toContainText('오늘 개찰하는 내 공고');
    await expect(board).toContainText('지금 11:20');
    await expect(board).toContainText('10시 정각에 내 공고 4건이 한꺼번에 개찰됐어요.');
    await expect(board.locator('.opening-board-col')).toHaveCount(5);
    const top = await list(page).boundingBox();
    // 화면 흔들림: 첫 화면 뒤에 쌓인 결과 판 안의 layout-shift를 센다(위 머리 셸·판 머리 수집 글은 뺀다). 들어옴이 판을 키우면 목록 머리가 움직인다. 실패하면 움직인 요소를 함께 낸다.
    await page.evaluate(() => {
      const store = window as unknown as { boardShift: string[] };
      store.boardShift = [];
      new PerformanceObserver((entries) => {
        for (const entry of entries.getEntries() as unknown as {
          value: number;
          hadRecentInput: boolean;
          sources: {
            node?: Element;
            previousRect: DOMRectReadOnly;
            currentRect: DOMRectReadOnly;
          }[];
        }[])
          if (!entry.hadRecentInput)
            for (const source of entry.sources)
              // 결과 판 안(개표판과 그 아래 조건 줄·목록)만 센다. 위 머리 셸과 판 머리 수집 글(`마지막 수집 N분 전`)의 글 폭
              // 흔들림은 개표판 밖의 기존 부품이라 따로 본다.
              if (
                source.node?.closest('[data-slot="results-board"]') != null &&
                source.node.closest('[data-slot="intake-header"]') == null
              )
                store.boardShift.push(
                  `${entry.value} ${source.node?.outerHTML.slice(0, 160)} ${source.previousRect.x},${source.previousRect.y} → ${source.currentRect.x},${source.currentRect.y}`
                );
      }).observe({ type: 'layout-shift', buffered: false });
    });
    await stageIntake(page, { build: NEXT_BUILD });
    await page.route(
      `**${myAuctionLedgerV1Operations.listMyAuctionLedgerArrivals.openApiPath}*`,
      (route) =>
        route.fulfill({
          json: { kind: 'rows', ids: [], throughBuildId: NEXT_BUILD, asOf: ARRIVED_AT }
        })
    );
    // 느린 기계에서는 한 번 당긴 읽기가 늦게 끝난다. 다른 들어옴 시험처럼 보일 때까지 다음 읽기를 부른다.
    await pollUntil(page, board.locator('.opening-board-now').getByText('지금 11:31'));
    expect(
      await page.evaluate(() => (window as unknown as { boardShift: string[] }).boardShift)
    ).toEqual([]);
    expect((await list(page).boundingBox())?.y).toBe(top?.y);
    await page.screenshot({ path: `${SHOTS}/board-10-1366.png` });
  });

  test('사업장 칩은 사업장 수를 말하고, 같은 공고 둘째 줄은 낙찰 값·업체를 비우며 멈춤은 회색 칩이다', async ({
    page
  }) => {
    await openResults(page, 1366, '/results?m=2026-11');
    const chip = page.getByRole('button', { name: '사업장 10곳' });
    await expect(chip).toHaveText('사업장 10곳');
    const continued = list(page).locator('[data-slot="ledger-row"][data-row-continued]').first();
    await expect(continued).toBeVisible();
    await expect(continued.locator('.ledger-cell-winning')).toHaveText('');
    await expect(continued.locator('.ledger-cell-winner')).toHaveText('');
    const pause = page
      .locator('[data-slot="results-board-head"]')
      .getByRole('button', { name: '자동 반영 멈춤' });
    const look = await pause.evaluate((element) => {
      const style = getComputedStyle(element);
      return { background: style.backgroundColor, height: element.getBoundingClientRect().height };
    });
    expect(look.background).not.toBe('rgba(0, 0, 0, 0)');
    expect(look.height).toBe(28);
  });

  test('결과 칩을 누르면 그 결과의 줄만 남고 주소에 남는다', async ({ page }) => {
    await openResults(page, 1366);
    await page.getByRole('radio', { name: /하한미달/ }).click();
    await expect(page).toHaveURL(/result=below-floor/);
    const rows = list(page).locator('[data-slot="ledger-row"]');
    await expect(rows.first()).toBeVisible();
    await expect(rows.filter({ hasNotText: '하한미달' })).toHaveCount(0);
  });

  test('이번 달은 한 줄 끝에 개찰 전 수를 말하고, 개찰 전 칩을 누르면 개찰 전 줄만 늘어놓는다(#1113)', async ({
    page
  }) => {
    await openResults(page, 1366);
    await expect(
      page.getByRole('group', { name: '결과별 사업장 줄' }).locator('dl > div').last()
    ).toContainText(/개찰 전\s*\d+줄/);
    const chip = page.getByRole('radio', { name: /개찰 전/ });
    await expect(chip).toBeEnabled();
    await chip.click();
    await expect(page).toHaveURL(/result=before-opening/);
    const rows = list(page).locator('[data-slot="ledger-row"]');
    await expect(rows.first()).toBeVisible();
    await expect(rows.filter({ hasNotText: '개찰 전' })).toHaveCount(0);
    await expect(list(page).getByText(/다음 개찰은/)).toHaveCount(0);
    // 지난달에는 개찰 전 칩이 없다.
    await openResults(page, 1366, '/results?m=2026-11');
    await expect(page.getByRole('radio', { name: /개찰 전/ })).toHaveCount(0);
  });

  test('공고 상세로 갔다가 뒤로 오면 고른 결과 칩과 목록이 그대로다', async ({ page }) => {
    await openResults(page, 1366, '/results?result=below-floor');
    await list(page).locator('[data-slot="ledger-row"]').first().getByRole('link').first().click();
    await expect(page).toHaveURL(/\/auctions\//);
    await page.goBack();
    await expect(page).toHaveURL(/result=below-floor/);
    await expect(page.getByRole('radio', { name: /하한미달/ })).toBeChecked();
  });

  test('넣은 공고가 없는 달은 그 달 이름으로 말하고 앞 달 결과로 건너가게 한다', async ({
    page
  }) => {
    await openResults(page, 1366, '/results?m=2026-10');
    await expect(page.getByText('10월에 넣은 공고가 없어요')).toBeVisible();
    await expect(page.getByRole('radiogroup', { name: '결과로 거르기' })).toHaveCount(0);
    await page.getByRole('link', { name: '9월 결과 보기' }).click();
    await expect(page).toHaveURL(/m=2026-09/);
  });

  test('넣은 공고가 없는 달은 내 지역 다른 공고로도 이어 준다(#1151)', async ({ page }) => {
    await openResults(page, 1366, '/results?m=2026-10');
    await page.getByRole('link', { name: '내 지역 다른 공고 보기' }).click();
    await expect(page).toHaveURL(/\/results\/others$/);
    await expect(page.locator('#main-content [data-slot="results-hero"]:visible')).toContainText(
      '인 공고에서 다른 업체가 몇 %에 낙찰받았는지 볼 수 있어요'
    );
  });

  test('다음 쪽을 펼치면 100줄 뒤 줄이 이어진다', async ({ page }) => {
    await openResults(page, 1366, '/results?m=2026-11');
    const rows = list(page).locator('[data-slot="ledger-row"]');
    await expect(rows).toHaveCount(100);
    await page.getByRole('button', { name: '더 보기' }).click();
    await expect(async () => expect(await rows.count()).toBeGreaterThan(100)).toPass();
  });

  test('내 지역 다른 공고 탭은 지난 30일 낙찰 총수와 낙찰 업체 실명을 보이고 30줄씩 더 펼친다', async ({
    page
  }) => {
    await page.setViewportSize({ width: 1366, height: 900 });
    await page.goto('/results');
    await page.getByRole('link', { name: '내 지역 다른 공고' }).click();
    await expect(page).toHaveURL(/\/results\/others/);
    await expect(page.getByText('지난 30일 낙찰')).toBeVisible();
    await expect(page.getByText(/개찰일 기준 지난 30일 · /)).toBeVisible();
    const table = page.getByRole('table', { name: '내 지역 다른 공고 낙찰' });
    await expect(table.locator('[data-slot="award-row"]')).toHaveCount(30);
    await expect(table.getByText('가온축산(주)').first()).toBeVisible();
    await expect(table.getByRole('columnheader', { name: '참여' })).toBeVisible();
    await expect(table.locator('[data-slot="award-row"] .awards-cell-part').first()).toHaveText(
      /^\d+곳$/,
      {
        useInnerText: true
      }
    );
    await page.getByRole('button', { name: '30건 더 보기 (30/164)' }).click();
    await expect(table.locator('[data-slot="award-row"]')).toHaveCount(60);
    await expectOneAnswerNumber(page);
    await page.screenshot({ path: `${SHOTS}/others-10-1366.png` });
  });

  test('결과 갈래가 늦으면 수집 머리가 늦음을 말한다', async ({ page }) => {
    await stageIntake(page, { lane: 'late' });
    await openResults(page, 1366);
    await expect(
      page.locator('[data-slot="intake-header"]').getByText(/마지막 수집 1시간/)
    ).toBeVisible();
  });

  test('명단 대기 줄에 결과가 들어오면 그 줄을 바꿔 끼우고 들어옴 표지를 붙이며, 멈춤이면 기다린다', async ({
    page
  }) => {
    await page.clock.install({ time: new Date(RESULTS_NOW) });
    const firstIntake = page.waitForResponse((response) =>
      response.url().includes(intakeV1Operations.getIntakeStatus.openApiPath)
    );
    await openResults(page, 1366);
    await firstIntake;
    await page.getByRole('button', { name: '자동 반영 멈춤' }).click();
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
    const waiting = page.getByRole('button', { name: /새 결과 1건 · 맨 위로/ });
    await pollUntil(page, waiting);
    await page.screenshot({ path: `${SHOTS}/mine-paused-1366.png` });
    await waiting.click();
    await expect(list(page).getByText('방금 들어옴').first()).toBeVisible();
    await expect(list(page).getByText('낙찰가보다 0.200%p 높아요').first()).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/mine-arrived-1366.png` });
  });
});

test.describe('사업장 3곳', () => {
  test.use({ storageState: three });
  test('사업장 고르기로 한 곳을 고르면 그 사업장 줄만 남는다', async ({ page }) => {
    await openResults(page, 1366);
    await page.getByRole('button', { name: '사업장 3곳' }).click();
    await page.getByRole('radio', { name: '한빛정육' }).click();
    await expect(page).toHaveURL(/biz=22/);
    const rows = list(page).locator('[data-slot="ledger-row"]');
    await expect(rows.first()).toBeVisible();
    await expect(rows.filter({ hasNotText: '한빛정육' })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await page.screenshot({ path: `${SHOTS}/mine-3-1366.png` });
    await page.setViewportSize({ width: 2560, height: 900 });
    await expect(head(page)).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/mine-3-2560.png` });
  });
});

test.describe('사업장 1곳', () => {
  test('사업장이 하나면 사업장 칸과 고르기 없이 서고 줄은 공고 하나에 하나다', async ({ page }) => {
    for (const width of [1366, 2560, 400] as const) {
      await openResults(page, width);
      await expect(page.getByRole('columnheader', { name: '사업장' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: /사업장 \d+곳/ })).toHaveCount(0);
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
