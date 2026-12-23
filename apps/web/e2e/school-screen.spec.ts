/**
 * @module 책임: 학교 상세(D4 #934)가 숫자 기관 ID 주소로 열려 사업장 1곳·3곳·10곳 계정에서 폭 넷(400·1366·1920·3840)에 콘솔 오류·초록 없이
 * 답 숫자 하나로 서는지, 머리 사실·열린 공고·지난 공고 그림·산점도·표(20줄 + 모두 보기)·자주 넣는 업체(`내 사업장` 표지)·내 성적이
 * 같은 조건을 따르는지, 사업장을 고르면 주소와 칸이 바뀌는지, 없는 학교는 없는 화면으로 가는지 검사한다. 자료는 fixture 서버의 합성
 * 표본이다(공고 23건, 하한율 90% 17건(유찰 하나)·88% 6건).
 */
import { expect, type Locator, test, type Page } from '@playwright/test';

import { EMPTY_SCHOOL_ID, FIXTURE_SCHOOL_ID } from './support/organization-ledger-fixture';
import {
  collectConsoleErrors,
  expectNoComputedGreen,
  expectOneAnswerNumber
} from './support/screen-checks';
import { OWNER_SESSION_COOKIE_PREFIX, signedInStorageState } from './support/session-fixture';

const WIDTHS = [400, 1366, 1920, 3840] as const;

