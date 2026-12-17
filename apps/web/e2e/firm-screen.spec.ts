/**
 * @module 책임: 업체 화면 플래그를 연 web에서(#1005) 머리 찾기 판이 두 글자부터 업체 다섯 줄과 `업체 N곳 모두 보기`를 보이고 모두 보기가 업체 찾기
 * 결과로 가는지, 업체 찾기가 이름 같은 업체를 먼저 묶고 업체 상세로 이어지는지, 업체 상세가 폭 넷(400·1366·1920·3840)에서 콘솔 오류·초록 없이 답
 * 숫자 하나로 서고 넣은 공고 표가 20줄과 모두 보기로 열리는지, 가져간 업체의 내 사업장을 빼지 않고 표지로 두는지 검사한다. 자료는 fixture
 * 서버의 합성 표본이다(`firm-fixture`).
 */
import { expect, test, type Page } from '@playwright/test';

import { FIXTURE_FIRM_ID, FIXTURE_FIRM_NAME } from './support/firm-fixture';
import { FIXTURE_SCHOOL_ID } from './support/organization-ledger-fixture';
import {
  collectConsoleErrors,
  expectNoComputedGreen,
  expectOneAnswerNumber
} from './support/screen-checks';

const WIDTHS = [400, 1366, 1920, 3840] as const;

