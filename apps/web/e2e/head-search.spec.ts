/**
 * @module 책임: 위 머리 찾기(#938·#1326, PDR-0041)가 PC 폭에서 화면 위 가운데 판으로, 1024 아래 폭에서 화면을 덮는 판으로 열리는지, 여닫을 때 뒤 화면이
 * 움직이지 않고 초점이 연 자리로 돌아오는지, 방향키·Enter로 고른 곳의 숫자 id 주소로 가는지, 한글을 조합하는 동안에도 찾는지, 최근 찾은 것이
 * 계정별로 남는지, 375~7680 폭에서 콘솔 오류·초록·가로 넘침 없이 서는지 검사한다. 자료는 fixture 서버의 합성 표본이다.
 */
import { expect, test, type Page } from '@playwright/test';

import { menuGroups } from '../src/shell/layout/nav-config';
import { hydrated } from './support/hydrated';
import { FIXTURE_SCHOOL_ID } from './support/organization-ledger-fixture';
import { collectConsoleErrors, expectNoComputedGreen } from './support/screen-checks';
import { OWNER_SESSION_COOKIE_PREFIX, signedInStorageState } from './support/session-fixture';

// 이 스위트의 web은 업체 화면 플래그를 연 web이라 칸 이름에 업체가 든다(#1005). 닫힌 web의 이름은 firm-pages-closed가 본다.
const SEARCH_NAME = '학교·업체·지역·공고번호 찾기';
const FIELD_NAME = '학교·업체·공고번호 찾기';

