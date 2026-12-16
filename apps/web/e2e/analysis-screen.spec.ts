/**
 * @module 책임: 심화 분석 내 지역·전국 탭(#928)이 사업장 1곳·3곳·10곳 계정에서 레일·판·지도를 그리는지, 화면 공통 검사(콘솔 오류 0·계산된 초록
 * 0·32 숫자 하나)를 지키는지, 지역을 고르면 주소와 판이 바뀌는지, 지도를 키보드로 옮기고 고를 수 있는지, 옛 `/floor`가 새 화면으로 가는지
 * 검사한다. 자료는 fixture 서버의 합성 경남 표본이다.
 */
import { expect, test } from '@playwright/test';

import {
  collectConsoleErrors,
  expectNoComputedGreen,
  expectOneAnswerNumber
} from './support/screen-checks';
import { OWNER_SESSION_COOKIE_PREFIX, signedInStorageState } from './support/session-fixture';

const WIDTHS = [400, 1366, 1920, 3840] as const;

// 셸의 provider 세션 hook이 `/api/auth/get-session`을 읽는다. fixture 서버는 provider 경로를 재현하지 않아 404가 콘솔 오류로 남으므로
// 로그인 주체 없음(null)으로 답한다(work-screen과 같은 처리). 화면은 canonical 세션 계약(fixture)으로 열린다.
test.beforeEach(async ({ page }) => {
  await page.route('**/api/auth/get-session', (route) => route.fulfill({ json: null }));
});

for (const owner of [1, 3, 10] as const) {
  test.describe(`사업장 ${owner}곳 계정`, () => {
    test.use({
      storageState: signedInStorageState('127.0.0.1', `${OWNER_SESSION_COOKIE_PREFIX}${owner}`)
    });

    test('내 지역 탭이 레일·답 숫자·내 성적·열린 공고를 그리고 화면 공통 검사를 지킨다', async ({
      page
    }) => {
      const consoleErrors = collectConsoleErrors(page);
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto('/analysis');
        await expect(
          page.getByRole('heading', { name: '경남 김해시 제한', level: 2 })
        ).toBeVisible();
        await expect(page.getByRole('link', { name: /김해시 제한/ }).first()).toHaveAttribute(
          'aria-current',
          'true'
        );
        await expect(page.getByRole('heading', { name: '이 지역 내 성적' })).toBeVisible();
        await expect(page.getByRole('heading', { name: '지금 열린 공고' })).toBeVisible();
        await expectOneAnswerNumber(page);
        await expectNoComputedGreen(page);
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
        ).toBeLessThanOrEqual(0);
      }
      // 사업장이 한 곳이면 고를 것이 없어 사업장 칸을 두지 않는다.
      await expect(page.getByRole('button', { name: /사업장 전체/ })).toHaveCount(
        owner === 1 ? 0 : 1
      );
      consoleErrors.expectNone();
    });

    test('전국 탭이 지도·시도 표·시군구 표를 그리고 화면 공통 검사를 지킨다', async ({ page }) => {
      const consoleErrors = collectConsoleErrors(page);
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto('/analysis/national');
        await expect(page.getByRole('group', { name: /시도별 공고 지도/ })).toBeVisible();
        // 주소에 시도가 없으면 내 지역의 시도(경남)를 먼저 편다.
        await expect(page.getByRole('heading', { name: '경남 시군구' })).toBeVisible();
        await expectOneAnswerNumber(page);
        await expectNoComputedGreen(page);
      }
      consoleErrors.expectNone();
    });
  });
}