async function documentOverflow(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

async function open(page: Page, width: number, search = '') {
  // 셸의 provider 세션 hook이 `/api/auth/get-session`을 읽는다. fixture 서버는 provider 경로를 재현하지 않아 404가 콘솔 오류로 남으므로
  // 로그인하지 않은 답(null)을 준다(공고 상세 시험과 같은 까닭).
  await page.route('**/api/auth/get-session', (route) => route.fulfill({ json: null }));
  await page.setViewportSize({ width, height: width >= 3840 ? 2160 : width <= 400 ? 860 : 900 });
  await page.goto(`/organizations/${FIXTURE_SCHOOL_ID}${search}`);
  await expect(page.getByRole('heading', { name: '진영대창초등학교', level: 1 })).toBeVisible();
}

/** 지난 공고 그림의 세로 눈금 글(`+0.1%p` 꼴)이다. 넘는 공고 한 줄은 눈금이 아니라 빼고 센다. */
function levels(scope: Locator): Locator {
  return scope.locator('svg text').filter({ hasText: /^\+0\.\d%p$/ });
}

for (const businesses of [1, 3, 10] as const) {
  test.describe(`사업장 ${businesses}곳 계정`, () => {
    test.use({
      storageState: signedInStorageState('127.0.0.1', `${OWNER_SESSION_COOKIE_PREFIX}${businesses}`)
    });

    for (const width of WIDTHS) {
      test(`${width}폭 학교 상세는 콘솔 오류·초록 없이 답 숫자 하나로 서고 문서를 옆으로 밀지 않는다`, async ({
        page
      }) => {
        const console = collectConsoleErrors(page);
        await open(page, width);
        await page.waitForLoadState('networkidle');
        await expect(page.locator('[data-slot="school-open-row"]')).toHaveCount(2);
        await expect(page.locator('[data-slot="school-past"]')).toBeVisible();
        await expectNoComputedGreen(page);
        await expectOneAnswerNumber(page);
        expect(await documentOverflow(page)).toBeLessThanOrEqual(0);
        console.expectNone();
      });
    }

    test('사업장 고르기는 둘 이상일 때만 서고, 하나면 그 이름 한 줄이 같은 자리를 채운다', async ({
      page
    }) => {
      await open(page, 1366);
      const record = page.locator('[data-slot="school-record"]');
      await expect(record.getByRole('button', { name: /사업장/ })).toHaveCount(
        businesses === 1 ? 0 : 1
      );
      await expect(record).toContainText('낙찰 1건');
      await expect(record).toContainText('넣은 공고 7건 중');
    });
  });
}

test.describe('사업장 셋 계정의 조건과 고르기', () => {
  test.use({ storageState: signedInStorageState('127.0.0.1', `${OWNER_SESSION_COOKIE_PREFIX}3`) });

  test('머리는 꺾쇠·지도에서 보기와 지난 공고 조건을 따르는 하한율·공고·보통 참여·기초금액 가운데를 내고, 낙찰 업체는 업체마다 건수이며 자주 넣는 업체는 내 사업장 줄에 표지를 단다', async ({
    page
  }) => {
    await open(page, 1366);
    await expect(page.getByRole('link', { name: '돌아가기' })).toBeVisible();
    await expect(page.getByRole('link', { name: '지도에서 보기, 새 창으로 열림' })).toHaveAttribute(
      'href',
      /map\.naver\.com/u
    );
    const facts = page.locator('[data-slot="school-facts"]');
    await expect(facts).toContainText('하한율90%');
    await expect(facts).toContainText('공고17건');
    await expect(facts).toContainText('보통 참여64곳');
    await expect(facts).toContainText('기초금액 가운데12,468,800원');
    await expect(page.locator('[data-slot="school-screen"]')).toContainText('경남 김해시');
    // 하한율을 바꾸면 머리 사실도 같은 공고를 센다.
    await page.getByRole('button', { name: /1년 · 하한율 90%/ }).click();
    await page.getByRole('radio', { name: /88%/ }).click();
    await page.keyboard.press('Escape');
    await expect(facts).toContainText('하한율88%');
    await expect(facts).toContainText('공고6건');
    // 낙찰 업체 판도 같은 조건(하한율 88%, 공고 6건)에서 센다 — 율하푸드 2건이 맨 위이고 업체는 다섯 곳이다.
    const winners = page.locator('[data-slot="school-winners"]');
    await expect(winners.getByRole('listitem').first()).toContainText('율하푸드');
    await expect(winners.getByRole('listitem').first()).toContainText('2건');
    await expect(winners).toContainText('5곳');
    const bidders = page.locator('[data-slot="school-bidders"]');
    await expect(bidders).toContainText('참여 명단이 나온 공고 18건 중');
    await expect(bidders.getByText('내 사업장')).toBeVisible();
    await expect(bidders.getByRole('button', { name: '13곳 모두 보기' })).toBeVisible();
  });

  test('표는 공고가 가장 많은 하한율로 시작해 유찰까지 싣고, 하한율을 바꾸면 그림·표·산점도가 같은 공고로 줄어든다', async ({
    page
  }) => {
    await open(page, 1920);
    const table = page.locator('[data-slot="school-table"]');
    // 하한율 기본은 공고가 가장 많은 90%다(17건, 유찰 하나 포함). 그림 판은 낙찰 16건만 센다.
    await expect(table.locator('tbody tr')).toHaveCount(17);
    await expect(table).toContainText('유찰');
    await expect(page.locator('[data-slot="school-past"]')).toContainText('낙찰 16건');
    await page.getByRole('button', { name: /1년 · 하한율 90%/ }).click();
    await page.getByRole('radio', { name: /88%/ }).click();
    await expect(page).toHaveURL(/rate=88\.000/);
    await page.keyboard.press('Escape');
    await expect(table.locator('tbody tr')).toHaveCount(6);
    await expect(page.locator('[data-slot="school-scatter"]')).toContainText(
      '6건 · 위와 같은 조건'
    );
  });

  test('사업장을 고르면 주소에 사업장이 붙고 표의 내 값 칸과 내 성적이 그 사업장으로 바뀐다', async ({
    page
  }) => {
    await open(page, 1366);
    const record = page.locator('[data-slot="school-record"]');
    await record.getByRole('button', { name: /사업장/ }).click();
    await page.getByRole('radio', { name: /솔향유통/ }).click();
    await expect(page).toHaveURL(/firm=21/);
    await expect(record).toContainText('넣은 공고 5건 중');
    await expect(page.locator('[data-slot="school-table"] thead')).toContainText('솔향유통');
  });

  test('내 값과 낙찰 값 단추는 주소에 보기를 싣고 넣은 공고마다 차이를 %p로 적는다', async ({
    page
  }) => {
    await open(page, 1366);
    const past = page.locator('[data-slot="school-past"]');
    await past.getByRole('radio', { name: '내 값과 낙찰 값' }).click();
    await expect(page).toHaveURL(/plot=gap/);
    await expect(
      past.getByRole('group', { name: '지난 공고 범례' }).getByText('차이', { exact: true })
    ).toBeVisible();
    await expect(past.locator('svg text').filter({ hasText: /%p$/ }).first()).toBeVisible();
  });

  test('지난 공고 크게 보기는 같은 띠·범례로 판을 채우고 작게 보기로 닫힌다', async ({ page }) => {
    await open(page, 1366);
    const past = page.locator('[data-slot="school-past"]');
    await past.getByRole('button', { name: '크게 보기' }).click();
    await expect(page).toHaveURL(/big=1/);
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: /지난 공고$/ })).toBeVisible();
    await expect(dialog.getByRole('radio', { name: '내 값과 낙찰 값' })).toBeVisible();
    await expect(dialog.getByRole('group', { name: '지난 공고 범례' })).toBeVisible();
    await dialog.getByRole('button', { name: '작게 보기' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page).not.toHaveURL(/big=1/);
  });

  test('지난 공고 크게 보기에서 확대하면 범례의 낙찰 건수를 보이는 기간 안에서 다시 센다', async ({
    page
  }) => {
    await open(page, 1366);
    await page
      .locator('[data-slot="school-past"]')
      .getByRole('button', { name: '크게 보기' })
      .click();
    const dialog = page.getByRole('dialog');
    const award = dialog
      .getByRole('group', { name: '지난 공고 범례' })
      .getByRole('button', { name: '낙찰 값' });
    const before = (await award.textContent()) ?? '';
    await dialog
      .getByRole('group', { name: '방향키로 점을 옮기면 공고마다 낙찰 값을 읽어 줘요' })
      .focus();
    for (let step = 0; step < 4; step += 1) await page.keyboard.press('+');
    for (let step = 0; step < 10; step += 1) await page.keyboard.press('Shift+ArrowLeft');
    await expect(dialog.locator('[data-slot="chart-expand-range"]')).toContainText('확대 중');
    await expect(award).not.toHaveText(before);
    await dialog.getByRole('button', { name: '전체 보기' }).click();
    await expect(award).toHaveText(before);
  });

  test('화면 안 그림의 전국 낙찰 옅은 점은 기본 꺼져 있고 범례에서 켜면 그림 뒤에 canvas가 깔린다', async ({
    page
  }) => {
    await open(page, 1366);
    const past = page.locator('[data-slot="school-past"]');
    const toggle = past
      .getByRole('group', { name: '지난 공고 범례' })
      .getByRole('button', { name: '전국 낙찰' });
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await expect(past.locator('[data-slot="plot-haze"]')).toHaveCount(0);
    const read = page.waitForRequest((request) => request.url().includes('/analysis/award-points'));
    await toggle.click();
    await read;
    await expect(page).toHaveURL(/bg=on/);
    await expect(past.locator('[data-slot="plot-haze"]')).toHaveCount(1);
    await expect(toggle).toContainText('48,000건');
  });

  test('크게 보기 판은 전국 낙찰을 기본으로 켜고, 품목을 고르면 요청 query와 건수 글이 바뀌며 그림은 밀리지 않고 닫으면 거름이 사라진다', async ({
    page
  }) => {
    await open(page, 1366);
    const past = page.locator('[data-slot="school-past"]');
    await past.getByRole('button', { name: '크게 보기' }).click();
    const dialog = page.getByRole('dialog', { name: /지난 공고$/ });
    await expect(dialog.locator('[data-slot="plot-haze"]')).toHaveCount(1);
    await expect(
      dialog
        .getByRole('group', { name: '지난 공고 범례' })
        .getByRole('button', { name: '전국 낙찰' })
    ).toHaveAttribute('aria-pressed', 'true');
    const frame = dialog.locator('[data-slot="plot-haze"]');
    const before = await frame.boundingBox();
    await dialog.getByRole('button', { name: /^전국 낙찰: 전체/ }).click();
    const filter = page.locator('[data-slot="national-filter"]');
    // 걸린 수가 상한(2만)을 넘을 때만 고르게 뽑았다고 말한다.
    await expect(filter).toContainText('전국 낙찰 점은 48,000건 중 20,000건만 그렸어요');
    // 1366에서 품목 아홉 칸이 판을 내리지 않고 다 보인다.
    await expect(filter.getByRole('checkbox', { name: /품목 제한 없는 공고/ })).toBeInViewport();
    const read = page.waitForRequest(
      (request) =>
        request.url().includes('/analysis/award-points') &&
        new URL(request.url()).searchParams.getAll('items').includes('육류') &&
        new URL(request.url()).searchParams.getAll('include').includes('monthly')
    );
    await filter.getByRole('checkbox', { name: /육류/ }).click();
    await read;
    await expect(page).toHaveURL(/bgi=/);
    // 육류만 고르면 상한 아래라 모두 그리고 건수만 말한다.
    await expect(filter).toContainText('낙찰 13,482건');
    await expect(filter).not.toContainText('만 그렸어요');
    await page.keyboard.press('Escape');
    await expect(dialog.getByRole('button', { name: /^전국 낙찰: 육류/ })).toBeVisible();
    await expect(dialog.getByRole('group', { name: '품목별 낙찰 값 가운데 범례' })).toContainText(
      '전국 육류 낙찰 값 가운데'
    );
    await expect(dialog.locator('[data-slot="school-past-trends"] polyline').first()).toBeVisible();
    // 품목 범례 칸은 처음부터 자리를 잡아 두어 그림이 밀리지 않는다(§9.6).
    expect((await frame.boundingBox())?.y).toBe(before?.y);
    await dialog.getByRole('button', { name: '작게 보기' }).click();
    await expect(dialog).toHaveCount(0);
    // 거름은 판 안에서만 산다 — 닫으면 주소에서 사라지고 화면 안 그림의 전국 낙찰은 기본(끔) 그대로다.
    await expect(page).not.toHaveURL(/bgi=|bgr=|bgp=/);
    await expect(
      past.getByRole('group', { name: '지난 공고 범례' }).getByRole('button', { name: '전국 낙찰' })
    ).toHaveAttribute('aria-pressed', 'false');
  });

  test('지난 공고 그림 세로 위 끝은 +0.3%p로 서고 넘는 공고는 그림 위 문장으로 세며 크게 보기에서 확대해도 위 끝은 그대로다', async ({
    page
  }) => {
    await open(page, 1366);
    const past = page.locator('[data-slot="school-past"]');
    await expect(levels(past)).toHaveText(['+0.1%p', '+0.2%p', '+0.3%p']);
    await expect(
      past.locator('svg text', { hasText: /하한선보다 0\.3%p 넘게 낙찰된/ })
    ).toHaveCount(1);
    await past.getByRole('button', { name: '크게 보기' }).click();
    const dialog = page.getByRole('dialog', { name: /지난 공고$/ });
    const overflow = dialog.locator('svg text', { hasText: /하한선보다 0\.3%p 넘게 낙찰된/ });
    await expect(overflow).toHaveCount(1);
    await dialog
      .getByRole('group', { name: '방향키로 점을 옮기면 공고마다 낙찰 값을 읽어 줘요' })
      .focus();
    for (let step = 0; step < 4; step += 1) await page.keyboard.press('+');
    for (let step = 0; step < 10; step += 1) await page.keyboard.press('Shift+ArrowLeft');
    await expect(levels(dialog)).toHaveText(['+0.1%p', '+0.2%p', '+0.3%p']);
    // 확대한 기간 안에는 위 끝을 넘게 낙찰된 공고가 없어 문장을 비운다(자리는 그림 위 여백이라 그림이 밀리지 않는다).
    await expect(overflow).toHaveCount(0);
  });

  test('지난 공고 점 그림은 방향키로 점을 옮겨 공고마다 낙찰 값을 읽어 준다', async ({ page }) => {
    await open(page, 1366);
    const plot = page.getByRole('group', {
      name: '방향키로 점을 옮기면 공고마다 낙찰 값을 읽어 줘요'
    });
    await plot.focus();
    await page.keyboard.press('Home');
    await expect(plot.locator('[aria-live="polite"]')).toContainText('낙찰 값');
  });
});

