/**
 * @module 책임: 심화 분석 내 지역·전국 탭(#928)이 사업장 1곳·3곳·10곳 계정에서 레일·판·지도를 그리는지, 화면 공통 검사(콘솔 오류 0·계산된 초록
 * 0·32 숫자 하나)를 지키는지, 지역을 고르면 주소와 판이 바뀌는지, 지도를 키보드로 옮기고 고를 수 있는지, 옛 `/floor`가 새 화면으로 가는지
 * 검사한다. 자료는 fixture 서버의 합성 경남 표본이다.
 */
import { expect, test } from '@playwright/test';

import { hydrated } from './support/hydrated';
import {
  collectConsoleErrors,
  expectNoComputedGreen,
  expectOneAnswerNumber
} from './support/screen-checks';
import { OWNER_SESSION_COOKIE_PREFIX, signedInStorageState } from './support/session-fixture';
import { slowDevice } from './support/slow-device';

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
        // 처음 여는 지역은 사업장이 가장 많은 시군구다(core9) — 시도 전체 줄이 아니다.
        const title = page.getByRole('heading', { name: /^경남 .+ 제한$/, level: 2 });
        await expect(title).toBeVisible();
        const area = ((await title.textContent()) ?? '').replace(/^경남 /, '');
        await expect(page.getByRole('link', { name: area }).first()).toHaveAttribute(
          'aria-current',
          'true'
        );
        await expect(page.getByRole('link', { name: /^지역 상세 / })).toBeVisible();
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
        await expect(page.getByRole('group', { name: /시도별 낙찰 공고 지도/ })).toBeVisible();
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

  test('누적 곡선 단추를 고르면 주소에 보기가 실리고 방향키로 자리를 짚어 낙찰 몫을 읽어 준다', async ({
    page
  }) => {
    await page.setViewportSize({ width: 1366, height: 900 });
    await page.goto('/analysis');
    await page.getByRole('radio', { name: '누적 곡선' }).click();
    await expect(page).toHaveURL(/chart=curve/);
    const curve = page.getByRole('group', { name: /누적 곡선 그래프예요/ });
    await curve.focus();
    await page.keyboard.press('Home');
    await expect(curve.locator('[aria-live="polite"]')).toContainText('하한선');
    await expect(page.locator('[data-slot="tooltip-content"]')).toContainText('하한선');
  });

  test('크게 보기는 주소에 열림을 싣고, 끌어 확대한 뒤 Esc 한 번은 확대를 풀고 두 번째는 판을 닫아 단추로 초점을 돌린다', async ({
    page
  }) => {
    await page.setViewportSize({ width: 1366, height: 900 });
    await page.goto('/analysis');
    const open = page.getByRole('button', { name: '크게 보기' });
    await open.click();
    await expect(page).toHaveURL(/big=1/);
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: /낙찰 값$/ })).toBeVisible();
    // 판 안에도 화면과 같은 범례가 서고, 확대 전에는 축소·전체 보기를 누를 수 없다.
    await expect(dialog.getByRole('group', { name: '낙찰 값 분포 범례' })).toBeVisible();
    await expect(dialog.getByRole('button', { name: '전체 보기' })).toBeDisabled();
    await expect(dialog.getByRole('button', { name: '축소' })).toBeDisabled();
    const range = dialog.locator('[data-slot="chart-expand-range"]');
    await expect(range).toHaveText(/^하한선보다 /);
    const layer = dialog.locator('[data-slot="zoom-layer"]');
    await expect(layer.locator('svg').first()).toBeVisible();
    const box = await layer.boundingBox();
    if (box === null) throw new Error('그림 칸 없음');
    await page.mouse.move(box.x + box.width * 0.3, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.6, box.y + box.height / 2, { steps: 5 });
    await page.mouse.up();
    await expect(range).toContainText('확대 중');
    await expect(dialog.getByRole('button', { name: '전체 보기' })).toBeEnabled();
    // 확대 중 Esc는 확대부터 풀므로 작게 보기 툴팁에 단축키를 적지 않는다.
    await expect(dialog.getByRole('button', { name: '작게 보기' })).toHaveAttribute(
      'title',
      '작게 보기'
    );
    await page.keyboard.press('Escape');
    await expect(range).not.toContainText('확대 중');
    await expect(dialog.getByRole('status')).toHaveText('확대를 풀었어요');
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(page).not.toHaveURL(/big=1/);
    await expect(open).toBeFocused();
  });

  test('크게 보기 판 안 그림 위 그냥 휠은 확대하고, 마우스 Ctrl+휠은 막지 않아 브라우저 글자 키우기에 돌려주며, 트랙패드 핀치는 확대한다', async ({
    page
  }) => {
    await page.setViewportSize({ width: 1366, height: 900 });
    await page.goto('/analysis?big=1');
    const dialog = page.getByRole('dialog');
    const range = dialog.locator('[data-slot="chart-expand-range"]');
    const layer = dialog.locator('[data-slot="zoom-layer"]');
    await expect(layer.locator('svg').first()).toBeVisible();
    // 마우스 Ctrl+휠(한 칸 100px, 정수)은 기본 동작을 막지 않는다. page 확대 배율은 잴 수 없으니 막지 않았는지와 확대가 없는지를 본다.
    const wheel = (init: { readonly ctrlKey: boolean; readonly deltaY: number }) =>
      layer.evaluate((element, options) => {
        const rect = element.getBoundingClientRect();
        return element.dispatchEvent(
          new WheelEvent('wheel', {
            bubbles: true,
            cancelable: true,
            clientX: rect.left + rect.width / 2,
            clientY: rect.top + rect.height / 2,
            ...options
          })
        );
      }, init);
    expect(await wheel({ ctrlKey: true, deltaY: -100 })).toBe(true);
    await expect(range).not.toContainText('확대 중');
    // 트랙패드 핀치(작은 소수 Ctrl+휠)는 가로채 확대한다.
    expect(await wheel({ ctrlKey: true, deltaY: -12.5 })).toBe(false);
    await expect(range).toContainText('확대 중');
    await dialog.getByRole('button', { name: '전체 보기' }).click();
    await expect(range).not.toContainText('확대 중');
    // 판이 화면을 덮어 내릴 페이지가 없으므로 그림 위 그냥 휠이 확대한다.
    const box = await layer.boundingBox();
    if (box === null) throw new Error('그림 칸 없음');
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, -300);
    await expect(range).toContainText('확대 중');
  });

  test('크게 보기는 그림에 초점이 있을 때 +·- 키로 넓히고 좁히고 Shift+→로 옮기며, 띠의 확대·축소·전체 보기 단추로도 같은 일을 한다', async ({
    page
  }) => {
    await page.setViewportSize({ width: 1366, height: 900 });
    await page.goto('/analysis?big=1');
    const dialog = page.getByRole('dialog');
    const range = dialog.locator('[data-slot="chart-expand-range"]');
    const plot = dialog.getByRole('group', { name: /분포 그래프예요/ });
    await expect(dialog.locator('[data-slot="zoom-layer"] svg').first()).toBeVisible();
    await plot.focus();
    await page.keyboard.press('+');
    await expect(range).toContainText('확대 중');
    const zoomed = await range.textContent();
    await page.keyboard.press('Shift+ArrowRight');
    await expect(range).not.toHaveText(zoomed ?? '');
    await page.keyboard.press('-');
    await expect(range).not.toContainText('확대 중');
    // 그냥 방향키는 막대·점 짚기 그대로다.
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('[data-slot="tooltip-content"]')).toBeVisible();
    await expect(range).not.toContainText('확대 중');

    await dialog.getByRole('button', { name: '확대' }).click();
    await expect(range).toContainText('확대 중');
    await dialog.getByRole('button', { name: '축소' }).click();
    await expect(range).not.toContainText('확대 중');
    await dialog.getByRole('button', { name: '확대' }).click();
    const reset = dialog.getByRole('button', { name: '전체 보기' });
    await reset.click();
    await expect(range).not.toContainText('확대 중');
    // 누르고 나면 누를 수 없게 되지만 초점은 그 단추에 남는다.
    await expect(reset).toBeDisabled();
    await expect(reset).toBeFocused();
  });

  test('크게 보기에서 그림을 짚은 채 Esc를 누르면 짚기만 풀리고, 다음 Esc가 확대를, 그다음이 판을 닫는다', async ({
    page
  }) => {
    await page.setViewportSize({ width: 1366, height: 900 });
    await page.goto('/analysis?big=1');
    const dialog = page.getByRole('dialog');
    const range = dialog.locator('[data-slot="chart-expand-range"]');
    const plot = dialog.getByRole('group', { name: /분포 그래프예요/ });
    await expect(dialog.locator('[data-slot="zoom-layer"] svg').first()).toBeVisible();
    await plot.focus();
    await page.keyboard.press('+');
    await page.keyboard.press('ArrowRight');
    const tip = page.locator('[data-slot="tooltip-content"]');
    await expect(tip).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(tip).toHaveCount(0);
    await expect(range).toContainText('확대 중');
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(range).not.toContainText('확대 중');
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  });

  for (const device of ['보통', '느린'] as const)
    test(`${device} 기기에서 크게 보기 안에서 바꾼 보기·기간은 닫아도 화면에 남고, 닫은 뒤 뒤로 가기 한 번이면 앞 화면으로 간다`, async ({
      page
    }) => {
      if (device === '느린') await slowDevice(page);
      await page.setViewportSize({ width: 1366, height: 900 });
      await page.goto('/analysis/national');
      await page.goto('/analysis');
      await page.getByRole('button', { name: '크게 보기' }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('radio', { name: '누적 곡선' }).click();
      await expect(page).toHaveURL(/chart=curve/);
      await dialog.getByRole('radio', { name: '지난 6달' }).click();
      await expect(page).toHaveURL(/period=6m/);
      await dialog.getByRole('button', { name: '작게 보기' }).click();
      await expect(dialog).toHaveCount(0);
      await expect(page).toHaveURL(/chart=curve/);
      await expect(page).toHaveURL(/period=6m/);
      await expect(page).not.toHaveURL(/big=1/);
      await expect(page.getByRole('group', { name: /누적 곡선 그래프예요/ })).toBeVisible();
      await page.goBack();
      await expect(page).toHaveURL(/\/analysis\/national$/);
    });

  test('크게 보기의 기간 단추를 바꾸면 주소 기간이 바뀌고 판 안 범례의 낙찰 건수가 다시 세어진다', async ({
    page
  }) => {
    await page.setViewportSize({ width: 1366, height: 900 });
    await page.goto('/analysis');
    await page.getByRole('button', { name: '크게 보기' }).click();
    const dialog = page.getByRole('dialog');
    const award = dialog.getByRole('group', { name: '낙찰 값 분포 범례' }).getByText(/건$/).first();
    const before = await award.textContent();
    await dialog.getByRole('radio', { name: '지난 6달' }).click();
    await expect(page).toHaveURL(/period=6m/);
    await expect(dialog).toBeVisible();
    await expect(award).not.toHaveText(before ?? '');
  });

  test('크게 보기는 뒤로 가기로 닫히고 주소로 바로 열린다', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 900 });
    await page.goto('/analysis');
    await page.getByRole('button', { name: '크게 보기' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.goto('/analysis?big=1&chart=curve');
    await expect(
      page.getByRole('dialog').getByRole('group', { name: /누적 곡선 그래프예요/ })
    ).toBeVisible();
  });

  test('느린 기기에서 크게 보기를 열자마자 뒤로 가도 판이 닫히고, 다시 열 수 있다', async ({
    page
  }) => {
    await slowDevice(page);
    await page.setViewportSize({ width: 1366, height: 900 });
    await page.goto('/analysis');
    const enlarge = page.getByRole('button', { name: '크게 보기' });
    await hydrated(enlarge);
    await enlarge.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page).toHaveURL(/\/analysis$/);
    await enlarge.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page).toHaveURL(/big=1/);
  });

  test('지도는 탭 정지 하나이고 화살표로 시도를 옮겨 Enter로 고르면 시군구 표가 바뀐다', async ({
    page
  }) => {
    await page.setViewportSize({ width: 1366, height: 900 });
    await page.goto('/analysis/national');
    const map = page.getByRole('group', { name: /시도별 낙찰 공고 지도/ });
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
    await expect(page.getByText('시도 전체를 연 공고 · 위 숫자에는 포함되지 않아요')).toBeVisible();
  });

  test('옛 하한선 자리 주소는 심화 분석 내 지역 탭으로 영구 이동한다', async ({ page }) => {
    const response = await page.request.get('/floor', { maxRedirects: 0 });
    expect(response.status()).toBe(308);
    expect(response.headers()['location']).toBe('/analysis');
  });
});