test.describe('고름과 이동', () => {
  test.use({ storageState: signedInStorageState('127.0.0.1', `${OWNER_SESSION_COOKIE_PREFIX}3`) });

  test('레일에서 지역을 고르면 주소에 지역이 실리고 판이 그 지역으로 바뀐다', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 900 });
    await page.goto('/analysis');
    await page
      .getByRole('link', { name: /양산시 제한/ })
      .first()
      .click();
    await expect(page).toHaveURL(/r=4903/);
    await expect(page.getByRole('heading', { name: '경남 양산시 제한', level: 2 })).toBeVisible();
  });

  test('분포 그림은 탭 정지 하나이고 방향키로 막대와 내 점을 짚어 팁 글을 읽어 준다', async ({
    page
  }) => {
    await page.setViewportSize({ width: 1366, height: 900 });
    await page.goto('/analysis');
    const chart = page.getByRole('group', { name: /낙찰 값 분포 그래프예요\. 방향키로/ });
    // ECharts는 그림이 보일 때 받아 그린다. 그려지기 전의 방향키는 짚을 것이 없다.
    await expect(chart.locator('svg')).toBeVisible();
    await chart.focus();
    await page.keyboard.press('Home');
    const live = page.locator('figure [aria-live="polite"]');
    await expect(live).toContainText('하한선보다');
    // 막대와 점은 가로 순서로 섞여 있다. 내 점(`… 넣은 값`)에 닿을 때까지 오른쪽으로 옮긴다.
    for (let step = 0; step < 80; step += 1) {
      if ((await live.textContent())?.includes('내 값')) break;
      await page.keyboard.press('ArrowRight');
    }
    await expect(live).toContainText('내 값');
    await expect(page.locator('[data-slot="tooltip-content"]')).toContainText('내 값');
  });

  test('누적 곡선 탭을 고르면 주소에 보기가 실리고 방향키로 자리를 짚어 낙찰 몫을 읽어 준다', async ({
    page
  }) => {
    await page.setViewportSize({ width: 1366, height: 900 });
    await page.goto('/analysis');
    await page.getByRole('tab', { name: '누적 곡선' }).click();
    await expect(page).toHaveURL(/chart=curve/);
    const curve = page.getByRole('group', { name: /누적 곡선 그래프예요/ });
    await curve.focus();
    await page.keyboard.press('Home');
    await expect(curve.locator('[aria-live="polite"]')).toContainText('이상에서 낙찰');
    await expect(page.locator('[data-slot="tooltip-content"]')).toContainText('낙찰 공고');
  });

  test('지도는 탭 정지 하나이고 화살표로 시도를 옮겨 Enter로 고르면 시군구 표가 바뀐다', async ({
    page
  }) => {
    await page.setViewportSize({ width: 1366, height: 900 });
    await page.goto('/analysis/national');
    const map = page.getByRole('group', { name: /시도별 공고 지도/ });
    await expect(map.locator('[tabindex="0"]')).toHaveCount(1);
    await map.locator('[tabindex="0"]').focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    // 탭 정지는 고른 시도(내 지역의 경남)이고, 다음 칸은 공고 많은 순으로 그다음인 대구다.
    await expect(page.getByRole('heading', { name: '대구 시군구' })).toBeVisible();
    await expect(page).toHaveURL(/sido=2200/);
    await expect(map.getByRole('button', { name: /대구/ })).toHaveAttribute('aria-pressed', 'true');
  });

  test('시도 전체 제한 링크처럼 주소에 시도가 실려 오면 그 시도를 펼친 채로 연다', async ({
    page
  }) => {
    // 내 지역 시도(경남)가 아닌 시도도 주소대로 펼친다.
    await page.goto('/analysis/national?sido=1000');
    await expect(page.getByRole('heading', { name: '서울 시군구' })).toBeVisible();
    await page.goto('/analysis/national?sido=4900');
    await expect(page.getByRole('heading', { name: '경남 시군구' })).toBeVisible();
    await expect(
      page.getByText('시도 전체로 참가를 제한한 공고 · 위 숫자에는 넣지 않았어요')
    ).toBeVisible();
  });

  test('옛 하한선 자리 주소는 심화 분석 내 지역 탭으로 영구 이동한다', async ({ page }) => {
    const response = await page.request.get('/floor', { maxRedirects: 0 });
    expect(response.status()).toBe(308);
    expect(response.headers()['location']).toBe('/analysis');
  });
});