test.describe('지난 1년 공고가 없는 학교', () => {
  test.use({ storageState: signedInStorageState('127.0.0.1', `${OWNER_SESSION_COOKIE_PREFIX}3`) });

  for (const width of [1366, 2560] as const) {
    test(`${width}폭에서 빈 그림·표 대신 한 덩이를 두고 빈 표 칸 없이 큰 열과 오른쪽 열만 세운다`, async ({
      page
    }) => {
      await page.route('**/api/auth/get-session', (route) => route.fulfill({ json: null }));
      await page.setViewportSize({ width, height: 1000 });
      await page.goto(`/organizations/${EMPTY_SCHOOL_ID}`);
      await expect(page.getByRole('heading', { name: '율하새봄초등학교', level: 1 })).toBeVisible();
      await expect(page.locator('[data-slot="school-past-empty"]')).toContainText(
        '지난 1년 개찰한 공고가 없어요'
      );
      await expect(page.locator('[data-slot="school-table"]')).toHaveCount(0);
      await expect(page.locator('[data-slot="school-record"]')).toHaveCount(0);
      // 큰 열과 오른쪽 열 사이에 빈 표 칸이 남지 않는다 — 두 판이 판 사이 간격(16)만큼 떨어진다.
      const gap = await page.evaluate(() => {
        const main = document.querySelector('.school-main')?.getBoundingClientRect();
        const rail = document.querySelector('.school-rail')?.getBoundingClientRect();
        return main === undefined || rail === undefined ? -1 : rail.left - main.right;
      });
      if (width >= 2560) expect(gap).toBeLessThanOrEqual(16);
      expect(await documentOverflow(page)).toBeLessThanOrEqual(0);
    });
  }
});

test.describe('없는 학교', () => {
  test.use({ storageState: signedInStorageState('127.0.0.1', `${OWNER_SESSION_COOKIE_PREFIX}2`) });

  test('숫자가 아닌 학교 주소와 없는 학교는 같은 셸 안에서 없는 학교로 표시한다', async ({
    page
  }) => {
    for (const id of ['진영대창초', '999']) {
      await page.goto(`/organizations/${encodeURIComponent(id)}`);
      await expect(page.getByRole('heading', { name: '찾는 화면이 없어요' })).toBeVisible();
      await expect(page.getByRole('navigation', { name: '주 메뉴' })).toBeVisible();
    }
  });
});
