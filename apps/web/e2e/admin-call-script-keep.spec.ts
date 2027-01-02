/**
 * @module 책임: 통화 대본을 고치는 동안 메뉴 이동, 뒤로 가기, 이어 누르기, 늦은 저장 때문에 고치던 것을 잃거나 모르는 사이 저장되지 않는 일이 없는지 브라우저에서
 * 검사한다(#1693).
 */
import { operatorCallScriptV1Operations } from '@eatbid/contracts/api/v1/operator';
import { expect, test, type Page } from '@playwright/test';

import {
  AS_CALLER,
  button,
  CALL_LIST,
  main,
  pressUntil,
  toast
} from './support/operator-call/pages';
import { item, openEditor, saveByOther, spoken } from './support/operator-call/script-pages';
import { FIRST_SCRIPT } from './support/operator-call/script';

test.use(AS_CALLER);

// 대본은 가짜 서버가 기억한다. 다음 시험과 다음 파일이 처음 상태에서 시작하게 되돌린다.
test.afterEach(async ({ request }, testInfo) => {
  await request.post(`${testInfo.config.metadata.fixtureOrigin}/__reset`);
});

const CALL_SCRIPT_PATH = operatorCallScriptV1Operations.setOperatorCallScript.openApiPath;
const menu = (page: Page) => page.getByRole('navigation', { name: '운영 메뉴' });

/** 대본 저장을 시험이 놓아줄 때까지 서버에 보내지 않는다. */
async function holdSave(page: Page) {
  const { promise, resolve } = Promise.withResolvers<'save' | 'fail'>();
  const sent = Promise.withResolvers<void>();
  await page.route(`**${CALL_SCRIPT_PATH}`, async (route) => {
    if (route.request().method() === 'GET') return route.continue();
    sent.resolve();
    if ((await promise) === 'save') return route.continue();
    await route.fulfill({
      status: 503,
      contentType: 'application/problem+json',
      body: '{}'
    });
  });
  return { sent: sent.promise, release: resolve };
}

/** 뒤로 가면 전화할 곳이 나오게, 그 화면의 단추로 대본을 연다. */
async function openEditorFromList(page: Page) {
  await openEditor(page, async () => {
    await page.goto('/admin/firms');
    await main(page).getByRole('link', { name: '통화 대본' }).click();
  });
}

test('고친 대본이 있으면 메뉴로 나가기 전에 묻고, 그만두면 누른 화면으로 간다', async ({
  page
}) => {
  await openEditor(page);
  await spoken(page, 1).fill('저장하지 않은 글이에요');
  await menu(page).getByRole('link', { name: '업체' }).click();
  const asking = page.getByRole('alertdialog', { name: '고친 대본을 저장하지 않았어요' });
  await pressUntil(asking.getByRole('button', { name: '계속 고치기' }), () =>
    expect(asking).toBeHidden({ timeout: 500 })
  );
  await expect(spoken(page, 1)).toHaveValue('저장하지 않은 글이에요');

  await menu(page).getByRole('link', { name: '업체' }).click();
  await pressUntil(asking.getByRole('button', { name: '저장하지 않고 그만두기' }), () =>
    expect(asking).toBeHidden({ timeout: 500 })
  );
  await expect(page).toHaveURL(CALL_LIST);
});

