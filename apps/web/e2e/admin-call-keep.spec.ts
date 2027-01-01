/**
 * @module 책임: 통화 결과와 통화 대본을 적는 동안 새로 고침, 메뉴 이동, 이어 누르기, 늦은 저장 때문에 적던 것을 잃거나 고르지 않은 것이 골라지지 않는지 브라우저에서
 * 검사한다(#1693).
 */
import {
  operatorCallScriptV1Operations,
  operatorFirmCallV1Operations
} from '@eatbid/contracts/api/v1/operator';
import { expect, test, type Page } from '@playwright/test';

import {
  AS_CALLER,
  button,
  CALL_LIST_PATH,
  callOf,
  pressUntil,
  result,
  startFirst
} from './support/operator-call/pages';
import { item, openEditor, spoken } from './support/operator-call/script-pages';
import { FIRST_SCRIPT } from './support/operator-call/script';

test.use(AS_CALLER);

// 통화와 대본은 가짜 서버가 기억한다. 다음 시험과 다음 파일이 처음 상태에서 시작하게 되돌린다.
test.afterEach(async ({ request }, testInfo) => {
  await request.post(`${testInfo.config.metadata.fixtureOrigin}/__reset`);
});

const CALL_LIST = /\/admin\/firms(\?firm=\d+)?$/u;
const CALL_SCRIPT_PATH = operatorCallScriptV1Operations.setOperatorCallScript.openApiPath;
const memo = (page: Page) => result(page).getByRole('textbox', { name: '한 줄 메모' });
const endCall = (page: Page) =>
  pressUntil(button(page, '통화 끝'), () => expect(result(page)).toBeVisible({ timeout: 500 }));

/** 통화 결과 저장을 시험이 놓아줄 때까지 서버에 보내지 않는다. */
async function holdResult(page: Page) {
  const { promise, resolve } = Promise.withResolvers<'save' | 'fail'>();
  const sent = Promise.withResolvers<void>();
  const path = operatorFirmCallV1Operations.recordOperatorCallResult.openApiPath;
  await page.route(new RegExp(`${path.replaceAll(/\{\w+\}/gu, '\\d+')}$`, 'u'), async (route) => {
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

test('적은 결과가 있을 때만 새로 고침 전에 브라우저가 묻는다', async ({ page }) => {
  const asked: string[] = [];
  page.on('dialog', async (dialog) => {
    asked.push(dialog.type());
    await dialog.accept();
  });
  await startFirst(page);
  await page.reload();
  await endCall(page);
  expect(asked).toEqual([]);

  await memo(page).fill('지어낸 메모');
  await page.reload();
  expect(asked).toEqual(['beforeunload']);
});

test('저장하는 동안에는 더 적히지 않고, 저장하지 못하면 적던 칸에서 이어 적는다', async ({
  page
}) => {
  await startFirst(page);
  await endCall(page);
  await result(page).getByRole('radio', { name: '나중에 다시' }).click();
  await memo(page).fill('첫 글');
  const saving = await holdResult(page);
  // 적던 칸에서 Enter를 누르면 목록으로 저장한다.
  await memo(page).press('Enter');
  await saving.sent;
  await page.keyboard.type(' 저장 중');
  await expect(memo(page)).toHaveValue('첫 글');

  saving.release('fail');
  // 알림으로 띄우면 휴대폰에서 다시 누를 단추를 덮는다.
  await expect(result(page).getByRole('alert')).toContainText('저장하지 못했어요');
  await expect(memo(page)).toBeFocused();
  await page.keyboard.type(' 이어서');
  await expect(memo(page)).toHaveValue('첫 글 이어서');
  await page.unrouteAll();
  await memo(page).press('Enter');
  await expect(page).toHaveURL(CALL_LIST);
});

test('저장하는 사이 뒤로 가면 결과만 저장하고 다음 업체의 통화를 시작하지 않는다', async ({
  page
}) => {
  const first = await startFirst(page);
  await endCall(page);
  await result(page).getByRole('radio', { name: '관심 없음' }).click();
  const starts: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().endsWith('/calls')) starts.push(request.url());
  });
  const saving = await holdResult(page);
  await result(page).getByRole('button', { name: '저장하고 다음 업체로' }).click();
  await saving.sent;
  await page.goBack();
  await expect(page).toHaveURL(CALL_LIST);

  const saved = page.waitForResponse((response) => response.url().endsWith('/result'));
  saving.release('save');
  expect((await saved).ok()).toBe(true);
  await expect(page.locator(`#main-content li[data-firm="${first}"]`)).toHaveCount(0);
  await expect(page).toHaveURL(CALL_LIST);
  expect(starts).toEqual([]);
});