async function open(page: Page, width: number) {
  await page.route('**/api/auth/get-session', (route) => route.fulfill({ json: null }));
  await page.setViewportSize({ width, height: width >= 3840 ? 2160 : 900 });
  await page.goto(`/organizations/${FIXTURE_SCHOOL_ID}`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.waitForLoadState('networkidle');
  // 글쇠 듣기는 hydration 뒤의 effect에서 붙고, 그 전에 누른 Ctrl K는 브라우저 기본 동작으로 간다. 느린 러너에서는 요청이 멎고도 늦게 붙는다(#1343). 계정까지 읽은
  // 칸에 React가 붙은 것을 보고, 밀린 effect까지 끝나 브라우저가 쉴 때를 기다린다. 375 폭에서는 칸이 숨어 있어 역할이 아니라 자리로 찾는다.
  await hydrated(page.locator('[data-slot="workspace-search"]', { hasText: FIELD_NAME }));
  await page.evaluate(() => new Promise((resolve) => requestIdleCallback(resolve)));
}

async function documentOverflow(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

/** 머리와 본문이 놓인 자리다. 판을 여닫아도 같아야 한다. */
async function pageLayout(page: Page) {
  return page.evaluate(() => ({
    scroll: window.scrollY,
    boxes: [...document.querySelectorAll('header, #main-content, #main-content > *')].map(
      (element) => {
        const { x, y, width } = element.getBoundingClientRect();
        return [x, y, width];
      }
    )
  }));
}

function searchPanel(page: Page) {
  const dialog = page.getByRole('dialog', { name: '찾기' });
  return { dialog, box: dialog.getByRole('combobox', { name: SEARCH_NAME }) };
}

async function openWithField(page: Page) {
  await page.getByRole('button', { name: FIELD_NAME }).click();
  const panel = searchPanel(page);
  await expect(panel.box).toBeFocused();
  return panel;
}

for (const businesses of [1, 10] as const) {
  test.describe(`사업장 ${businesses}곳 계정`, () => {
    test.use({
      storageState: signedInStorageState('127.0.0.1', `${OWNER_SESSION_COOKIE_PREFIX}${businesses}`)
    });

    for (const width of [1366, 2560, 7680] as const) {
      test(`${width}폭 판은 화면 위 가운데에 640×600 비율로 열리고 여닫아도 뒤 화면이 움직이지 않는다`, async ({
        page
      }) => {
        const console = collectConsoleErrors(page);
        await open(page, width);
        const before = await pageLayout(page);
        const { dialog, box } = await openWithField(page);
        await expect(dialog.getByRole('option', { name: '내 공고' })).toBeVisible();
        // 사장님 화면 fixture 세션은 운영자라 운영 묶음이 서고, 사업장이 둘 이상이면 내 사업장 줄이 선다(#1019).
        await expect(dialog.getByRole('option', { name: '할 일' })).toBeVisible();
        await expect(dialog.getByRole('option', { name: `${businesses}곳 모두 보기` })).toHaveCount(
          businesses > 1 ? 1 : 0
        );
        await box.fill('김해');
        await expect(dialog.getByRole('option')).toHaveCount(6);
        // 여는 움직임이 끝난 자리를 잰다. 넓은 화면은 글자 크기 단위(rem)가 함께 커진다.
        await expect
          .poll(async () => {
            const sheet = await dialog.boundingBox();
            const { rem, middle } = await page.evaluate(() => ({
              rem: Number.parseFloat(getComputedStyle(document.documentElement).fontSize),
              middle: document.documentElement.clientWidth / 2
            }));
            if (sheet === null) return null;
            return {
              width: Math.round((sheet.width / rem) * 16),
              height: Math.round((sheet.height / rem) * 16),
              top: Math.round((sheet.y / rem) * 16),
              centered: Math.abs(sheet.x + sheet.width / 2 - middle) <= 5
            };
          })
          .toEqual({ width: 640, height: 600, top: 8, centered: true });
        expect(await pageLayout(page)).toEqual(before);
        await expectNoComputedGreen(page);
        expect(await documentOverflow(page)).toBeLessThanOrEqual(0);
        // 판 밖을 누르면 닫히고 초점은 머리 칸으로 돌아온다.
        await page.mouse.click(20, 880);
        await expect(dialog).toBeHidden();
        await expect(page.getByRole('button', { name: FIELD_NAME })).toBeFocused();
        expect(await pageLayout(page)).toEqual(before);
        console.expectNone();
      });
    }

    test('375폭은 칸 대신 찾기 단추가 화면 덮는 판을 열고 닫으면 단추로 초점이 돌아온다', async ({
      page
    }) => {
      const console = collectConsoleErrors(page);
      await open(page, 375);
      await expect(page.getByRole('button', { name: FIELD_NAME })).toBeHidden();
      const trigger = page.getByRole('button', { name: '찾기', exact: true });
      await trigger.click();
      const { dialog, box } = searchPanel(page);
      await expect(box).toBeFocused();
      await expect
        .poll(async () => dialog.boundingBox())
        .toEqual({ x: 0, y: 0, width: 375, height: 900 });
      await box.fill('김해');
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

  test('Ctrl K로 열면 첫 결과가 골라져 있고 방향키·Enter로 고른 학교의 숫자 id 주소로 간다', async ({
    page
  }) => {
    await open(page, 1366);
    await page.keyboard.press('Control+k');
    const { dialog, box } = searchPanel(page);
    await expect(box).toBeFocused();
    await page.keyboard.type('김해');
    await expect(dialog.getByRole('option')).toHaveCount(6);
    await expect(dialog.getByRole('option', { name: /경남 김해시/u }).first()).toHaveAttribute(
      'data-highlighted',
      ''
    );
    await page.keyboard.press('ArrowDown');
    await expect(dialog.getByRole('option', { name: /김해가온초등학교/u })).toHaveAttribute(
      'data-highlighted',
      ''
    );
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(new RegExp(`/organizations/${FIXTURE_SCHOOL_ID}$`, 'u'));
    await expect(dialog).toBeHidden();
  });

  test('공고번호 여섯 자리는 열린 공고를 내고, 줄여서 모자라면 Enter가 아무 데도 가지 않으며 Esc가 판을 닫는다', async ({
    page
  }) => {
    await open(page, 1366);
    const { dialog, box } = await openWithField(page);
    await box.fill('123456');
    const auction = dialog.getByRole('option', { name: /E261215-123456-0/u });
    await expect(auction).toHaveAttribute('data-highlighted', '');
    const address = page.url();
    await page.keyboard.press('Backspace');
    await expect(
      dialog.getByRole('heading', { name: '공고번호는 여섯 자리부터 찾아요' })
    ).toBeVisible();
    await expect(dialog.locator('[role="option"][data-highlighted]')).toHaveCount(0);
    await page.keyboard.press('Enter');
    await expect(dialog).toBeVisible();
    expect(page.url()).toBe(address);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('button', { name: FIELD_NAME })).toBeFocused();
  });

  test('찾아본 짧은 번호로 되돌아와도 최근 찾은 줄이 골라지지 않아 Enter가 아무 데도 가지 않는다', async ({
    page
  }) => {
    await open(page, 1366);
    const { dialog, box } = await openWithField(page);
    await box.fill('김해');
    await dialog.getByRole('option', { name: /김해가온초등학교/u }).click();
    await expect(dialog).toBeHidden();
    await openWithField(page);
    await box.fill('');
    const short = dialog.getByRole('heading', { name: '공고번호는 여섯 자리부터 찾아요' });
    await page.keyboard.type('1234');
    await expect(short).toBeVisible();
    await page.keyboard.type('5');
    await expect(short).toBeVisible();
    await page.keyboard.press('Backspace');
    await expect(box).toHaveValue('1234');
    await expect(dialog.getByRole('option', { name: /김해가온초등학교/u })).toBeVisible();
    // 답이 이미 있는 글이라 늦게 그려진 다음에 봐야 골라진 줄이 드러난다.
    await page.waitForTimeout(300);
    await expect(dialog.locator('[role="option"][data-highlighted]')).toHaveCount(0);
    await page.keyboard.press('Enter');
    // 닫히는 중인 판도 잠깐 보인다. 이어서 친 글이 칸에 들어야 닫히지 않은 것이다.
    await page.keyboard.type('5');
    await expect(box).toHaveValue('12345');
  });

  test('Ctrl K로 열었다 Esc로 닫으면 보던 자리로 초점이 돌아간다', async ({ page }) => {
    await open(page, 1366);
    const seat = page
      .getByRole('navigation', { name: '주 메뉴' })
      .getByRole('link', { name: '홈', exact: true });
    await seat.focus();
    await page.keyboard.press('Control+k');
    const dialog = page.getByRole('dialog', { name: '찾기' });
    await expect(dialog.getByRole('combobox', { name: SEARCH_NAME })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(seat).toBeFocused();
  });

  test('한글을 조합하는 동안에도 결과를 내고 덜 친 낱자로는 결과 없음을 보이지 않는다', async ({
    page
  }) => {
    await open(page, 1366);
    const { dialog, box } = await openWithField(page);
    const cdp = await page.context().newCDPSession(page);
    const compose = (text: string) =>
      cdp.send('Input.imeSetComposition', { text, selectionStart: 1, selectionEnd: 1 });
    await compose('김');
    await cdp.send('Input.insertText', { text: '김' });
    await compose('ㅎ');
    await expect(box).toHaveValue('김ㅎ');
    await expect(dialog.getByRole('heading', { name: /검색 결과가 없어요/u })).toHaveCount(0);
    await compose('해');
    await expect(box).toHaveValue('김해');
    await expect(dialog.getByRole('option')).toHaveCount(6);
    // 결과를 본 뒤 조합을 끝내고 바로 누른 아래 화살표가 둘째 줄을 고른다.
    await cdp.send('Input.insertText', { text: '해' });
    await page.keyboard.press('ArrowDown');
    await expect(dialog.getByRole('option', { name: /김해가온초등학교/u })).toHaveAttribute(
      'data-highlighted',
      ''
    );
  });

  test('결과가 없으면 앞 두 글자로 다시 찾고 판은 닫히지 않는다', async ({ page }) => {
    await open(page, 1366);
    const { dialog, box } = await openWithField(page);
    await box.fill('가람없는곳');
    await dialog.getByRole('option', { name: '‘가람’으로 다시 찾기' }).click();
    await expect(box).toHaveValue('가람');
    await expect(box).toBeFocused();
    await expect(dialog.getByRole('option', { name: '업체 12곳 모두 보기' })).toBeVisible();
  });

  test('메뉴 묶음에 있는 화면이 모두 화면 바로 가기에 같은 차례로 나온다', async ({ page }) => {
    await open(page, 1366);
    const { dialog } = await openWithField(page);
    const rows = dialog.getByRole('group', { name: '화면 바로 가기' }).getByRole('option');
    await expect(rows.first()).toBeVisible();
    const shown = (await rows.allInnerTexts()).map((row) => row.trim());
    // 목록을 시험에 따로 적지 않고 nav-config에서 읽는다. 메뉴를 더하면 이 시험을 고치지 않아도 새 줄까지 본다. 운영자 묶음은 그 뒤에 붙는다.
    const titles = menuGroups.flatMap((group) => group.items.map((item) => item.title));
    expect(shown.slice(0, titles.length)).toEqual(titles);
  });

  test('결과가 있는 종류의 탭만 눌리고 누르면 그 종류만 보인다', async ({ page }) => {
    await open(page, 1366);
    const { dialog, box } = await openWithField(page);
    await box.fill('김해');
    await dialog.getByRole('tab', { name: '학교' }).click();
    await expect(dialog.getByRole('option')).toHaveCount(5);
    await expect(dialog.getByRole('tab', { name: '업체' })).toBeDisabled();
    await expect(dialog.getByRole('tabpanel', { name: '학교' })).toBeVisible();
    // 칸을 비우면 좁혀 둔 종류도 풀린다.
    await box.fill('');
    await box.fill('김해');
    await expect(dialog.getByRole('option')).toHaveCount(6);
  });

  test('고른 학교는 다음에 열 때 최근 찾은 것에 있고 모두 지우기로 없어진다', async ({ page }) => {
    await open(page, 1366);
    const { dialog, box } = await openWithField(page);
    await box.fill('김해');
    await dialog.getByRole('option', { name: /김해가온초등학교/u }).click();
    await expect(dialog).toBeHidden();
    await openWithField(page);
    await expect(
      dialog.getByRole('group', { name: '최근 찾은 것' }).getByRole('option')
    ).toHaveCount(1);
    await dialog.getByRole('button', { name: '모두 지우기' }).click();
    await expect(dialog.getByRole('group', { name: '최근 찾은 것' })).toHaveCount(0);
    await expect(dialog.getByRole('region', { name: '이렇게 찾아요' })).toBeVisible();
    await expect(box).toBeFocused();
  });
});
