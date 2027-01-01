/**
 * @module 책임: 통화 결과와 통화 대본을 적는 동안 새로 고침, 메뉴 이동, 이어 누르기, 늦은 저장 때문에 적던 것을 잃거나 고르지 않은 것이 골라지지 않는지 브라우저에서
 * 검사한다(#1693).
 */
import { operatorFirmCallV1Operations } from '@eatbid/contracts/api/v1/operator';
import { expect, test, type Page } from '@playwright/test';

import {
  AS_CALLER,
  button,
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

test('휴대폰에서는 번호를 눌러 전화하고, 누르는 자리가 손가락보다 작지 않다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await startFirst(page);
  const call = page.locator('#main-content a[href^="tel:"]');
  const box = (await call.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(36);
  expect(box.width).toBeGreaterThanOrEqual(100);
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

test('대본의 빼기를 두 번 눌러도 한 항목만 빠지고, 되돌리면 고치기 전과 같다', async ({ page }) => {
  await openEditor(page);
  const replies = page.getByRole('button', { name: /^빼기 \d+번 답$/u });
  await expect(replies).toHaveCount(FIRST_SCRIPT.replies.length);
  await item(page, '1번 답').getByRole('button', { name: '빼기 1번 답' }).dblclick();
  await expect(replies).toHaveCount(FIRST_SCRIPT.replies.length - 1);
  await expect(item(page, '1번 답').getByRole('textbox', { name: '답', exact: true })).toHaveValue(
    FIRST_SCRIPT.replies[1]!.text
  );

  await page.locator('[data-slot=toast]').getByRole('button', { name: '되돌리기' }).click();
  await expect(replies).toHaveCount(FIRST_SCRIPT.replies.length);
  // 고친 것이 없으니 묻지 않고 닫힌다.
  await button(page, '그만두기').click();
  await expect(button(page, '고치기')).toBeFocused();
});