test('다음 업체와 통화를 시작하는 사이 뒤로 가면 그 통화로 데려가지 않는다', async ({ page }) => {
  await startFirst(page);
  await endCall(page);
  await result(page).getByRole('radio', { name: '관심 없음' }).click();
  const held = Promise.withResolvers<void>();
  const sent = Promise.withResolvers<void>();
  await page.route(/\/firms\/\d+\/calls$/u, async (route) => {
    sent.resolve();
    await held.promise;
    await route.continue();
  });
  await result(page).getByRole('button', { name: '저장하고 다음 업체로' }).click();
  await sent.promise;
  await page.goBack();
  await expect(page).toHaveURL(CALL_LIST);

  const started = page.waitForResponse((response) => /\/firms\/\d+\/calls$/u.test(response.url()));
  const reread = page.waitForResponse(
    (response) => new URL(response.url()).pathname === CALL_LIST_PATH
  );
  held.resolve();
  expect((await started).ok()).toBe(true);
  await reread;
  await expect(page).toHaveURL(CALL_LIST);
});

test('차례를 잇달아 넘길 수 있고, 마지막 차례에 온 통화를 끝내는 단추까지 누르지는 않는다', async ({
  page
}) => {
  await startFirst(page);
  const at = (step: number) =>
    page.getByRole('heading', { name: `${step}. ${FIRST_SCRIPT.steps[step - 1]!.title}` });
  const { x, y, width, height } = (await button(page, '다음').boundingBox())!;
  const press = () => page.mouse.click(x + width / 2, y + height / 2);
  await press();
  await expect(at(2)).toBeVisible();
  // 바로 온 둘째 누름은 버리고, 그 뒤의 누름은 다시 듣는다.
  await page.waitForTimeout(300);
  await press();
  await page.waitForTimeout(300);
  await press();
  await expect(at(3)).toBeVisible();
  for (let again = 0; again < 3; again += 1) {
    await page.waitForTimeout(300);
    await press();
  }
  await expect(at(3)).toBeVisible();
  await expect(result(page)).toBeHidden();
});

for (const width of [390, 1366]) {
  test(`${width}px에서 단추를 두 번 눌러도 그 자리에 새로 온 단추는 눌리지 않는다`, async ({
    page
  }) => {
    await page.setViewportSize({ width, height: 768 });
    const id = await startFirst(page);
    await button(page, '다음').dblclick();
    await expect(
      page.getByRole('heading', { name: `2. ${FIRST_SCRIPT.steps[1]!.title}` })
    ).toBeVisible();

    await button(page, '통화 끝').dblclick();
    await expect(result(page)).toBeVisible();
    await pressUntil(button(page, '대본 보기'), () =>
      expect(result(page)).toBeHidden({ timeout: 500 })
    );

    await button(page, '시험 말 둘').click();
    await button(page, '나중에 다시').dblclick();
    await expect(result(page).getByRole('radio', { name: '나중에 다시' })).toBeChecked();
    await expect(result(page).getByRole('button', { pressed: true })).toHaveCount(0);
    await expect(page).toHaveURL(callOf(id));
  });
}

test('휴대폰에서는 번호를 눌러 전화하고, 결과를 고른 뒤 다시 걸어도 묻지 않는다', async ({
  page
}) => {
  const asked: string[] = [];
  page.on('dialog', async (dialog) => {
    asked.push(dialog.type());
    await dialog.accept();
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await startFirst(page);
  await endCall(page);
  await result(page).getByRole('radio', { name: '안 받음' }).click();
  const call = page.locator('#main-content a[href^="tel:"]');
  const box = (await call.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(36);
  expect(box.width).toBeGreaterThanOrEqual(100);
  await call.click();
  await page.waitForTimeout(500);
  expect(asked).toEqual([]);
  await expect(result(page).getByRole('radio', { name: '안 받음' })).toBeChecked();
});

test('고친 대본이 있으면 메뉴로 나가기 전에 묻고, 그만두면 누른 화면으로 간다', async ({
  page
}) => {
  await openEditor(page);
  const menu = page.getByRole('navigation', { name: '운영 메뉴' });
  await spoken(page, 1).fill('저장하지 않은 글이에요');
  await menu.getByRole('link', { name: '업체' }).click();
  const asking = page.getByRole('alertdialog', { name: '고친 대본을 저장하지 않았어요' });
  await pressUntil(asking.getByRole('button', { name: '계속 고치기' }), () =>
    expect(asking).toBeHidden({ timeout: 500 })
  );
  await expect(spoken(page, 1)).toHaveValue('저장하지 않은 글이에요');

  await menu.getByRole('link', { name: '업체' }).click();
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
  const held = Promise.withResolvers<void>();
  await page.route(`**${CALL_SCRIPT_PATH}`, async (route) => {
    await held.promise;
    await route.continue();
  });
  await button(page, '저장').click();
  await page
    .getByRole('navigation', { name: '운영 메뉴' })
    .getByRole('link', { name: '업체' })
    .click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(page).toHaveURL(/\/admin\/firms\/script$/u);
  held.resolve();
  await expect(page).toHaveURL(CALL_LIST);
  await openEditor(page);
  await expect(spoken(page, 1)).toHaveValue('저장하며 나가는 글이에요');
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
