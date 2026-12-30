/**
 * @module 책임: 심화 분석 지역 상세(#930)가 사업장 1곳·3곳 계정과 네 폭에서 머리·요약·점 그림·달마다·표·오른쪽 칸을 그리는지, 화면 공통 검사
 * (콘솔 오류 0·계산된 초록 0·32 숫자 하나)를 지키는지, 조건을 바꾸면 주소와 숫자가 바뀌는지, 50건 아래 지역은 `–`와 공고 표인지, 공고 0
 * 지역은 빈 화면인지, 전국·내 지역 탭으로 가는 링크가 이어지는지 검사한다. 자료는 fixture 서버의 합성 김해시 표본이다.
 */
import { expect, test } from '@playwright/test';

import { hydrated } from './support/hydrated';
import {
  collectConsoleErrors,
  expectNoComputedGreen,
  expectOneAnswerNumber
} from './support/screen-checks';
import { OWNER_SESSION_COOKIE_PREFIX, signedInStorageState } from './support/session-fixture';

const GIMHAE = '/analysis/areas/4901';
const WIDTHS = [400, 1366, 1920, 3840] as const;

test.beforeEach(async ({ page }) => {
  await page.route('**/api/auth/get-session', (route) => route.fulfill({ json: null }));
});

for (const owner of [1, 3] as const) {
  test.describe(`사업장 ${owner}곳 계정`, () => {
    test.use({
      storageState: signedInStorageState('127.0.0.1', `${OWNER_SESSION_COOKIE_PREFIX}${owner}`)
    });

    test('지역 상세가 머리·요약·점 그림·달마다·표·오른쪽 칸을 그리고 화면 공통 검사를 지킨다', async ({
      page
    }) => {
      const consoleErrors = collectConsoleErrors(page);
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(GIMHAE);
        await expect(
          page.getByRole('heading', { name: '경남 김해시 제한 공고', level: 2 })
        ).toBeVisible();
        const crumbs = page.getByRole('navigation', { name: '현재 위치' });
        await expect(crumbs.getByRole('link', { name: '전국' })).toHaveAttribute(
          'href',
          '/home?open=national'
        );
        // 시도 이름은 갈 곳이 없어 글자다.
        await expect(crumbs.locator('a')).toHaveCount(1);
        await expect(crumbs.getByText('경남', { exact: true })).toBeVisible();
        // 첫 그림은 낙찰 값 분포 막대이고(core9), 점 그림은 보기 분절로 고른다.
        await expect(page.getByRole('group', { name: /^낙찰 값 분포 그래프예요/ })).toBeVisible();
        await page.getByRole('radio', { name: '점 그림' }).click();
        await expect(
          page.getByRole('group', { name: '방향키로 점을 옮기면 공고마다 낙찰 값을 읽어 줘요' })
        ).toBeVisible();
        await expect(
          page.getByRole('heading', { name: '달마다 공고 수와 낙찰 값 가운데' })
        ).toBeVisible();
        await expect(page.getByRole('heading', { name: '이 지역 학교' })).toBeVisible();
        // 좁은 폭에서 숨는 열은 머리와 몸통이 함께 숨어 줄마다 칸 수가 머리와 같다.
        const schoolTable = page.getByRole('table', { name: /이 지역 학교별 공고 수/ });
        const headCells = await schoolTable.locator('thead th:visible').count();
        const bodyCells = await schoolTable
          .locator('tbody tr:visible')
          .first()
          .locator('th:visible, td:visible')
          .count();
        expect(bodyCells).toBe(headCells);
        await expect(page.getByRole('heading', { name: '낙찰 업체' })).toBeVisible();
        await expect(page.getByRole('heading', { name: '같은 시도 다른 지역' })).toBeVisible();
        await expect(page.getByRole('heading', { name: '이 지역에서 내 성적' })).toBeVisible();
        await expectOneAnswerNumber(page);
        await expectNoComputedGreen(page);
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
        ).toBeLessThanOrEqual(0);
      }
      consoleErrors.expectNone();
    });
  });
}

