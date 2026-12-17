/**
 * @module 책임: 위 머리 찾기 칸(#938)이 PC 폭에서 칸 아래 판(메뉴 묶음·찾기 결과·글쇠 안내)으로, 1024 아래 폭에서 `찾기` 단추의 화면 덮는 판으로
 * 열리는지, Ctrl K가 칸에 초점만 주는지, 방향키·Enter로 고른 곳의 숫자 id 주소로 가는지, 375~7680 폭에서 콘솔 오류·초록·가로 넘침 없이 서는지
 * 검사한다. 자료는 fixture 서버의 합성 표본이다.
 */
import { expect, test, type Page } from '@playwright/test';

import { FIXTURE_SCHOOL_ID } from './support/organization-ledger-fixture';
import { collectConsoleErrors, expectNoComputedGreen } from './support/screen-checks';
import { OWNER_SESSION_COOKIE_PREFIX, signedInStorageState } from './support/session-fixture';

// 이 스위트의 web은 업체 화면 플래그를 연 web이라 칸 이름에 업체가 든다(#1005). 닫힌 web의 이름은 firm-pages-closed가 본다.
const SEARCH_NAME = '메뉴·학교·업체·지역 찾기';

async function open(page: Page, width: number) {
  await page.route('**/api/auth/get-session', (route) => route.fulfill({ json: null }));
  await page.setViewportSize({ width, height: width >= 3840 ? 2160 : 900 });
  await page.goto(`/organizations/${FIXTURE_SCHOOL_ID}`);
  await expect(page.getByRole('heading', { name: '진영대창초등학교', level: 1 })).toBeVisible();
  // 글쇠 듣기는 hydration 뒤에 붙는다. 그 전에 누른 Ctrl K는 브라우저 기본 동작으로 간다.
  await page.waitForLoadState('networkidle');
}

async function documentOverflow(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

for (const businesses of [1, 10] as const) {
  test.describe(`사업장 ${businesses}곳 계정`, () => {
    test.use({
      storageState: signedInStorageState('127.0.0.1', `${OWNER_SESSION_COOKIE_PREFIX}${businesses}`)
    });

    for (const width of [1366, 2560, 7680] as const) {
      test(`${width}폭 칸 아래 판은 칸 오른쪽 끝에 맞춰 560 폭으로 열리고 화면을 옆으로 밀지 않는다`, async ({
        page
      }) => {
        const console = collectConsoleErrors(page);
        await open(page, width);
        const box = page.getByRole('combobox', { name: SEARCH_NAME });
        await box.click();
        const panel = page.locator('[data-slot="combobox-content"]');
        await expect(panel.getByRole('option', { name: '내 공고' })).toBeVisible();
        // 사장님 화면 fixture 세션은 운영자라 운영 묶음이 서고, 사업장이 둘 이상이면 내 사업장 줄이 선다(#1019).
        await expect(panel.getByRole('option', { name: '할 일' })).toBeVisible();
        await expect(panel.getByRole('option', { name: `${businesses}곳 모두 보기` })).toHaveCount(
          businesses > 1 ? 1 : 0
        );
        await box.fill('김해');
        await expect(panel.getByRole('option')).toHaveCount(6);
        const field = await page.locator('[data-slot="workspace-search"]').boundingBox();
        const sheet = await panel.boundingBox();
        expect(sheet?.width).toBe(560);
        expect(
          Math.abs((sheet?.x ?? 0) + (sheet?.width ?? 0) - ((field?.x ?? 0) + (field?.width ?? 0)))
        ).toBeLessThanOrEqual(1);
        await expectNoComputedGreen(page);
        expect(await documentOverflow(page)).toBeLessThanOrEqual(0);
        console.expectNone();
      });
    }

    test('375폭은 칸 대신 찾기 단추가 화면 덮는 판을 열고 닫으면 단추로 초점이 돌아온다', async ({
      page
    }) => {
      const console = collectConsoleErrors(page);
      await open(page, 375);
      await expect(page.getByRole('combobox', { name: SEARCH_NAME })).toBeHidden();
      const trigger = page.getByRole('button', { name: '찾기' });
      await trigger.click();
      const dialog = page.getByRole('dialog', { name: '찾기' });
      await expect(dialog).toBeVisible();
      const input = dialog.getByRole('combobox', { name: SEARCH_NAME });
      await expect(input).toBeFocused();
      await input.fill('김해');
      await expect(dialog.getByRole('option')).toHaveCount(6);
      expect(await documentOverflow(page)).toBeLessThanOrEqual(0);
      await dialog.getByRole('button', { name: '닫기' }).click();
      await expect(dialog).toBeHidden();
      await expect(trigger).toBeFocused();
      console.expectNone();
    });
  });
}

test.describe('내 계정 메뉴', () => {
  test.use({ storageState: signedInStorageState('127.0.0.1', `${OWNER_SESSION_COOKIE_PREFIX}1`) });

  test('가운데 명령 창 대신 내 계정 메뉴의 한 줄로 화면 모드를 바꾼다', async ({ page }) => {
    await open(page, 1366);
    await page.getByRole('button', { name: '계정 메뉴' }).click();
    await page.getByRole('menuitem', { name: '다크 모드로 바꾸기' }).click();
    await expect(page.locator('html')).toHaveClass(/dark/u);
  });
});

test.describe('키보드', () => {
  test.use({ storageState: signedInStorageState('127.0.0.1', `${OWNER_SESSION_COOKIE_PREFIX}1`) });

  test('Ctrl K는 칸에 초점만 주고 방향키·Enter로 고른 학교의 숫자 id 주소로 간다', async ({
    page
  }) => {
    await open(page, 1366);
    await page.keyboard.press('Control+k');
    const box = page.getByRole('combobox', { name: SEARCH_NAME });
    await expect(box).toBeFocused();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.keyboard.type('김해');
    await expect(page.getByRole('option')).toHaveCount(6);
    // 지역 한 줄 다음이 첫 학교(42)다. 결과가 붙을 때 첫 줄이 미리 골라질 수 있어 그 학교가 골라질 때까지 내린다.
    const school = page.getByRole('option', { name: /김해진영대창초등학교/u });
    for (
      let step = 0;
      step < 3 && (await school.getAttribute('data-highlighted')) === null;
      step += 1
    ) {
      await page.keyboard.press('ArrowDown');
    }
    await expect(school).toHaveAttribute('data-highlighted', '');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(new RegExp(`/organizations/${FIXTURE_SCHOOL_ID}$`, 'u'));
  });

  test('Esc는 판을 닫고 공고번호 여섯 자리는 열린 공고 줄을 낸다', async ({ page }) => {
    await open(page, 1366);
    const box = page.getByRole('combobox', { name: SEARCH_NAME });
    await box.click();
    await box.fill('706941');
    await expect(page.getByRole('option', { name: /E261215-706941-0/u })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(box).toHaveAttribute('aria-expanded', 'false');
  });
});