async function documentOverflow(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

async function prepare(page: Page, width: number) {
  // 셸의 provider 세션 hook이 `/api/auth/get-session`을 읽는다. fixture 서버가 재현하지 않아 로그인하지 않은 답(null)을 준다.
  await page.route('**/api/auth/get-session', (route) => route.fulfill({ json: null }));
  await page.setViewportSize({ width, height: width >= 3840 ? 2160 : width <= 400 ? 860 : 900 });
}

test.describe('머리 찾기 업체 묶음', () => {
  test('한 글자에는 업체를 찾지 않고 두 글자부터 업체 다섯 줄과 모두 보기가 서며 모두 보기는 업체 찾기 결과로 간다', async ({
    page
  }) => {
    const console = collectConsoleErrors(page);
    await prepare(page, 1366);
    await page.goto(`/organizations/${FIXTURE_SCHOOL_ID}`);
    await expect(page.getByRole('heading', { name: '진영대창초등학교', level: 1 })).toBeVisible();
    await page.waitForLoadState('networkidle');
    const box = page.getByRole('combobox', { name: '메뉴·학교·업체·지역 찾기' });
    await box.click();
    const panel = page.locator('[data-slot="combobox-content"]');
    await box.fill('가');
    await expect(panel.getByText('두 글자부터 학교·업체·지역·공고번호를 찾아요.')).toBeVisible();
    await expect(panel.getByRole('option', { name: /모두 보기/ })).toHaveCount(0);
    await box.fill('가람');
    const all = panel.getByRole('option', { name: '업체 12곳 모두 보기' });
    await expect(all).toBeVisible();
    await expect(panel.getByRole('option', { name: /^가람/ })).toHaveCount(5);
    await all.click();
    await expect(page).toHaveURL(/\/firms\?q=%EA%B0%80%EB%9E%8C$/u);
    await expect(page.getByRole('heading', { name: '업체 찾기', level: 1 })).toBeVisible();
    console.expectNone();
  });
});

test.describe('업체 찾기', () => {
  test('이름 같은 업체를 먼저 묶고 찾은 수를 답 숫자로 보이며 업체 이름은 업체 상세로 간다', async ({
    page
  }) => {
    const console = collectConsoleErrors(page);
    await prepare(page, 1366);
    await page.goto('/firms?q=%EA%B0%80%EB%9E%8C');
    const table = page.locator('[data-slot="firm-results-table"]');
    await expect(table.getByRole('rowheader', { name: '이름 같은 업체 1곳' })).toBeVisible();
    await expect(table.locator('[data-firm-row]')).toHaveCount(12);
    await expect(page.locator('[data-slot="firm-search-answer"]')).toContainText('12곳');
    await expectOneAnswerNumber(page);
    await expectNoComputedGreen(page);
    await table.getByRole('link', { name: FIXTURE_FIRM_NAME }).click();
    await expect(page).toHaveURL(new RegExp(`/firms/${FIXTURE_FIRM_ID}$`, 'u'));
    await expect(page.getByRole('heading', { name: FIXTURE_FIRM_NAME, level: 1 })).toBeVisible();
    console.expectNone();
  });

  test('오늘 찾기 횟수를 다 쓰면 결과 대신 내일 다시 찾으라고 말한다', async ({ page }) => {
    await prepare(page, 1366);
    await page.goto('/firms?q=%ED%9A%9F%EC%88%98%EB%81%9D');
    await expect(page.getByText('오늘은 더 찾을 수 없어요')).toBeVisible();
  });
});

test.describe('업체 상세', () => {
  for (const width of WIDTHS) {
    test(`${width}폭 업체 상세는 콘솔 오류·초록 없이 답 숫자 하나로 서고 문서를 옆으로 밀지 않는다`, async ({
      page
    }) => {
      const console = collectConsoleErrors(page);
      await prepare(page, width);
      await page.goto(`/firms/${FIXTURE_FIRM_ID}`);
      await expect(page.getByRole('heading', { name: FIXTURE_FIRM_NAME, level: 1 })).toBeVisible();
      await page.waitForLoadState('networkidle');
      await expect(page.locator('[data-slot="firm-values"] svg[role="img"]')).toBeVisible();
      await expectNoComputedGreen(page);
      await expectOneAnswerNumber(page);
      expect(await documentOverflow(page)).toBeLessThanOrEqual(0);
      console.expectNone();
    });
  }

  test('넣은 공고 표는 처음 20줄이고 모두 보기로 전부 열리며 낙찰만 탭이 줄을 거른다', async ({
    page
  }) => {
    await prepare(page, 1366);
    await page.goto(`/firms/${FIXTURE_FIRM_ID}`);
    const bids = page.locator('[data-slot="firm-bids"]');
    await expect(bids.locator('[data-firm-bid]')).toHaveCount(20);
    await bids.getByRole('button', { name: '249건 모두 보기' }).click();
    await expect(bids.locator('[data-firm-bid]')).toHaveCount(249);
    await bids.getByRole('tab', { name: /낙찰만/ }).click();
    await expect(bids.locator('[data-firm-bid]')).toHaveCount(3);
  });

  test('가져간 업체 목록은 내 사업장을 빼지 않고 사업장 이름과 표지로 둔다', async ({ page }) => {
    await prepare(page, 1366);
    await page.goto(`/firms/${FIXTURE_FIRM_ID}`);
    const winners = page.locator('[data-slot="firm-winners"]');
    await expect(winners.getByRole('listitem')).toHaveCount(5);
    await expect(winners.getByRole('listitem').nth(1)).toContainText('사업장 1');
    await expect(winners.getByRole('listitem').nth(1)).toContainText('내 사업장');
    await expect(winners.getByText('청솔식품')).toHaveCount(0);
  });

  test('보는 범위 칩은 주소를 바꾸고 고른 칩을 현재로 알린다', async ({ page }) => {
    await prepare(page, 1366);
    await page.goto(`/firms/${FIXTURE_FIRM_ID}`);
    const bundles = page.getByRole('navigation', { name: '낙찰 방식과 하한율 묶음' });
    await expect(bundles.getByRole('link', { name: /88\.000% 249건/ })).toHaveAttribute(
      'aria-current',
      'page'
    );
    await bundles.getByRole('link', { name: /모든 묶음/ }).click();
    await expect(page).toHaveURL(new RegExp(`/firms/${FIXTURE_FIRM_ID}\\?bundle=all$`, 'u'));
  });

  test('없는 업체 ID는 없는 화면이다', async ({ page }) => {
    await prepare(page, 1366);
    await page.goto('/firms/999999');
    await expect(page.locator('[data-slot="firms-not-found"]')).toBeVisible();
  });
});