test.describe('조건·이동·상태', () => {
  test.use({ storageState: signedInStorageState('127.0.0.1', `${OWNER_SESSION_COOKIE_PREFIX}3`) });

  test('낙찰 업체 표는 내 사업장 줄을 빼지 않고 `내 사업장` 표지를 단다', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 900 });
    await page.goto(GIMHAE);
    const row = page
      .getByRole('list', { name: '낙찰 업체' })
      .getByRole('listitem')
      .filter({ hasText: '여우비축산' });
    await expect(row).toBeVisible();
    await expect(row.getByText('내 사업장')).toBeVisible();
  });

  test('조건 판에서 하한율을 고르면 주소에 실리고 숫자가 그 조건으로 바뀐다', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 900 });
    await page.goto(GIMHAE);
    await page.getByRole('button', { name: '지난 12달' }).click();
    await page.getByRole('radio', { name: /88\.000%/ }).click();
    await expect(page).toHaveURL(/floor=88\.000/);
    await expect(page.getByRole('button', { name: '지난 12달 · 하한율 88%' })).toBeVisible();
    await expect(page.getByRole('heading', { name: /공고 398건/ })).toBeVisible();
  });

  test('분포 그림은 탭 정지 하나이고 방향키로 막대와 내 점을 짚어 팁 글을 읽어 준다', async ({
    page
  }) => {
    await page.setViewportSize({ width: 1366, height: 900 });
    await page.goto(GIMHAE);
    const chart = page.getByRole('group', { name: /낙찰 값 분포 그래프예요\. 방향키로/ });
    // ECharts는 그림이 보일 때 받아 그린다. 그려지기 전의 방향키는 짚을 것이 없다.
    await expect(chart.locator('svg')).toBeVisible();
    await chart.focus();
    await page.keyboard.press('Home');
    const live = page.locator('figure [aria-live="polite"]');
    await expect(live).toContainText('하한선보다');
    // 막대와 점은 가로 순서로 섞여 있다. 내 점(`… 내 값`)에 닿을 때까지 오른쪽으로 옮긴다.
    for (let step = 0; step < 80; step += 1) {
      if ((await live.textContent())?.includes('내 값')) break;
      await page.keyboard.press('ArrowRight');
    }
    await expect(live).toContainText('내 값');
    await expect(page.locator('[data-slot="tooltip-content"]')).toContainText('내 값');
  });

  test('50건 아래 지역은 숫자 대신 `–`와 까닭, 그림 대신 공고 표다', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 900 });
    await page.goto('/analysis/areas/4911');
    await expect(
      page.getByRole('heading', { name: '경남 남해군 제한 공고', level: 2 })
    ).toBeVisible();
    await expect(
      page.getByText('공고가 35건이라 가운데 값을 보여 드리지 않아요. 50건부터 보여 드려요.')
    ).toBeVisible();
    await expect(page.getByRole('table', { name: /이 지역 낙찰 공고/ })).toBeVisible();
    await expect(
      page.getByRole('group', { name: '방향키로 점을 옮기면 공고마다 낙찰 값을 읽어 줘요' })
    ).toHaveCount(0);
  });

  test('공고가 한 건도 없는 지역은 빈 화면과 같은 시도 다른 지역을 둔다', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 900 });
    await page.goto('/analysis/areas/4999');
    await expect(page.getByText('이 기간에 올라온 공고가 없어요')).toBeVisible();
    await expect(page.getByRole('heading', { name: '같은 시도 다른 지역' })).toBeVisible();
  });

  test('없는 지역과 숫자가 아닌 id는 심화 분석 틀 안의 찾는 화면 없음이다', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 900 });
    for (const id of ['999999', 'gimhae']) {
      await page.goto(`/analysis/areas/${id}`);
      await expect(
        page.getByRole('heading', { name: '찾는 화면이 없어요', level: 2 })
      ).toBeVisible();
    }
  });

  test('같은 시도 다른 지역을 누르면 그 지역 상세로 간다', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 900 });
    await page.goto(GIMHAE);
    await page.getByRole('link', { name: /양산시 제한/ }).click();
    await expect(page).toHaveURL(/\/analysis\/areas\/4903$/);
    await expect(
      page.getByRole('heading', { name: '경남 양산시 제한 공고', level: 2 })
    ).toBeVisible();
  });

  test('크게 보기 판을 열면 전국 낙찰 옅은 점이 켜지고 확대 단추가 선다', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 900 });
    await page.goto(GIMHAE);
    await page.getByRole('radio', { name: '점 그림' }).click();
    await page.getByRole('button', { name: '크게 보기' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: '전국 낙찰', exact: false })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await expect(dialog.getByRole('button', { name: '확대' })).toBeVisible();
  });
});

test.describe('옛 심화 분석 주소(#1509)', () => {
  test.use({
    storageState: signedInStorageState('127.0.0.1', `${OWNER_SESSION_COOKIE_PREFIX}1`)
  });

  const MOVED = [
    ['/analysis?r=4901', '/analysis/areas/4901'],
    ['/analysis?r=4901&period=6m', '/analysis/areas/4901?period=6m'],
    ['/analysis', '/home'],
    ['/analysis?r=abc', '/home'],
    ['/analysis/national?sido=4900', '/home?sido=4900'],
    ['/analysis/today', '/home'],
    ['/floor', '/home']
  ] as const;

  test('옛 주소는 한 번에 새 자리로 영구 이동한다', async ({ page }) => {
    for (const [from, to] of MOVED) {
      const response = await page.request.get(from, { maxRedirects: 0 });
      expect(response.status(), from).toBe(308);
      expect(response.headers()['location'], from).toBe(to);
    }
  });

  test('지역 상세의 링크는 옛 주소를 가리키지 않고 전국은 홈의 전국 현황판을 연다', async ({
    page
  }) => {
    await page.goto('/analysis/areas/4901');
    const main = page.locator('#main-content');
    await expect(main.getByRole('link', { name: '전국', exact: true })).toBeVisible();
    const hrefs = await main
      .getByRole('link')
      .evaluateAll((links) => links.map((link) => link.getAttribute('href') ?? ''));
    expect(hrefs.filter((href) => /^\/(?:floor|analysis(?!\/areas\/))/u.test(href))).toEqual([]);
    const other = main.getByRole('link', { name: '전국에서 다른 지역 보기 ›' });
    await hydrated(other);
    await other.click();
    // 개발 서버는 홈을 처음 열 때 그 자리에서 컴파일하므로 주소가 바뀌기까지 기본 대기보다 오래 걸릴 수 있다.
    await expect(page).toHaveURL(/\/home\?open=national$/, { timeout: 30_000 });
  });

  test('로그인하지 않고 옛 주소로 오면 로그인 뒤 돌아갈 곳이 새 자리다', async ({ browser }) => {
    const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const page = await context.newPage();
    await page.goto('/analysis?r=4901');
    await expect(page).toHaveURL(/\/login\?next=/);
    expect(new URL(page.url()).searchParams.get('next')).toBe('/analysis/areas/4901');
    await page.goto('/analysis/today');
    await expect(page).toHaveURL(/\/login\?next=%2Fhome$/);
    await context.close();
  });
});