test('대본을 저장하는 사이 메뉴를 누르면 묻지 않고, 저장한 뒤 그 화면으로 간다', async ({
  page
}) => {
  await openEditor(page);
  await spoken(page, 1).fill('저장하며 나가는 글이에요');
  const saving = await holdSave(page);
  await button(page, '저장').click();
  await saving.sent;
  await expect(button(page, '저장')).toHaveAttribute('aria-busy', 'true');
  await menu(page).getByRole('link', { name: '업체' }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(page).toHaveURL(/\/admin\/firms\/script$/u);
  saving.release('save');
  await expect(page).toHaveURL(CALL_LIST);
  await openEditor(page);
  await expect(spoken(page, 1)).toHaveValue('저장하며 나가는 글이에요');
});

test('대본을 저장하는 사이 뒤로 간 뒤 저장하지 못하면 알림으로 알리고, 돌아가면 고친 글이 남아 있다', async ({
  page
}) => {
  await openEditorFromList(page);
  await spoken(page, 1).fill('떠나기 전에 고친 글이에요');
  const saving = await holdSave(page);
  await button(page, '저장').click();
  await saving.sent;
  await page.goBack();
  await expect(page).toHaveURL(CALL_LIST);

  saving.release('fail');
  await expect(toast(page)).toContainText('통화 대본을 저장하지 못했어요');
  await page.goForward();
  await expect(spoken(page, 1)).toHaveValue('떠나기 전에 고친 글이에요');
});

test('대본을 저장하는 사이 뒤로 갔는데 다른 담당자가 먼저 고쳤으면 알림으로 알리고, 돌아가면 어느 대본을 남길지 묻는다', async ({
  page
}) => {
  await openEditorFromList(page);
  await spoken(page, 1).fill('떠나기 전에 고친 글이에요');
  const saving = await holdSave(page);
  await button(page, '저장').click();
  await saving.sent;
  await page.goBack();
  await expect(page).toHaveURL(CALL_LIST);

  await saveByOther(page, '다른 담당자가 먼저 저장한 글이에요');
  saving.release('save');
  await expect(toast(page)).toContainText('그사이 다른 담당자가 대본을 고쳤어요');
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await page.goForward();
  await expect(
    page.getByRole('alertdialog', { name: '고치는 사이에 대본이 바뀌었어요' })
  ).toBeVisible();
});

test('대본을 저장하는 사이 메뉴를 누르고 뒤로 가면, 저장한 뒤 그 메뉴로 데려가지 않는다', async ({
  page
}) => {
  await openEditorFromList(page);
  await spoken(page, 1).fill('저장하며 뒤로 가는 글이에요');
  const saving = await holdSave(page);
  await button(page, '저장').click();
  await saving.sent;
  await menu(page).getByRole('link', { name: '고객' }).click();
  await page.goBack();
  await expect(page).toHaveURL(CALL_LIST);

  const saved = page.waitForResponse(
    (response) => response.request().method() === 'PUT' && response.url().endsWith(CALL_SCRIPT_PATH)
  );
  saving.release('save');
  expect((await saved).ok()).toBe(true);
  await page.waitForTimeout(1000);
  await expect(page).toHaveURL(CALL_LIST);
});

test('명령 검색으로 나가려다 남으면 적던 칸에서 이어 적는다', async ({ page }) => {
  await openEditor(page);
  await spoken(page, 1).fill('저장하지 않은 글이에요');
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox', { name: '명령 검색어' }).fill('고객');
  await page.keyboard.press('Enter');
  const asking = page.getByRole('alertdialog', { name: '고친 대본을 저장하지 않았어요' });
  await expect(asking).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(asking).toBeHidden();
  await expect(spoken(page, 1)).toBeFocused();
});

for (const width of [390, 1366])
  test(`${width}px에서 대본의 빼기를 두 번 눌러도 한 항목만 빠지고, 그 자리에서 되돌리면 고치기 전과 같다`, async ({
    page
  }) => {
    await page.setViewportSize({ width, height: 768 });
    await openEditor(page);
    const replies = page.getByRole('button', { name: /^빼기 \d+번 답$/u });
    await expect(replies).toHaveCount(FIRST_SCRIPT.replies.length);
    await item(page, '1번 답').getByRole('button', { name: '빼기 1번 답' }).dblclick();
    await expect(replies).toHaveCount(FIRST_SCRIPT.replies.length - 1);
    await expect(
      item(page, '1번 답').getByRole('textbox', { name: '답', exact: true })
    ).toHaveValue(FIRST_SCRIPT.replies[1]!.text);

    // 알림으로 띄우면 휴대폰에서 저장 단추를 덮는다.
    await button(page, '저장').click({ trial: true, timeout: 2000 });
    await pressUntil(button(page, '되돌리기 1번 답'), () =>
      expect(button(page, '되돌리기 1번 답')).toBeHidden({ timeout: 500 })
    );
    await expect(replies).toHaveCount(FIRST_SCRIPT.replies.length);
    // 고친 것이 없으니 묻지 않고 닫힌다.
    await button(page, '그만두기').click();
    await expect(button(page, '고치기')).toBeFocused();
  });
